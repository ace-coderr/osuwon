// Asks the deployed Citation miner the question-style cases: node tools/citation/score.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { titleKey, plainTitle } from "../../miners/osuwon-citation/src/logic.ts";

const { cases } = JSON.parse(readFileSync(new URL("./questions-25dec.json", import.meta.url), "utf8"));
const rows = [];
for (const c of cases) {
  const started = Date.now();
  const res = await fetch(`https://osuwon-citation.ace-won.workers.dev/citation?query=${encodeURIComponent(c.query)}`);
  const r = (await res.json()).result;
  const first = r?.papers?.[0] ?? null;
  const got = { status: res.status, searched: r?.searched?.text ?? null, from_year: r?.searched?.from_year ?? null, papers: r?.papers?.length ?? 0, first: first && { title: first.title, year: first.year } };
  const pass = c.topic
    ? c.topic.some((t) => plainTitle(t) === plainTitle(got.searched ?? "")) && got.from_year === (c.from_year ?? null) && got.papers >= 3
    : Boolean(first) && titleKey(first.title) === titleKey(c.title) && c.years.includes(first.year);
  rows.push({ id: c.id, query: c.query, pass, ms: Date.now() - started, got });
  console.log(c.id, pass ? "pass" : "FAIL", Date.now() - started, "ms", JSON.stringify(got));
  await new Promise((done) => setTimeout(done, 3500));
}
const out = { run_at: new Date().toISOString(), passed: rows.filter((r) => r.pass).length, cases: rows.length, rows };
console.log(`${out.passed}/${out.cases}`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + "\n");
