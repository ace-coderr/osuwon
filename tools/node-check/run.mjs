// Node check: ask each live miner 10 questions and grade the answers against expectations written here.
// Usage: node run.mjs [miner ...]     Target before registration: at least 9 of 10 per miner.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const base = (name) => process.env.MINER_BASE?.replace("{name}", name) ?? `https://${name}.ace-won.workers.dev`;
const miners = process.argv.slice(2).length ? process.argv.slice(2) : ["osuwon-covenant", "osuwon-extract", "osuwon-classify", "osuwon-cve"];

const at = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const text = (v) => (typeof v === "string" ? v : JSON.stringify(v ?? null)).toLowerCase();
const ops = {
  eq: (v, x) => JSON.stringify(v) === JSON.stringify(x),
  ieq: (v, x) => text(v) === String(x).toLowerCase(),
  has: (v, x) => text(v).includes(String(x).toLowerCase()),
  lacks: (v, x) => !text(v).includes(String(x).toLowerCase()),
  count: (v, x) => Array.isArray(v) && v.length === x,
  atLeast: (v, x) => typeof v === "number" && v >= x,
  maxLen: (v, x) => typeof v === "string" && v.length <= x,
  // Within 0.5%, the tolerance the node scores exchange rates to.
  near: (v, x) => typeof v === "number" && Math.abs(v - x) / Math.abs(x) <= 0.005,
};

mkdirSync(here(`${process.env.CASES ? process.env.CASES + "-" : ""}results/`), { recursive: true });
let failedMiners = 0;
for (const name of miners) {
  const { path, cases } = JSON.parse(readFileSync(here(`${process.env.CASES ?? "cases"}/${name}.json`), "utf8"));
  const rows = [];
  for (const [i, c] of cases.entries()) {
    const started = Date.now();
    let status = 0;
    let body = null;
    // A connection that never reached the miner says nothing about its answer, so it is tried again.
    for (let attempt = 0; attempt < 6 && !status; attempt++) try {
      if (attempt) await new Promise((done) => setTimeout(done, 3000));
      const res = await fetch(base(name) + path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(c.params),
        signal: AbortSignal.timeout(90_000),
      });
      status = res.status;
      body = await res.json();
      // The miners allow a few requests a minute; wait the minute out. A spent day's budget is a real failure.
      if (status === 429 && body.error?.code === "rate_limited" && attempt < 5) {
        status = 0;
        await new Promise((done) => setTimeout(done, 58_000));
      }
    } catch (error) {
      body = { error: { message: error.message } };
    }
    // A case may expect a typed refusal by naming its status.
    const failed = c.expect.filter(([p, op, x]) => status !== (c.status ?? 200) || !ops[op](at(body, p), x));
    rows.push({ n: i + 1, q: c.q, pass: !failed.length, status, ms: Date.now() - started, failed, result: body.result ?? body.error, models: body.sources?.map((s) => s.name) });
    console.log(`${name} #${i + 1} ${failed.length ? "FAIL" : "pass"} ${status} ${Date.now() - started}ms`);
    for (const [p, op, x] of failed) console.log(`    ${p} ${op} ${JSON.stringify(x)} got ${JSON.stringify(at(body, p) ?? body.error)?.slice(0, 220)}`);
  }
  const passed = rows.filter((r) => r.pass).length;
  console.log(`== ${name}: ${passed}/${rows.length}`);
  if (passed < 9) failedMiners++;
  writeFileSync(here(`${process.env.CASES ? process.env.CASES + "-" : ""}results/${name}.json`), JSON.stringify({ ran_at: new Date().toISOString(), passed, total: rows.length, rows }, null, 1) + "\n");
}
process.exitCode = failedMiners ? 1 : 0;
