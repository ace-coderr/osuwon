// Asks the live /cve/score about 30 identifiers, checks each score against NVD read directly, each answer against miner.yaml's
// output_schema and its own hash, and times a first and a repeat call. Sentences are not saved. Usage: node tools/cve/flat-check.mjs out.json
import { readFileSync, writeFileSync } from "node:fs";
import * as yaml from "js-yaml";
import { canonicalJson, sha256Hex } from "../../packages/core/src/receipt.ts";

const root = new URL("../../", import.meta.url);
const spec = yaml.load(readFileSync(new URL("miners/osuwon-cve/miner.yaml", root), "utf8"));
const BASE = spec.base_url + spec.endpoints[0].external_path;
const IDS = [
  "CVE-2021-44228", "CVE-2024-3094", "CVE-2014-0160", "CVE-2017-0144", // the Intent's own four
  "CVE-2023-4863", "CVE-2021-3156", "CVE-2019-0708", "CVE-2016-2183", "CVE-2024-6387", "CVE-2023-44487", "CVE-2023-38545", "CVE-2022-42889",
  "CVE-2022-3602", "CVE-2021-45046", "CVE-2021-4034", "CVE-2014-6271", "CVE-2023-34362", "CVE-2022-22965", "CVE-2022-0847", "CVE-2020-1472",
  "CVE-2018-7600", "cve-2021-34527", // lower case
  "CVE-2008-4250", "CVE-2002-0392", // old, v2 only
  "CVE-1999-1056", // rejected
  "CVE-2026-157853", // received, not yet scored
  "CVE-2026-154865", // v4.0 only
  "CVE-2016-5195", "CVE-2099-12345", // no such record
  "CVE-24-1", // not an identifier
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, init) {
  for (let i = 0; ; i++) {
    try {
      const t = performance.now();
      const res = await fetch(url, { ...init, signal: AbortSignal.timeout(40_000) });
      const body = await res.json().catch(() => null);
      return { status: res.status, body, ms: Math.round(performance.now() - t) };
    } catch (error) {
      if (i === 4) return { status: 0, body: null, ms: 0, failed: String(error.cause?.code ?? error.name) };
      await sleep(4000);
    }
  }
}

/** The parts of JSON Schema the file uses. */
function check(schema, value, at, out) {
  const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
  if (schema.type && ![].concat(schema.type).includes(kind)) return out.push(`${at}: ${kind} is not ${[].concat(schema.type).join("|")}`);
  if (schema.enum && !schema.enum.includes(value)) out.push(`${at}: not one of the values`);
  if (kind === "number" && (value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity))) out.push(`${at}: out of range`);
  if (kind === "object") {
    for (const r of schema.required ?? []) if (!(r in value)) out.push(`${at}.${r}: missing`);
    for (const [k, s] of Object.entries(schema.properties ?? {})) if (k in value) check(s, value[k], `${at}.${k}`, out);
  }
  if (kind === "array" && schema.items) value.forEach((v, i) => check(schema.items, v, `${at}[${i}]`, out));
}
const numbers = (v) => (typeof v === "number" ? 1 : v && typeof v === "object" ? Object.values(v).reduce((n, x) => n + numbers(x), 0) : 0);

const rows = [];
for (const id of IDS) {
  const url = `${BASE}?cve_id=${encodeURIComponent(id)}`;
  const first = await get(url);
  const again = await get(url);
  const b = first.body ?? {};
  const row = { id, status: first.status, score: b.cvss_score, severity: b.severity, version: b.cvss_version, first_ms: first.ms, repeat_ms: again.ms, cached_first: (b.limits ?? []).some((l) => /from cache/i.test(l)), problems: [] };
  if (first.status === 200) {
    check(spec.output_schema, b, "answer", row.problems);
    const { sha256, ...rest } = b;
    if ((await sha256Hex(canonicalJson(rest))) !== sha256) row.problems.push("hash does not match");
    if (numbers(b) !== (b.cvss_score === null ? 0 : 1)) row.problems.push("a second number");
  }
  rows.push(row);
  await sleep(500);
}

// NVD, read directly: five requests in thirty seconds without a key.
for (const row of rows) {
  const id = row.id.toUpperCase();
  if (!/^CVE-\d{4}-\d{4,}$/.test(id)) continue;
  let nvd;
  for (let i = 0; i < 4; i++) {
    nvd = await get(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${id}`);
    await sleep(6500);
    if (nvd.status === 200) break;
    await sleep(15_000);
  }
  if (nvd.status !== 200) { row.nvd = "not read"; continue; }
  const cve = nvd.body.vulnerabilities?.[0]?.cve;
  if (!cve) { row.nvd = "no record"; continue; }
  const v3 = ["cvssMetricV31", "cvssMetricV30"].flatMap((k) => cve.metrics?.[k] ?? []);
  const own = v3.find((m) => m.source === "nvd@nist.gov");
  row.nvd = { status: cve.vulnStatus, own: own?.cvssData.baseScore ?? null, own_version: own?.cvssData.version ?? null, all_v3: [...new Set(v3.map((m) => m.cvssData.baseScore))] };
}

const verdict = (r) => {
  if (r.status !== 200) return r.id === "CVE-24-1" && r.status === 400 ? "refused, as it should be" : "FAILED";
  if (r.nvd === "not read") return "NVD not read";
  if (r.nvd === "no record") return r.score === null ? "null, no record" : "WRONG";
  if (r.nvd.own !== null) return r.score === r.nvd.own ? "equals NVD" : "DIFFERS from NVD";
  if (r.nvd.all_v3.length) return r.nvd.all_v3.includes(r.score) ? "no NVD v3; equals another publisher's v3" : "DIFFERS";
  return r.score === null ? "null, NVD has no v3" : "score from outside NVD";
};
for (const r of rows) r.verdict = verdict(r);
writeFileSync(process.argv[2] ?? "flat-check.json", JSON.stringify({ read_at: new Date().toISOString(), rows }, null, 1) + "\n");
for (const r of rows) console.log(r.id, r.status, r.score ?? "-", r.verdict, r.cached_first ? "cache" : "", `${r.first_ms}/${r.repeat_ms}ms`, r.problems.join("; "));
const tally = rows.reduce((t, r) => ((t[r.verdict] = (t[r.verdict] ?? 0) + 1), t), {});
const q = (xs, p) => xs.sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
const cold = rows.filter((r) => !r.cached_first && r.status === 200).map((r) => r.first_ms), warm = rows.filter((r) => r.status === 200).map((r) => r.repeat_ms);
console.log(JSON.stringify(tally));
console.log(`schema or hash problems: ${rows.filter((r) => r.problems.length).length}; first call, not from cache: ${cold.length}, median ${q(cold, 0.5)} ms, slowest ${q(cold, 1)} ms; repeat: median ${q(warm, 0.5)} ms, 95th ${q(warm, 0.95)} ms`);
