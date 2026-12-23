// Rewind: which shops' pages, captured before an incident was announced, loaded the supplier later affected.
// Reads Common Crawl by byte range. Keeps facts only (domain, capture time, crawl, host seen, URL), never a page.
// Usage: node tools/rewind/run.mjs <private folder holding list.txt and trial.txt> [case]. The rules are in RULES.md and
// RULES-bazaarvoice.md; without a case it is the first one, Yotpo.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

export const CRAWLS = ["CC-MAIN-2026-47", "CC-MAIN-2026-43"]; // newest first; both announced before every cut-off below
export const INCIDENTS = {
  "yotpo-2026-12": { cutoff: "20261210000000", domain: "yotpo.com" },
  "bazaarvoice-2026-11": { cutoff: "20261124000000", domain: "bazaarvoice.com" },
};
export const CUTOFF = INCIDENTS["yotpo-2026-12"].cutoff;
const BASE = "https://data.commoncrawl.org/";
const AGENT = "research-client/1.0";
const GAP_MS = 600;
const PAGES = 5;

export const surt = (domain) => domain.split(".").reverse().join(",");

/** Supplier hosts a page points at. Only a subdomain other than www counts; a link to the company's own site does not. */
export function detect(body, domain = "yotpo.com") {
  const hosts = new Set();
  let linkOnly = false;
  const pattern = new RegExp(`(?:\\/\\/|\\\\\\/\\\\\\/|%2F%2F)((?:[a-z0-9-]+\\.)*${domain.replace(/\./g, "\\.")})(?![a-z0-9-]|\\.[a-z0-9])`, "gi");
  for (const m of body.matchAll(pattern)) {
    const host = m[1].toLowerCase();
    if (host === domain || host === `www.${domain}`) linkOnly = true;
    else hosts.add(host);
  }
  return { hosts: [...hosts].sort(), linkOnly };
}

/** The pages read for one shop in one crawl: the latest home page, up to three product pages, then others; five at most. */
export function pick(captures) {
  const path = (c) => { try { return new URL(c.url).pathname; } catch { return ""; } };
  const home = captures.filter((c) => path(c) === "/").sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 1);
  const products = captures.filter((c) => path(c).includes("/product"));
  const chosen = new Map();
  for (const c of [...home, ...[...new Map(products.map((p) => [p.url, p])).values()].slice(0, 3), ...captures]) {
    if (!chosen.has(c.url) && chosen.size < PAGES) chosen.set(c.url, c);
  }
  return [...chosen.values()];
}

/** The body of a WARC response record: after the record's headers and the HTTP headers. */
export function bodyOf(record) {
  let at = 0;
  for (let i = 0; i < 2; i++) {
    const end = record.indexOf("\r\n\r\n", at);
    if (end < 0) return "";
    at = end + 4;
  }
  return record.subarray(at).toString("utf8");
}

let last = 0;
async function request(path, init) {
  for (let attempt = 0; ; attempt++) {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    try {
      const res = await fetch(BASE + path, { ...init, headers: { "user-agent": AGENT, ...init?.headers }, signal: AbortSignal.timeout(60_000) });
      if (res.ok) return res;
      if (res.status === 404 || attempt === 5) throw new Error(`HTTP ${res.status}`);
    } catch (error) {
      if (attempt === 5 || error.message === "HTTP 404") throw error;
    }
    await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
  }
}
const range = async (path, from, to) => Buffer.from(await (await request(path, { headers: { range: `bytes=${from}-${to}` } })).arrayBuffer());

const sizes = new Map();
const probes = new Map(); // the first steps of the search are the same for many shops
async function probe(path, from, to) {
  const key = `${path} ${from} ${to}`;
  if (!probes.has(key)) probes.set(key, (await range(path, from, to)).toString("utf8"));
  return probes.get(key);
}

/** Captures of a domain in one crawl: status 200, HTML, before the cut-off. At most the first four index blocks are read. */
export async function captures(crawl, domain, cutoff = CUTOFF) {
  const folder = `cc-index/collections/${crawl}/indexes/`;
  const cluster = `${folder}cluster.idx`;
  if (!sizes.has(cluster)) sizes.set(cluster, Number((await request(cluster, { method: "HEAD" })).headers.get("content-length")));
  const size = sizes.get(cluster);
  const key = surt(domain);
  let low = 0;
  let high = size;
  while (high - low > 6000) {
    const middle = Math.floor((low + high) / 2);
    const first = (await probe(cluster, middle, middle + 2999)).split("\n")[1].split(" ")[0];
    if (first < `${key})`) low = middle;
    else high = middle;
  }
  const from = Math.max(0, low - 3000);
  const lines = (await probe(cluster, from, Math.min(size - 1, high + 6000))).split("\n").slice(from ? 1 : 0, -1).map((l) => l.split("\t"));
  const start = (entry) => entry[0].split(" ")[0];
  const blocks = lines.filter((e, i) => start(e) < `${key},~` && (i + 1 === lines.length || start(lines[i + 1]) > `${key})`)).slice(0, 4);
  const found = [];
  for (const [, file, offset, length] of blocks) {
    const block = gunzipSync(await range(folder + file, Number(offset), Number(offset) + Number(length) - 1)).toString("utf8");
    for (const line of block.split("\n")) {
      if (!line.startsWith(`${key})`) && !line.startsWith(`${key},www)`)) continue;
      const ts = line.split(" ")[1];
      const c = JSON.parse(line.slice(line.indexOf("{")));
      if (ts < cutoff && c.status === "200" && String(c.mime).includes("html")) found.push({ ...c, ts });
    }
  }
  return found;
}

async function shop(domain, incident) {
  const out = { domain, detected: false, pages_read: 0, link_only: false, crawls: [] };
  for (const crawl of CRAWLS) {
    const seen = { crawl, captures: 0, pages: [] };
    out.crawls.push(seen);
    try {
      const list = await captures(crawl, domain, incident.cutoff);
      seen.captures = list.length;
      for (const c of pick(list)) {
        const page = { captured: c.ts, url: c.url, read: false };
        seen.pages.push(page);
        try {
          const record = gunzipSync(await range(c.filename, Number(c.offset), Number(c.offset) + Number(c.length) - 1));
          const found = detect(bodyOf(record), incident.domain);
          page.read = true;
          out.pages_read++;
          out.link_only ||= found.linkOnly;
          if (found.hosts.length) {
            out.detected = true;
            out.evidence = { crawl, captured: c.ts, url: c.url, hosts: found.hosts };
            return out;
          }
        } catch (error) {
          page.error = error.message;
        }
      }
    } catch (error) {
      seen.error = error.message;
    }
  }
  return out;
}

async function main(folder, id = "yotpo-2026-12") {
  const incident = INCIDENTS[id];
  if (!incident) throw new Error(`unknown case ${id}`);
  const file = join(folder, "first-result.json");
  const result = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { incident: id, cutoff: incident.cutoff, crawls: CRAWLS, started: new Date().toISOString(), lists: {}, blind: [], trial: [] };
  if (result.finished) throw new Error("this has already been run; the first result is kept as it is");
  if (result.cutoff !== incident.cutoff) throw new Error("this folder holds a run of another case");
  for (const [group, name] of [["blind", "list.txt"], ["trial", "trial.txt"]]) {
    const bytes = readFileSync(join(folder, name));
    result.lists[group] = { sha256: createHash("sha256").update(bytes).digest("hex") };
    const domains = bytes.toString("utf8").split(/\s+/).filter(Boolean);
    const done = new Set(result[group].map((s) => s.domain));
    for (const domain of domains.filter((d) => !done.has(d))) {
      result[group].push(await shop(domain, incident));
      writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`);
      console.log(`${group} ${result[group].length}/${domains.length}`); // names stay out of the log
    }
  }
  result.finished = new Date().toISOString();
  writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`);
  for (const group of ["blind", "trial"]) {
    const usable = result[group].filter((s) => s.pages_read > 0);
    console.log(group, JSON.stringify({ shops: result[group].length, usable: usable.length, detected: usable.filter((s) => s.detected).length }));
  }
  console.log("first result sha256", createHash("sha256").update(readFileSync(file)).digest("hex"));
}

if (process.argv[1]?.endsWith("run.mjs") && process.argv[2]) await main(process.argv[2], process.argv[3]);
