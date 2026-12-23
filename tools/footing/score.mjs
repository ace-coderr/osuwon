// Scores the miner against tools/footing/expected-22dec.json. Usage: node tools/footing/score.mjs [base url]
// Without a url it runs the Worker on this machine. The expected answers were written before the first run.
import { readFileSync, writeFileSync } from "node:fs";
import worker from "../../miners/osuwon-footing/src/index.ts";

const base = process.argv[2] || null;
const expected = JSON.parse(readFileSync(new URL("./expected-22dec.json", import.meta.url), "utf8"));
const ask = async (query) => {
  const url = `${base ?? "https://local"}/footing?${new URLSearchParams(query)}`;
  const res = await (base ? fetch(url) : worker.fetch(new Request(url), {}));
  return (await res.json()).result;
};
const LAYERS = { dns: "NS", mail: "MX", web: "CNAME", spf: "SPF", verification: "TXT" };
const domains = Object.keys(expected.organisations);
const got = {};
const totals = {};
const misses = [];
for (const domain of domains) {
  const r = await ask({ domains: domain });
  const org = r.organisations[0];
  got[domain] = {};
  for (const [layer, type] of Object.entries(LAYERS)) {
    const records = org.records.filter((f) => f.record_type === type);
    const named = [...new Set(records.map((f) => f.provider).filter(Boolean))];
    // For the single-operator layers, a record with no provider counts as "unknown" only when nothing was named.
    const found = (layer === "dns" && records.some((f) => !f.provider)) || (["mail", "web"].includes(layer) && records.length && !named.length) ? [...named, "unknown"] : named;
    got[domain][layer] = found;
    const want = expected.organisations[domain][layer];
    const t = (totals[layer] ??= { expected: 0, found: 0, missed: 0, wrong: 0 });
    for (const p of want) {
      t.expected++;
      if (found.includes(p)) t.found++;
      else { t.missed++; misses.push(`${domain} ${layer}: missed ${p}`); }
    }
    for (const p of found) if (!want.includes(p) && p !== "unknown") { t.wrong++; misses.push(`${domain} ${layer}: not expected ${p}`); }
  }
}
const outage = { cases: 0, right: 0 };
for (let i = 0; i < domains.length; i += 5) {
  const r = await ask({ domains: domains.slice(i, i + 5).join(","), provider: "Akamai", duration: "7d" });
  for (const o of r.outage.organisations) {
    ["name lookup", "website", "incoming email"].forEach((service, k) => {
      outage.cases++;
      // Since 23 December the website is answered for the apex and the www name apart; these answers were written about www.
      const found = o.services.filter((s) => s.service === service);
      const relies = (found.find((s) => s.hostname === `www.${o.domain}`) ?? found[0])?.relies;
      if (relies === expected.akamai_7d[o.domain][k]) outage.right++;
      else misses.push(`${o.domain} outage ${service}: ${relies}, expected ${expected.akamai_7d[o.domain][k]}`);
    });
  }
}
const questions = { cases: 0, right: 0 };
for (const q of expected.questions) {
  const r = await ask({ name: q.name, record_type: q.record_type });
  questions.cases++;
  if (r?.has_record === q.has_record) questions.right++;
  else misses.push(`${q.name} ${q.record_type}: ${r?.has_record}, expected ${q.has_record}`);
}
const report = { at: new Date().toISOString(), target: base ?? "local", layers: totals, outage, questions, misses };
console.log(JSON.stringify(report, null, 1));
if (process.argv[3]) writeFileSync(process.argv[3], `${JSON.stringify({ ...report, got }, null, 1)}\n`);
