// Scores the impact query on the cases written down beforehand: node tools/links/score.mjs [out.json]
import { readFileSync, writeFileSync } from "node:fs";
import { impact } from "../../miners/osuwon-footing/src/impact.ts";

const { cases } = JSON.parse(readFileSync(new URL("./expected-22dec.json", import.meta.url), "utf8"));
const rows = cases.map((c) => {
  const r = impact(c.ask, 3);
  const got = [1, 2, 3].map((n) => r.relies_on_it.filter((d) => d.order === n).map((d) => d.organisation));
  const same = r.recognised === c.recognised && got.every((g, i) => [...g].sort().join("|") === [...c.orders[i]].sort().join("|"));
  return { ask: c.ask, right: same, got: { recognised: r.recognised, orders: got }, similar: r.similar_names };
});
const out = { run_at: new Date().toISOString(), right: rows.filter((r) => r.right).length, cases: rows.length, rows };
console.log(`${out.right}/${out.cases}`);
for (const r of rows.filter((x) => !x.right)) console.log(r.ask, JSON.stringify(r.got));
for (const r of rows.filter((x) => x.similar.length)) console.log("similar for", r.ask, JSON.stringify(r.similar));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(out, null, 1) + "\n");
