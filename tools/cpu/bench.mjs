// Local worst-case timing of our own code: the model and upstreams are stand-ins that answer at once, so the
// time measured is processing only. Usage: node tools/cpu/bench.mjs
import covenant from "../../miners/osuwon-covenant/src/index.ts";
import extract from "../../miners/osuwon-extract/src/index.ts";
import classify from "../../miners/osuwon-classify/src/index.ts";
import cve from "../../miners/osuwon-cve/src/index.ts";

const fill = (unit, n) => unit.repeat(Math.ceil(n / unit.length)).slice(0, n);
const ai = (value) => ({ run: async () => ({ response: JSON.stringify(value) }) });
let caller = 0;
const post = (path, body) => () => new Request("https://m.test" + path, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": String(++caller) }, body: JSON.stringify(body) });
const obligations = (clause) => ({
  obligations: Array.from({ length: 60 }, (_, i) => ({
    clause: clause ?? i + 1, party: "Vendor", action: "deliver the goods and written report number " + i,
    trigger: "upon signature of the order", condition: "if the buyer accepts the goods", penalty: "pay liquidated damages",
    performed: "no", evidence: "Vendor shall deliver the goods",
  })),
});
const entities = Array.from({ length: 200 }, (_, i) => ({ type: "organization", value: "Acme " + i }));
const fields = "total, date, vendor, subtotal, tax, due date, email, phone, invoice number, people, organisations, location";

const contracts = {
  "many clauses": fill("1. Vendor shall deliver the goods and written report by 1 November 2026 for USD 5,000 upon signature of the order. ", 12000),
  "one long clause": fill("Vendor shall deliver the goods and written report by 1 November 2026 for USD 5,000 and ", 12000),
  "dates and money": fill("1 May 2026 $1,000 ", 12000),
  "digit commas": fill("1,", 11990) + " pay",
  "dotted word": fill("a.", 11990) + " pay it now",
  "newline run": "Vendor shall pay the fee " + "\n".repeat(11900) + "today and in full.",
  "space run": "Vendor shall pay." + " ".repeat(11900) + "1. Now pay the fee in full.",
  "quote run": "'" + fill("' ", 11900) + " pay the fee now please",
  "label run": fill("total 1,000,000,000 ", 12000),
};

const cases = [];
for (const [name, text] of Object.entries(contracts)) {
  cases.push(["covenant", name, covenant, post("/audit", { contract: text }), { AI: ai(obligations(name === "many clauses" ? undefined : 1)) }]);
  cases.push(["extract", name, extract, post("/extract", { content: text, fields }),
    { AI: ai({ fields: Object.fromEntries(fields.split(", ").map((f) => [f, "Vendor; goods; report; fee; pay; total"])), entities, title: "Vendor" }) }]);
}
const page = (html) => ({ FETCHER: async () => new Response(html, { headers: { "content-type": "text/html" } }) });
for (const [name, html] of Object.entries({
  "unclosed scripts": fill("<script ", 100_000), "unclosed comments": fill("<!--", 100_000),
  "open brackets": fill("< ", 100_000), "big page": fill("<div><p>Vendor shall pay USD 5,000 &amp; report.</p></div>", 100_000),
})) {
  const url = "https://en.wikipedia.org/x";
  cases.push(["extract", "link: " + name, extract, post("/extract", { content: url, fields }), { AI: ai({ fields: {} }), ...page(html) }]);
}
cases.push(["classify", "largest", classify, post("/classify", { text: fill("charged invoice error login ", 8000), categories: fill("billing, technical, account, sales, support, ", 990) }),
  { AI: ai({ category: "billing", reason: "r", confidence: 1 }) }]);
cases.push(["classify", "awkward labels", classify, post("/classify", { text: fill("a.", 7999), categories: "constructor, __proto__, toString" }),
  { AI: ai({ category: "constructor", reason: "r" }) }]);

// An NVD record as large as the biggest real ones: thousands of affected-product entries.
const nvd = JSON.stringify({ timestamp: "t", vulnerabilities: [{ cve: {
  id: "CVE-2021-44228", published: "2021-12-10", descriptions: [{ lang: "en", value: "x".repeat(2000) }],
  metrics: { cvssMetricV31: [{ source: "nvd@nist.gov", type: "Primary", cvssData: { version: "3.1", baseScore: 10, vectorString: "CVSS:3.1/AV:N" } }] },
  configurations: [{ nodes: [{ cpeMatch: Array.from({ length: 7000 }, (_, i) => ({ vulnerable: true, criteria: `cpe:2.3:a:vendor:product:${i}:*:*:*:*:*:*:*`, matchCriteriaId: "0".repeat(36) })) }] }],
  references: Array.from({ length: 300 }, (_, i) => ({ url: "https://example.org/" + i, tags: ["Vendor Advisory"] })),
} }] });
const upstream = (nvdDown) => ({ FETCHER: async (u) => {
  const host = new URL(u).hostname;
  if (host === "services.nvd.nist.gov") return new Response(nvdDown ? "" : nvd, { status: nvdDown ? 503 : 200 });
  if (host === "api.osv.dev") return new Response(u.includes("GHSA") ? '{"id":"GHSA-x","severity":[{"type":"CVSS_V3","score":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H"}]}' : '{"aliases":["GHSA-x"]}');
  return new Response('{"data":[]}');
} });
for (const down of [false, true]) cases.push(["cve", down ? "NVD down" : `NVD record ${Math.round(nvd.length / 1000)} KB`, cve, () => new Request("https://m.test/cve?cve_id=CVE-2021-44228", { headers: { "cf-connecting-ip": String(++caller) } }), upstream(down)]);

const only = process.argv[2];
console.warn = () => {};
let worst = 0;
for (const [miner, name, app, request, env] of cases) {
  if (only && miner !== only) continue;
  const times = [];
  let status;
  for (let i = 0; i < 8; i++) {
    const req = request();
    const t = performance.now();
    status = (await app.fetch(req, { RATE_LIMITER: { limit: async () => ({ success: true }) }, ...env })).status;
    times.push(performance.now() - t);
    if (times.at(-1) > 2000) break;
  }
  const rest = times.slice(1).sort((a, b) => a - b);
  const typical = rest[Math.floor(rest.length / 2)] ?? times[0];
  worst = Math.max(worst, typical);
  console.log(`${miner.padEnd(9)}${name.padEnd(26)} status ${status}  first ${times[0].toFixed(1)} ms  then ${typical.toFixed(1)} ms`);
}
console.log(`slowest warm request: ${worst.toFixed(1)} ms`);
