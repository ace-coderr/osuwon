// Re-opens every source in the link dataset and confirms the quoted words are there. A link that fails is removed.
//   node tools/links/check.mjs            check, and write the dataset without the links that failed
//   node tools/links/check.mjs --report   check only
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DATA = new URL("../../miners/osuwon-footing/src/links.json", import.meta.url);
const SOURCES = JSON.parse(readFileSync(new URL("./sources.json", import.meta.url), "utf8"));
const UA = "osuwon-links/1.0";
const today = new Date().toISOString().slice(0, 10);

/** RFC 9309: the group for our name, else "*"; the longest matching rule wins and allow wins a tie. */
export function rulesFor(text) {
  const groups = new Map();
  let agents = [], ruled = false;
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim().toLowerCase(), value = line.slice(at + 1).trim();
    if (key === "user-agent") {
      if (ruled) { agents = []; ruled = false; }
      agents.push(value.toLowerCase());
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), []);
    } else if (key === "allow" || key === "disallow") {
      ruled = true;
      if (value) for (const a of agents) groups.get(a).push({ allow: key === "allow", pattern: value });
    }
  }
  return groups.get("osuwon-links") ?? groups.get("*") ?? [];
}
export function permits(rules, path) {
  let best = { length: 0, allow: true };
  for (const { allow, pattern } of rules) {
    const anchored = pattern.endsWith("$");
    const body = (anchored ? pattern.slice(0, -1) : pattern).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
    if (new RegExp(`^${body}${anchored ? "$" : ""}`).test(path) && (pattern.length > best.length || (pattern.length === best.length && allow))) best = { length: pattern.length, allow };
  }
  return best.allow;
}

const get = (url) => fetch(url, { signal: AbortSignal.timeout(90_000), headers: { "user-agent": UA, accept: "text/html,application/pdf,application/json" } });
const robots = new Map();
async function allowed(url) {
  const { origin, pathname, search } = new URL(url);
  if (!robots.has(origin)) {
    const r = await get(`${origin}/robots.txt`);
    // 4xx: no rules (RFC 9309 2.3.1.3). A page that is itself refused is left alone below. 5xx: do not fetch.
    robots.set(origin, r.ok ? rulesFor(await r.text()) : r.status < 500 ? [] : null);
  }
  const rules = robots.get(origin);
  return rules !== null && permits(rules, pathname + search);
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—" };
export const plain = (html) =>
  html.replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
/** The same words compare equal whatever their quote marks, hyphens and spacing. */
export const flat = (s) =>
  s.normalize("NFKC").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑‒–]/g, "-").replace(/­/g, "")
    .replace(/\s+/g, " ").replace(/ ([,.;:])/g, "$1").trim().toLowerCase();

export async function pageText(url) {
  const r = await get(url);
  if (!r.ok) throw new Error(`the source answers ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== "%PDF-") return plain(bytes.toString("utf8"));
  const dir = mkdtempSync(join(tmpdir(), "links-"));
  try {
    writeFileSync(join(dir, "s.pdf"), bytes);
    return execFileSync("pdftotext", ["-enc", "UTF-8", join(dir, "s.pdf"), "-"], { maxBuffer: 50_000_000 }).toString("utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A contract notice is checked field by field, against its latest version. */
async function notice(link) {
  const r = await get(link.url);
  if (!r.ok) throw new Error(`the source answers ${r.status}`);
  const releases = (await r.json()).releases ?? [];
  if (!releases.length) throw new Error("no notice at this address");
  const latest = releases.reduce((a, b) => (a.date >= b.date ? a : b));
  const party = (role) => latest.parties.filter((p) => p.roles?.includes(role)).map((p) => p.name);
  const c = latest.contracts[0];
  if (!party("supplier").includes(link.record.supplier_name)) throw new Error("the notice names another supplier");
  if (!party("procuringEntity").includes(link.record.buyer_name)) throw new Error("the notice names another buyer");
  if (flat(c.description) !== flat(link.quote)) throw new Error("the description has changed");
  const end = c.period.endDate.slice(0, 10);
  return { end_date: end, document_date: latest.date.slice(0, 10), status: end >= today ? "current" : "historical", status_reason: `contract period ${c.period.startDate.slice(0, 10)} to ${end}` };
}

async function check(link) {
  const host = new URL(link.url).host;
  if (!SOURCES.hosts[host]) throw new Error(`${host} is not on the list of sources whose terms were looked at`);
  // The contract API is a documented public interface, not a crawled site.
  if (host !== "api.tenders.gov.au" && !(await allowed(link.url))) throw new Error("robots.txt does not allow it");
  if (link.source_type === "government contract notice") return notice(link);
  if (!flat(await pageText(link.url)).includes(flat(link.quote))) throw new Error("the quoted words are not in the source");
  return {};
}

if (import.meta.filename === process.argv[1]) {
  const data = JSON.parse(readFileSync(DATA, "utf8"));
  const kept = [], removed = [];
  for (const link of data.links) {
    try {
      kept.push({ ...link, ...(await check(link)), checked: today });
      console.log(`ok      ${link.id}`);
    } catch (e) {
      removed.push({ id: link.id, supplier: link.supplier, customer: link.customer, url: link.url, reason: e.message, date: today });
      console.log(`REMOVED ${link.id}: ${e.message}`);
    }
    await new Promise((s) => setTimeout(s, 700));
  }
  console.log(`${kept.length} confirmed, ${removed.length} removed`);
  if (!process.argv.includes("--report")) {
    writeFileSync(DATA, JSON.stringify({ ...data, checked: today, links: kept }, null, 1) + "\n");
    writeFileSync(new URL("./removed.json", import.meta.url), JSON.stringify(removed, null, 1) + "\n");
  }
}
