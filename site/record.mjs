// Asks our live Workers a fixed set of questions and keeps the whole receipt of each answer in site/data/recorded.json.
// Run by hand (node site/record.mjs), never by the site or a workflow: the covenant, extract and classify calls use the shared model allowance.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const cases = (miner) => JSON.parse(readFileSync(new URL(`tools/node-check/cases/osuwon-${miner}.json`, root), "utf8"));
const fixed = {
  threat: { path: "/threat", param: "indicator", values: ["8.8.8.8", "1.1.1.1", "185.220.101.4", "malware.wicar.org"] },
  url: { path: "/url-scan", param: "url", values: ["https://www.google.com/", "https://example.com/", "http://malware.wicar.org/data/eicar.com"] },
  cve: { path: "/cve", param: "cve_id", values: ["CVE-2021-44228", "CVE-2024-3094", "CVE-2014-0160", "CVE-2017-0144"] },
  cert: { path: "/cert", param: "host", values: ["google.com", "github.com", "expired.badssl.com", "self-signed.badssl.com"] },
  krona: { path: "/krona", param: "currency", values: ["SEK"] },
  almanac: { path: "/almanac", param: "location", values: ["London", "Tokyo", "Paris, Texas", "France"] },
  citation: { path: "/citation", param: "query", values: ["10.1016/S0140-6736(97)11096-0", "Attention Is All You Need", "graph neural networks for drug discovery"] },
  mailguard: { path: "/mailguard", param: "domain", values: ["google.com", "example.com", "gov.uk", "no-such-domain-qx7z3k.com"] },
};
Object.assign(fixed, {
  storm: { path: "/storm", param: "location", values: ["Houston", "Oslo", "Lagos", "Argentina"] },
  forecast: { path: "/forecast", param: "location", values: ["Accra", "Bergen", "Tokyo", "India"] },
  screening: { path: "/screen", param: "name", values: ["Banco Nacional de Cuba", "John Smith", "Microsoft"] },
});
// `node site/record.mjs cert krona` records only those and keeps the others as they are.
const only = process.argv.slice(2);
const picked = { covenant: [3, 4, 6, 10], extract: [3, 5, 7, 10], classify: [1, 7, 8, 10] };

// Footing answers four kinds of question, so its questions are listed whole.
const footing = [
  { domains: "nab.com.au,auspost.com.au", provider: "Microsoft" },
  { domains: "nab.com.au,homeaffairs.gov.au", provider: "Akamai", duration: "7d" },
  { organisation: "Inghams" },
  { name: "example.com", record_type: "MX" },
];
const jobs = footing.map((params) => ({ miner: "footing", path: "/footing", params, method: "GET" }));
const registry = [{ company: "Tesco PLC", jurisdiction: "United Kingdom" }, { company: "Silicon Valley Bank", jurisdiction: "US" }, { company: "Delta", jurisdiction: "France" }, { company: "Deutsche Bank AG", jurisdiction: "Germany" }];
jobs.push(...registry.map((params) => ({ miner: "registry", path: "/registry", params, method: "GET" })));
for (const [miner, f] of Object.entries(fixed)) for (const v of f.values) jobs.push({ miner, path: f.path, params: { [f.param]: v }, method: "GET" });
for (const [miner, list] of Object.entries(picked)) {
  const c = cases(miner);
  for (const n of list) jobs.push({ miner, path: c.path, params: c.cases[n - 1].params, question: c.cases[n - 1].q, method: "POST" });
}

async function ask(job) {
  const base = `https://osuwon-${job.miner}.ace-won.workers.dev${job.path}`;
  for (let i = 0; ; i++) {
    try {
      const res = job.method === "GET"
        ? await fetch(`${base}?${new URLSearchParams(job.params)}`, { signal: AbortSignal.timeout(30_000) })
        : await fetch(base, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(job.params), signal: AbortSignal.timeout(60_000) });
      return { ...job, status: res.status, receipt: await res.json() };
    } catch (error) {
      if (i === 9) throw error;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
}

jobs.push(...[{ country: "Nigeria" }, { country: "United Kingdom", year: "2016" }, { country: "Kenya", year: "2030" }].map((p) => ({ miner: "unemployment", path: "/unemployment", params: { indicator: "unemployment rate", ...p }, method: "GET" })));
// Filings and the second batch. None is recorded for tx: its answers name a sender's wallet, which is not ours to print.
const listed = {
  lookalike: ["/poisoning", [{ address: "0xD8DA6Bf200000000000000000000000000A96045", intended_address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "ethereum" }, { address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", intended_address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "ethereum" }]],
  payee: ["/verify", [{ address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", recipient: "vitalik.eth", chain: "ethereum" }, { address: "0x000000000000000000000000000000000000dEaD", recipient: "vitalik.eth", chain: "ethereum" }]],
  filings: ["/filings", [{ entity: "Apple", period: "last 12 months" }, { entity: "Boeing", period: "last 12 months" }]],
  gas: ["/gas", [{ chain: "base" }, { chain: "ethereum" }, { chain: "polygon" }, { chain: "solana" }]],
  balance: ["/balance", [{ address: "0x00000000219ab540356cBB839Cbe05303d7705Fa", chain: "ethereum" }, { address: "0x000000000000000000000000000000000000dEaD", chain: "base", token: "USDC" }, { address: "ens.eth", chain: "ethereum" }]],
  supply: ["/supply", [{ token: "USDC on Base" }, { token: "DAI" }, { token: "USDT on Ethereum" }, { token: "NOTATOKEN" }]],
  hashprice: ["/hashprice", [{ block_height: "880000" }, { block_height: "840000" }, { block_height: "99999999" }]],
  weather: ["/weather", [{ location: "New York", date: "2025-07-01" }, { location: "Sydney", date: "2025-07-01" }, { location: "London", date: "2027-06-01" }]],
  sla: ["/sla", [{ service: "GitHub Actions", period: "last 30 days" }, { service: "Cloud Storage", period: "last 90 days" }, { service: "Slack", period: "last 90 days" }, { service: "AWS S3", period: "last 30 days" }]],
  sensor: ["/sensor", [{ sensor: "KJFK", metric: "temperature" }, { sensor: "44013", metric: "wave height" }, { sensor: "01646500", metric: "discharge" }]],
  gridprice: ["/gridprice", [{ node_or_zone: "NP15", interval_start: "2026-12-20T18:00:00-08:00" }]],
  knowledge: ["/knowledge", [{ question: "How do I register a miner on Telegraph?" }, { question: "How many graded questions must a miner pass at validation?" }, { question: "What is x402?" }, { question: "How many employees does Telegraph have?" }]],
  currency: ["/currency", [{ from_currency: "USD", to_currency: "NGN", amount: "100" }, { from_currency: "USD", to_currency: "EUR", amount: "100" }, { from_currency: "pounds", to_currency: "Ghana cedis", amount: "250" }, { from_currency: "gold", to_currency: "USD", amount: "1" }]],
  travel: ["/travel", [{ route_or_flight: "SFO" }, { route_or_flight: "New York" }, { route_or_flight: "DL404" }, { route_or_flight: "Heathrow" }]],
};
for (const [miner, [path, list]] of Object.entries(listed)) jobs.push(...list.map((params) => ({ miner, path, params, method: "GET" })));
const byMiner = Object.groupBy(only.length ? jobs.filter((j) => only.includes(j.miner)) : jobs, (j) => j.miner);
const out = only.length ? JSON.parse(readFileSync(new URL("site/data/recorded.json", root), "utf8")) : {};
await Promise.all(Object.entries(byMiner).map(async ([miner, list]) => {
  out[miner] = [];
  for (const job of list) {
    const { miner: _, ...row } = await ask(job);
    out[miner].push(row);
  }
}));
const bad = Object.entries(out).flatMap(([m, rows]) => rows.filter((r) => r.status !== 200).map((r) => `${m} ${JSON.stringify(r.params).slice(0, 80)} ${r.status}`));
if (bad.length) { console.error("not saved:", bad); process.exit(1); }
const order = ["threat", "url", "cve", "covenant", "extract", "classify", "cert", "krona", "footing", "registry", "almanac", "citation", "mailguard", "storm", "forecast", "screening", "unemployment", "filings", "gas", "balance", "supply", "hashprice", "weather", "sla", "sensor", "gridprice", "travel", "currency", "knowledge", "lookalike", "payee"];
writeFileSync(new URL("site/data/recorded.json", root), JSON.stringify(Object.fromEntries(order.map((m) => [m, out[m] ?? []])), null, 1) + "\n");
console.log("saved", Object.values(byMiner).flat().length, "answers");
