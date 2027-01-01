// One real question to every miner from outside Cloudflare, with the status and time of the answer. Run by
// .github/workflows/uptime.yml, which keeps the readings on the uptime-log branch. No key, no secret, no money.
// Usage: node tools/uptime/outside.mjs <folder of the log>
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const AGENT = "osuwon-uptime/3.0 github.com/ace-coderr/osuwon";
// Places are Nordic where the answer comes from MET Norway, so a repeat within the hour is within its terms. The
// three model miners get small inputs, to stay far inside the free AI allowance.
const get = (path, params) => ({ path: `${path}?${new URLSearchParams(params)}` });
const post = (path, body) => ({ path, body });
export const CHECKS = {
  almanac: get("/almanac", { location: "Oslo" }),
  sensor: get("/sensor", { sensor: "KJFK", metric: "temperature" }),
  sla: get("/sla", { service: "GitHub", period: "last 30 days" }),
  gridprice: get("/gridprice", { node_or_zone: "NP15" }),
  travel: get("/travel", { route_or_flight: "ATL" }),
  currency: get("/currency", { from_currency: "USD", to_currency: "EUR", amount: "100" }),
  knowledge: get("/knowledge", { question: "How do I register a miner on Telegraph?" }),
  tx: get("/tx", { tx_hash: "0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060", chain: "ethereum" }),
  weather: get("/weather", { location: "New York", date: "2025-07-01" }),
  balance: get("/balance", { address: "0x00000000219ab540356cBB839Cbe05303d7705Fa", chain: "ethereum" }),
  gas: get("/gas", { chain: "base" }),
  hashprice: get("/hashprice", { block_height: "840000" }),
  supply: get("/supply", { token: "USDC on Ethereum" }),
  cert: get("/cert", { host: "github.com" }),
  citation: get("/citation", { query: "graph neural networks for drug discovery" }),
  classify: post("/classify", { text: "I was charged twice for my subscription this month.", categories: "billing, technical, account issue" }),
  covenant: post("/audit", { contract: "The Supplier shall deliver 50 chairs by 1 March 2027." }),
  cve: get("/cve", { cve_id: "CVE-2021-44228" }),
  extract: post("/extract", { content: "Receipt: Corner Cafe 04/05/2026 Tea 2.00 Total 2.00", fields: "date, total" }),
  footing: post("/footing", { name: "example.com", record_type: "MX" }),
  krona: post("/krona", { currency: "SEK" }),
  mailguard: get("/mailguard", { domain: "google.com", record_type: "MX" }),
  registry: get("/registry", { company: "Tesco PLC", jurisdiction: "United Kingdom" }),
  threat: post("/threat", { indicator: "8.8.8.8" }),
  url: post("/url-scan", { url: "https://www.wikipedia.org/" }),
  storm: get("/storm", { location: "Oslo" }),
  forecast: get("/forecast", { location: "Oslo" }),
  screening: get("/screen", { name: "Banco Nacional de Cuba" }),
  unemployment: get("/unemployment", { indicator: "unemployment rate", country: "Nigeria" }),
  filings: get("/filings", { entity: "Apple", period: "last 12 months" }),
  lookalike: get("/poisoning", { address: "0xD8DA6Bf200000000000000000000000000A96045", intended_address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "ethereum" }),
  payee: get("/verify", { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", recipient: "vitalik.eth", chain: "ethereum" }),
};

export async function check(name, { path, body }, fetcher = fetch) {
  const url = `https://osuwon-${name}.ace-won.workers.dev${path}`;
  const started = Date.now();
  try {
    const res = await fetcher(url, { method: body ? "POST" : "GET", headers: { "user-agent": AGENT, ...(body && { "content-type": "application/json" }) }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000) });
    const answer = await res.json().catch(() => null);
    const code = answer?.error?.code;
    return { miner: `osuwon-${name}`, http: res.status, ms: Date.now() - started, ok: res.status === 200 && answer !== null && !code, ...(code && { code }) };
  } catch {
    return { miner: `osuwon-${name}`, http: 0, ms: Date.now() - started, ok: false };
  }
}

/** Totals per miner; the median and 95th percentile are of the answered checks. */
export function summarise(rows) {
  const by = new Map();
  for (const r of rows) (by.get(r.miner) ?? by.set(r.miner, []).get(r.miner)).push(r);
  const at = (sorted, p) => (sorted.length ? sorted[Math.ceil(p * sorted.length) - 1] : null);
  return {
    since: rows[0]?.at ?? null,
    last: rows.at(-1)?.at ?? null,
    readings: new Set(rows.map((r) => r.at)).size,
    miners: [...by.keys()].sort().map((miner) => {
      const all = by.get(miner);
      const times = all.filter((r) => r.ok).map((r) => r.ms).sort((a, b) => a - b);
      return { miner, checks: all.length, failed: all.length - times.length, median_ms: at(times, 0.5), p95_ms: at(times, 0.95), last_http: all.at(-1).http };
    }),
  };
}

async function main(folder) {
  const at = new Date().toISOString();
  const rows = [];
  // One at a time, a few seconds apart: a light load on the sources.
  for (const [name, request] of Object.entries(CHECKS)) {
    let row = await check(name, request);
    // No response at all is as often the checking machine's own network as the miner: it is tried once more.
    if (row.http === 0) {
      await new Promise((done) => setTimeout(done, 5_000));
      row = await check(name, request);
    }
    rows.push({ at, ...row });
    await new Promise((done) => setTimeout(done, 2_000));
  }
  const log = `${folder}/outside.jsonl`;
  appendFileSync(log, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const all = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  writeFileSync(`${folder}/summary.json`, JSON.stringify(summarise(all), null, 1) + "\n");
  console.log(`${at}: ${rows.filter((r) => r.ok).length} of ${rows.length} answered${rows.filter((r) => !r.ok).map((r) => `; ${r.miner} ${r.http}`).join("")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? ".");
