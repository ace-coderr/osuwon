// Five live calls, chosen for needing the model: classify 9 and 10, extract 8 and 4, covenant 6 (1-based, in tools/node-check/cases).
// Each is graded with the node-check expectations. Usage: node five.mjs      writes evidence/quality-live-${process.env.LABEL ?? "five"}.json
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const at = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const text = (v) => (typeof v === "string" ? v : JSON.stringify(v ?? null)).toLowerCase();
const ops = {
  eq: (v, x) => JSON.stringify(v) === JSON.stringify(x), ieq: (v, x) => text(v) === String(x).toLowerCase(), has: (v, x) => text(v).includes(String(x).toLowerCase()),
  lacks: (v, x) => !text(v).includes(String(x).toLowerCase()), count: (v, x) => Array.isArray(v) && v.length === x, atLeast: (v, x) => typeof v === "number" && v >= x, maxLen: (v, x) => typeof v === "string" && v.length <= x,
};
// PICK="osuwon-covenant:5,osuwon-classify:8" (0-based case numbers) chooses other calls.
const PICK = (process.env.PICK ?? "osuwon-classify:8,osuwon-classify:9,osuwon-extract:7,osuwon-extract:3,osuwon-covenant:5").split(",").map((p) => [p.split(":")[0], +p.split(":")[1]]);
const rows = [];
for (const [name, i] of PICK) {
  const { path, cases } = JSON.parse(readFileSync(new URL(`tools/node-check/cases/${name}.json`, root), "utf8"));
  const c = cases[i];
  const started = Date.now();
  let status = 0, body = null;
  try {
    const res = await fetch(`https://${name}.ace-won.workers.dev${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c.params), signal: AbortSignal.timeout(60_000) });
    status = res.status; body = await res.json();
  } catch (e) { body = { error: { message: String(e?.message) } }; }
  const failed = c.expect.filter(([p, op, x]) => status !== 200 || !ops[op](at(body, p), x));
  const row = { miner: name, case: i + 1, q: c.q, pass: !failed.length, status, ms: Date.now() - started, models: (body.sources ?? []).map((s) => s.name), failed: failed.map(([p, op, x]) => ({ path: p, op, want: x, got: String(JSON.stringify(at(body, p) ?? body.error)).slice(0, 300) })), result: body.result ?? body.error };
  rows.push(row);
  console.log(`${name} #${i + 1} ${row.pass ? "pass" : "FAIL"} http ${status} ${row.ms}ms models ${row.models.map((m) => m.split("/").pop()).join(",") || "none (rules only)"}`);
  for (const f of row.failed) console.log(`    ${f.path} ${f.op} ${JSON.stringify(f.want)} got ${f.got}`);
}
writeFileSync(new URL(`evidence/quality-live-${process.env.LABEL ?? "five"}.json`, root), JSON.stringify({ ran_at: new Date().toISOString(), passed: rows.filter((r) => r.pass).length, total: rows.length, rows }, null, 1));
console.log(`${rows.filter((r) => r.pass).length}/${rows.length} passed`);
