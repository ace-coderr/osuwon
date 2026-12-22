// Asks a covenant Worker the ten fresh contracts and scores each answer.
// Usage: node run.mjs [base-url] [contracts module]      (default: the live Worker). Spends model budget on the live Worker: run it once the day's allowance has reset.
// Score per contract (0..1, equal weights): every named figure is in the summary; the stated risk level is right; the verdict is right where the
// text fixes it; the summary reads as 1-2 plain sentences with a risk sentence; every clause is a verbatim quotation. Nothing here calls a judge.
const { CONTRACTS } = await import(process.argv[3] ?? "./contracts.mjs");

const base = process.argv[2] ?? "https://osuwon-covenant.ace-won.workers.dev";
const norm = (s) => s.toLowerCase().replace(/[\s,]/g, "");
const rows = [];
for (const c of CONTRACTS) {
  let body = null, status = 0, ms = 0;
  const t = Date.now();
  try {
    const res = await fetch(`${base}/audit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contract: c.text }), signal: AbortSignal.timeout(40_000) });
    status = res.status;
    body = await res.json();
  } catch (e) { body = { error: { code: String(e?.name ?? e) } }; }
  ms = Date.now() - t;
  const r = body?.result;
  const checks = {};
  if (r) {
    const summary = String(r.summary ?? "");
    const missing = c.figures.filter((f) => !norm(summary).includes(norm(f)) && !norm(JSON.stringify(r.obligations)).includes(norm(f)));
    checks.figures = c.figures.length ? (c.figures.length - missing.length) / c.figures.length : 1;
    checks.risk = new RegExp(`Risk: ${c.risk}\\b`).test(summary) ? 1 : 0;
    checks.verdict = c.verdict ? (r.verdict === c.verdict ? 1 : 0) : 1;
    const sentences = summary.split(/(?<=[.!?])\s+/).filter(Boolean).length;
    checks.plain = sentences <= 4 && !/Not found|characters \d|clause \d/.test(summary) && Array.isArray(r.obligations) && r.obligations.every((o) => !/;\s*(?:OVERDUE|OPEN)|characters \d/.test(o)) ? 1 : 0;
    checks.verbatim = Array.isArray(r.clauses) && r.clauses.length > 0 && r.clauses.every((q) => c.text.includes(q)) ? 1 : 0;
    var note = { missing, summary };
  }
  const score = r ? Object.values(checks).reduce((a, b) => a + b, 0) / Object.keys(checks).length : 0;
  rows.push({ id: c.id, status, ms, score, checks, verdict: r?.verdict, risk: r?.risk?.level, ...(r ? note : { error: body?.error?.code }) });
}
for (const x of rows) {
  console.log(`${x.id}  http ${x.status}  ${x.ms} ms  score ${x.score.toFixed(2)}  ${JSON.stringify(x.checks ?? {})}`);
  if (x.missing?.length) console.log(`    missing figures: ${x.missing.join(", ")}`);
  if (x.error) console.log(`    error: ${x.error}`);
}
const total = rows.reduce((a, x) => a + x.score, 0) / rows.length;
console.log(`\nSCORE ${total.toFixed(3)} over ${rows.length} contracts; ${rows.filter((x) => x.score === 1).length} perfect; ${rows.filter((x) => x.status !== 200).length} not answered`);
if (process.env.SHOW) for (const x of rows) console.log(`\n${x.id}\n  ${x.verdict} | risk ${x.risk}\n  ${x.summary}`);
