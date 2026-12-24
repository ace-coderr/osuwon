// Scores a set of contracts on the Covenant miner, by rule only unless --url or --model is given.
//   node tools/covenant-stress/run.mjs set60.mjs [--src <folder holding index.ts>] [--url https://...] [--out file.json]
//   --model <address> --cache file.json: the real language model, through a local pass-through to Workers AI, with each
//   reply kept so that a second run of the same question costs nothing. Neurons per answer are counted from its usage.
// right: every status, date and the verdict as expected. unclear: nothing asserted that is false, but something left open
// that the text settles. WRONG: a status, date or verdict stated that the text does not support.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const flag = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const { SET } = await import(pathToFileURL(path.join(here, args[0])).href);
const src = flag("--src") ?? path.join(here, "../../miners/osuwon-covenant/src");
const url = flag("--url");
const miner = url ? null : (await import(pathToFileURL(path.resolve(src, "index.ts")).href)).default;
console.warn = console.log = () => {};

const proxy = flag("--model");
const cacheFile = flag("--cache");
const cache = cacheFile && existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) : {};
const { neurons } = await import("../../packages/core/src/budget.ts");
let spent = 0;
const real = {
  run: async (model, inputs) => {
    // The fence around the data carries a random word each time; the question is the same without it.
    const key = JSON.stringify([model, inputs]).replace(/data-[0-9a-f]{8}/g, "data-x");
    if (!cache[key]) {
      const res = await fetch(proxy, { method: "POST", body: JSON.stringify({ model, inputs }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      cache[key] = body.reply;
      if (cacheFile) writeFileSync(cacheFile, JSON.stringify(cache));
    }
    const u = cache[key].usage;
    spent += u ? neurons(model, u.prompt_tokens, u.completion_tokens) : 0;
    return cache[key];
  },
};
const rulesOnly = { run: async () => ({ response: "{}" }) };
const say = (line) => process.stdout.write(`${line}\n`);

const OPEN = ["timing unclear", "done, timing not stated", "past due date, performance not stated", "open"];
const NAME = { M: "met", L: "met late", P: "partly met", O: "overdue", N: "not yet due", D: "disputed" };

let caller = 0;
async function ask(text) {
  const init = { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `198.51.${Math.floor(++caller / 250)}.${caller % 250}` }, body: JSON.stringify({ contract: text }) };
  const res = url
    ? await fetch(`${url}/audit`, init)
    : await miner.fetch(new Request("https://m.test/audit", init), { AI: proxy ? real : rulesOnly, NOW: () => new Date("2026-12-23T12:00:00Z") });
  const body = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${body.error?.code}`);
  return { ...body.result, models: body.sources?.map((s) => s.name) ?? [] };
}

function grade(item, result) {
  const wrong = [], unclear = [];
  const got = result.obligation_details.filter((o) => !o.term_only);
  const used = new Set();
  for (const want of item.duties) {
    let mine = got.filter((o) => want.k.test(`${o.party ?? ""} ${o.action}`));
    // "clean" is the duty that begins with it, not the payment "within 10 days of the cleaning".
    const opens = mine.filter((o) => want.k.exec(o.action)?.index === 0);
    if (opens.length) mine = opens;
    if (!mine.length) unclear.push(`${want.k.source}: no duty read`);
    for (const o of mine) {
      used.add(o);
      const ok = want.s.some((s) => (s === "U" ? OPEN.includes(o.status) : o.status === NAME[s]));
      const label = `${want.k.source}: ${o.status}, expected ${want.s.map((s) => NAME[s] ?? "unclear").join(" or ")}`;
      if (!ok) (OPEN.includes(o.status) ? unclear : wrong).push(label);
      if (want.on && o.performed_on && o.performed_on !== want.on) wrong.push(`${want.k.source}: done ${o.performed_on}, expected ${want.on}`);
      if (want.due && o.deadline && o.deadline !== want.due) wrong.push(`${want.k.source}: due ${o.deadline}, expected ${want.due}`);
      if (want.none && o.performed_on) wrong.push(`${want.k.source}: a report was attached (${o.performed_on}) where none belongs`);
    }
  }
  for (const o of got) if (!used.has(o) && (!OPEN.includes(o.status) || o.performed_on)) wrong.push(`extra duty "${o.action.slice(0, 50)}": ${o.status}`);
  if (!item.verdict.includes(result.verdict)) (result.verdict === "Unclear" ? unclear : wrong).push(`verdict ${result.verdict}, expected ${item.verdict.join(" or ")}`);
  return { grade: wrong.length ? "WRONG" : unclear.length ? "unclear" : "right", wrong, unclear };
}

const rows = [];
for (const item of SET) {
  try {
    const before = spent;
    const result = await ask(item.text);
    rows.push({ id: item.id, ...grade(item, result), risk: result.risk ?? null, ...(proxy && { neurons: Math.round((spent - before) * 10) / 10, assessed: Boolean(result.risk) }) });
  } catch (e) {
    rows.push({ id: item.id, grade: "WRONG", wrong: [`no answer: ${e.message}`], unclear: [], risk: null });
  }
}
const counts = { right: 0, unclear: 0, WRONG: 0 };
for (const r of rows) counts[r.grade]++;
for (const r of rows.filter((r) => r.grade !== "right")) say(`${r.id} ${r.grade}  ${[...r.wrong, ...r.unclear.map((u) => `(open) ${u}`)].join(" | ")}`);
say(JSON.stringify({ set: args[0], contracts: rows.length, ...counts, ...(proxy && { neurons_per_answer: Math.round((spent / rows.length) * 10) / 10, not_assessed: rows.filter((r) => !r.assessed).length }) }));
if (flag("--out")) writeFileSync(flag("--out"), `${JSON.stringify({ set: args[0], counts, rows }, null, 1)}\n`);
