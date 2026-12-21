// Tests the truth-source descriptors of pool/CVE_LOOKUP_CVSS/truth-sources against the live APIs, with no key and no upload.
//   node tools/pool/truth-test.mjs [--build]
// For each descriptor: the documented structural rules (evidence below), then each of the four fixed CVEs is fetched the
// way the descriptor says and its intent_mapping path is read with the path grammar the YAML docs give (a number indexes
// an array, * matches every key, x[] is every element of x, reduce first/max/min/sum/mean/last). The node's own parser is
// not available offline, so this is a reading of the documented rules, not the node's code.
// --build writes truth-upload.jsonl: one {"label_kind":"truth_source","source":<yaml text>} row per descriptor.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as yaml from "js-yaml";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const dir = join(root, "pool", "CVE_LOOKUP_CVSS", "truth-sources");
const INTENT = "CVE_LOOKUP_CVSS";
// The four fixed questions of the intent and the CVSS v3.x base scores they must give (NVD primary, CVE.org, OSV vector agree).
const EXPECTED = { "CVE-2021-44228": 10.0, "CVE-2024-3094": 10.0, "CVE-2014-0160": 7.5, "CVE-2017-0144": 8.8 };
// The legacy v2 scores of the same CVEs: a descriptor that returns one of these is reading the wrong metric.
const V2 = { "CVE-2021-44228": 9.3, "CVE-2024-3094": null, "CVE-2014-0160": 5.0, "CVE-2017-0144": 9.3 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The documented path grammar. Returns every value the path selects. */
export function select(doc, path) {
  let nodes = [doc];
  for (const raw of path.split(".")) {
    const each = raw.endsWith("[]");
    const key = each ? raw.slice(0, -2) : raw;
    const next = [];
    for (const n of nodes) {
      if (n === null || typeof n !== "object") continue;
      const hits = key === "*" ? Object.values(n) : /^\d+$/.test(key) ? (Array.isArray(n) ? [n[Number(key)]] : []) : [Array.isArray(n) ? undefined : n[key]];
      for (const h of hits) {
        if (h === undefined) continue;
        if (each) {
          if (Array.isArray(h)) next.push(...h);
        } else next.push(h);
      }
    }
    nodes = next;
  }
  return nodes;
}
const reduce = { first: (a) => a[0], last: (a) => a.at(-1), max: (a) => Math.max(...a), min: (a) => Math.min(...a), sum: (a) => a.reduce((x, y) => x + y, 0), mean: (a) => a.reduce((x, y) => x + y, 0) / a.length };

function structural(d, text) {
  const problems = [];
  if (Buffer.byteLength(text) > 32 * 1024) problems.push("over 32 KB");
  if (!/^https:\/\/[a-z0-9.-]+$/.test(d.base_url) || /localhost|\.local$|\.internal$|^https:\/\/\d/.test(d.base_url)) problems.push("base_url is not an absolute https URL to a public host");
  if (d.auth?.type !== "none" || d.auth?.inject || d.auth?.env_var) problems.push("a truth source must be keyless (auth.type: none)");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(d.slug)) problems.push("slug is not kebab-case");
  const eps = d.endpoints ?? [];
  if (eps.length > 32) problems.push("more than 32 endpoints");
  const serving = eps.filter((e) => (e.intents ?? []).some((i) => i === INTENT || i === "*"));
  if (!serving.length) problems.push(`no endpoint lists ${INTENT}`);
  for (const e of eps) {
    if (!e.description) problems.push(`endpoint ${e.path}: no description`);
    if (/^https?:/.test(e.external_path)) problems.push("external_path must be a path, not a URL");
  }
  const map = d.intent_mapping?.[INTENT];
  if (!map) problems.push("no intent_mapping for the intent");
  else if (!eps.some((e) => e.path === map.endpoint)) problems.push("intent_mapping.endpoint is not a declared endpoint");
  return problems;
}

async function fetchJson(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": "truth-source-test/1.0", accept: "application/json" }, signal: AbortSignal.timeout(40_000) });
      if (res.status === 200) return { status: 200, body: await res.json(), bytes: Number(res.headers.get("content-length") ?? 0) };
      if (res.status === 403 || res.status === 429) { await sleep(35_000); continue; }
      return { status: res.status, body: null };
    } catch (error) {
      await sleep(4000);
    }
  }
  return { status: 0, body: null };
}

const files = readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort();
const rows = [];
let bad = 0;
for (const file of files) {
  const text = readFileSync(join(dir, file), "utf8");
  const d = yaml.load(text);
  rows.push({ label_kind: "truth_source", source: text });
  console.log(`\n== ${file}  (${d.slug}, ${d.base_url})`);
  const problems = structural(d, text);
  for (const p of problems) console.log("   STRUCTURE PROBLEM:", p);
  if (problems.length) { bad++; continue; }
  const map = d.intent_mapping[INTENT];
  const endpoint = d.endpoints.find((e) => e.path === map.endpoint);
  const out = map.output.cvss_score;
  for (const [cve, want] of Object.entries(EXPECTED)) {
    const url = new URL(d.base_url + endpoint.external_path.replace("{cve_id}", cve));
    if (endpoint.params?.query) for (const p of endpoint.params.query.required ?? []) url.searchParams.set(p.name, cve);
    const { status, body } = await fetchJson(url.toString());
    let got = null;
    let note = "";
    if (body) {
      const values = select(body, out.path).filter((v) => typeof v === "number");
      if (values.length > 1 && !out.reduce) note = `path selects ${values.length} numbers and no reduce is set`;
      else if (values.length) got = out.reduce ? reduce[out.reduce](values) : values[0];
      else note = "the path selects no number";
      if (values.length > 1) note ||= `${values.length} values: ${values.join(", ")}`;
    } else note = `HTTP ${status}`;
    const ok = got === want;
    const wrong = got !== null && V2[cve] === got && got !== want ? " (this is the v2 score)" : "";
    if (!ok) bad++;
    console.log(`   ${cve}  want ${want}  got ${got ?? "-"}  ${ok ? "OK" : "FAIL"}${wrong}${note ? "  [" + note + "]" : ""}`);
    await sleep(d.base_url.includes("nvd.nist.gov") ? 7000 : 1500);
  }
}
if (process.argv.includes("--build")) {
  writeFileSync(join(root, "pool", "CVE_LOOKUP_CVSS", "truth-upload.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`\nwrote pool/CVE_LOOKUP_CVSS/truth-upload.jsonl (${rows.length} rows)`);
}
console.log(bad ? `\n${bad} problem(s)` : "\nall descriptors read the right v3 score for all four CVEs");
process.exitCode = bad ? 1 : 0;
