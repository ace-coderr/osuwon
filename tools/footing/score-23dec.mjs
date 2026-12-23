// Scores apex and www answers against tools/footing/expected-23dec.json, written before the miner could give them.
// Usage: node tools/footing/score-23dec.mjs <ranges.bin | base url> [out.json]
// With a ranges file it runs the Worker on this machine against public DNS; with a url it asks a deployed Worker.
import { readFileSync, writeFileSync } from "node:fs";
import worker from "../../miners/osuwon-footing/src/index.ts";

const [from, out] = process.argv.slice(2);
const remote = from.startsWith("http");
const file = remote ? null : readFileSync(from);
const RANGES = file && { get: async () => file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) };
let callers = 0;
// Asked again only when the resolver could not be reached (503), never because of what was answered.
const ask = async (query, tries = 3) => {
  const url = `${remote ? from : "https://local"}/footing?${new URLSearchParams(query)}`;
  if (remote) await new Promise((done) => setTimeout(done, 2500));
  const res = await (remote ? fetch(url) : worker.fetch(new Request(url, { headers: { "cf-connecting-ip": `198.51.100.${++callers}` } }), { RANGES }));
  if (res.status === 503 && tries > 1) return ask(query, tries - 1);
  const body = await res.json();
  if (!body.result) throw new Error(`${res.status} ${JSON.stringify(body.error)}`);
  return body.result;
};

const expected = JSON.parse(readFileSync(new URL("./expected-23dec.json", import.meta.url), "utf8")).hostnames;
const domains = [...new Set(Object.keys(expected).map((h) => h.replace(/^www\./, "")))];
const got = {};
for (const domain of domains) {
  const found = await ask({ domains: domain });
  const outage = await ask({ domains: domain, provider: "AWS Sydney", duration: "24h" });
  for (const hostname of [domain, `www.${domain}`]) {
    const records = found.organisations[0].records.filter((r) => r.hostname === hostname && (r.record_type === "A" || r.record_type === "AAAA"));
    const site = outage.outage.organisations[0].services.find((s) => s.service === "website" && s.hostname === hostname);
    got[hostname] = { providers: [...new Set(records.map((r) => (r.provider ? `${r.provider} ${r.region}` : "unknown")))].sort(), aws_sydney_outage: site?.exposure ?? "no address" };
  }
}
const score = { hostnames: 0, providers_right: 0, outage_right: 0, misses: [] };
for (const [hostname, want] of Object.entries(expected)) {
  score.hostnames++;
  const have = got[hostname];
  if (JSON.stringify(have.providers) === JSON.stringify(want.providers)) score.providers_right++;
  else score.misses.push(`${hostname} providers: ${have.providers.join(", ") || "none"}; expected ${want.providers.join(", ") || "none"}`);
  if (have.aws_sydney_outage === want.aws_sydney_outage) score.outage_right++;
  else score.misses.push(`${hostname} AWS Sydney: ${have.aws_sydney_outage}; expected ${want.aws_sydney_outage}`);
}
const report = { at: new Date().toISOString(), target: remote ? from : "local", ...score };
console.log(JSON.stringify(report, null, 1));
if (out) writeFileSync(out, `${JSON.stringify({ ...report, got }, null, 1)}\n`);
