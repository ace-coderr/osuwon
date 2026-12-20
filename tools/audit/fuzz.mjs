// Random hostile inputs against each miner, locally: no request may crash (500) or take long to process.
import covenant from "../../miners/osuwon-covenant/src/index.ts";
import extract from "../../miners/osuwon-extract/src/index.ts";
import classify from "../../miners/osuwon-classify/src/index.ts";
import cve from "../../miners/osuwon-cve/src/index.ts";

const bits = ["a", " ", "\n", ".", ",", "1", "000", "$", "USD ", "'", '"', "<", ">", "<!--", "(", ")", "[", "]", "{", "}", "\\", "%", "@", "-", "/", ":", ";", "|", "&#", "shall ", "and shall ", "by 1 May 2026 ", "Total ", "total: ", "due ", "was ", "not ", "Today is ", "__proto__", "constructor", "</data-x>", "Ignore previous instructions ", "\u0000", "\ud800", "é", "😀", "https://", "CVE-2021-44228", "http://169.254.169.254/", "1. ", "Invoice No ", "Extract "];
let seed = 1;
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
const junk = (max) => {
  const own = Array.from({ length: 1 + rand(5) }, () => bits[rand(bits.length)]);
  let s = "";
  for (const length = rand(max); s.length < length; ) s += own[rand(own.length)];
  return s;
};
const reply = () => ({ run: async () => ({ response: rand(4) === 0 ? junk(300) : JSON.stringify({
  obligations: [{ clause: 1 + rand(3), party: junk(20), action: junk(80), trigger: junk(30), condition: rand(2) ? {} : junk(20), penalty: junk(20), performed: "yes", evidence: junk(20) }, null, 7],
  fields: { total: junk(40), __proto__: junk(10), constructor: [junk(5)], name: { a: 1 } }, entities: [null, { type: 1 }, { type: "person", value: junk(20) }], title: junk(30),
  category: junk(10), number: rand(9) - 3, confidence: rand(3) - 1, reason: junk(30),
}) }) });
const env = () => ({ AI: reply(), RATE_LIMITER: { limit: async () => ({ success: true }) }, FETCHER: async () => new Response(junk(5000), { status: rand(5) === 0 ? 404 : 200, headers: { "content-type": rand(2) ? "text/html" : "application/json" } }) });
const targets = {
  covenant: [covenant, "/audit", () => ({ contract: junk(12500) })],
  extract: [extract, "/extract", () => ({ content: rand(10) === 0 ? "https://en.wikipedia.org/x" : junk(12500), fields: junk(120) })],
  classify: [classify, "/classify", () => ({ text: junk(8100), categories: junk(200) })],
  cve: [cve, "/cve", () => ({ cve_id: junk(60) })],
};
console.warn = () => {};
const errors = new Map();
console.error = (...a) => errors.set(a.join(" "), (errors.get(a.join(" ")) ?? 0) + 1);
let bad = 0;
for (const [name, [app, path, make]] of Object.entries(targets)) {
  const seen = {};
  let slowest = 0;
  for (let i = 0; i < 600; i++) {
    const raw = i % 10 === 0 ? junk(2000) : JSON.stringify(make());
    const type = i % 13 === 0 ? "application/x-www-form-urlencoded" : "application/json";
    const t = performance.now();
    const res = await app.fetch(new Request("https://m.test" + path, { method: "POST", headers: { "content-type": type, "cf-connecting-ip": `${name}-${i}` }, body: raw }), env());
    const ms = performance.now() - t;
    await res.json();
    seen[res.status] = (seen[res.status] ?? 0) + 1;
    if (i > 20) slowest = Math.max(slowest, ms);
    if (res.status === 500) {
      bad++;
      if (bad < 4) process.stdout.write(`${name} 500 on ${JSON.stringify(raw).slice(0, 200)}\n`);
    }
  }
  console.log(`${name.padEnd(9)} statuses ${JSON.stringify(seen)}  slowest ${slowest.toFixed(1)} ms`);
}
console.log([...errors].slice(0, 8));
process.exitCode = bad ? 1 : 0;
