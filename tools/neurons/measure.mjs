// Neurons per request, measured offline on our recorded inputs, with no model call and no network.
// Each miner runs for real with a stand-in model that records what it was sent (messages, max_tokens, model id) and answers in the
// format the request asks for. Input tokens use the same estimator the budget guard uses (it errs high).
//   reserve  = neurons(model, input, max_tokens): the most a call can cost, and what the budget counter takes before the call.
//   typical  = neurons(model, input, tokens of the stand-in reply): what a normal reply costs.
// Usage: node measure.mjs [label]      writes evidence/neurons-<label>.json
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url);
const imp = (p) => import(new URL(p, ROOT).href);
const { estimateTokens, neurons } = await imp("packages/core/src/budget.ts");
const label = process.argv[2] ?? "run";

const cases = (name) => JSON.parse(readFileSync(new URL(`tools/node-check/cases/${name}.json`, ROOT), "utf8")).cases.map((c) => ({ from: "node-check", ...c.params, _label: c.expect?.find((e) => e[0] === "result.category" && e[1] === "eq")?.[2] }));
// The pool rows are private: a folder outside the repository (tools/pool/paths.py says where).
const privateDir = process.env.OSUWON_PRIVATE ?? join(fileURLToPath(ROOT), "..", "osuwon-private");
const pool = readFileSync(join(privateDir, "pool", "CONTRACT_OBLIGATION_AUDIT_GENERAL", "rows.jsonl"), "utf8").trim().split("\n").map((l) => ({ from: "pool", contract: JSON.parse(l).prompt }));
const { CONTRACTS } = await imp("tools/covenant-live/contracts.mjs");
const SETS = {
  "osuwon-covenant": { path: "/audit", inputs: [...cases("osuwon-covenant"), ...pool, ...CONTRACTS.map((c) => ({ from: "fresh", contract: c.text }))] },
  "osuwon-extract": { path: "/extract", inputs: cases("osuwon-extract") },
  "osuwon-classify": { path: "/classify", inputs: cases("osuwon-classify") },
};

/** What a model would write for this request, in the format the request asks for. Short, as models are at temperature 0. */
function standIn(miner, messages, label) {
  const system = messages[0].content, user = messages[1].content;
  if (miner === "osuwon-covenant") {
    const ask = [...user.matchAll(/^\[(\d+)\] (.*)$/gm)];
    const old = /"performed"/.test(system);
    return JSON.stringify({ obligations: ask.map(([, id, text]) => (old
      ? { clause: +id, party: "the party named in the text", action: text.split(/(?<=[.;])\s/)[0].slice(0, 110), trigger: null, condition: null, penalty: null, performed: "unknown", evidence: null }
      : { c: +id, p: "the party named in the text", a: text.split(/(?<=[.;])\s/)[0].slice(0, 110) })) });
  }
  if (miner === "osuwon-extract") {
    const fields = JSON.parse(/requested_fields">\n([\s\S]*?)\n<\/data-/.exec(user)?.[1] ?? "[]");
    const old = /"entities"/.test(system) && /"title"/.test(system);
    // A value that is really in the document (what a model gives when it finds the field), or, with ESCALATE=1, one that is not (a field the small model misses).
    const doc = /name="document">\n([\s\S]*?)\n<\/data-/.exec(user)?.[1] ?? "";
    const found = process.env.ESCALATE ? "not in the document at all" : doc.replace(/\s+/g, " ").slice(0, 24);
    return JSON.stringify(old
      ? { fields: Object.fromEntries(fields.map((f) => [f, found])), entities: [{ type: "organization", value: "Example Ltd" }, { type: "person", value: "A. Person" }], title: "Document title" }
      : { fields: Object.fromEntries(fields.map((f) => [f, found])) });
  }
  // The right category, found in the list as shown (so readings in opposite order agree, as they do when the model is right).
  const shown = [...user.matchAll(/^(\d+)\. (.*)$/gm)];
  const hit = shown.find((m) => m[2].toLowerCase() === String(label ?? "").toLowerCase()) ?? shown[0];
  return JSON.stringify({ number: +hit[1], category: hit[2], reason: "The text names the thing that decides it.", confidence: 0.8 });
}

const out = {};
for (const [name, set] of Object.entries(SETS)) {
  const { default: miner } = await imp(`miners/${name}/src/index.ts`);
  const rows = [];
  let n = 0;
  for (const input of set.inputs) {
    const calls = [];
    const AI = {
      run: async (model, body) => {
        const tokensIn = body.messages.reduce((t, m) => t + estimateTokens(m.content) + 4, 0);
        const reply = standIn(name, body.messages, input._label);
        calls.push({ model: model.split("/").pop(), tokensIn, maxOut: body.max_tokens, tokensOut: estimateTokens(reply), reserve: neurons(model, tokensIn, body.max_tokens), typical: neurons(model, tokensIn, estimateTokens(reply)) });
        return { response: reply, usage: { prompt_tokens: tokensIn, completion_tokens: estimateTokens(reply) } };
      },
    };
    const { from, _label, ...params } = input;
    const res = await miner.fetch(new Request(`https://m.test${set.path}`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `198.18.0.${++n % 250}` } , body: JSON.stringify(params) }), { AI, NOW: () => new Date("2026-12-21T12:00:00Z") });
    rows.push({ from, status: res.status, calls: calls.length, reserve: calls.reduce((t, c) => t + c.reserve, 0), typical: calls.reduce((t, c) => t + c.typical, 0), detail: calls });
  }
  const sum = (k) => rows.reduce((t, r) => t + r[k], 0);
  out[name] = { requests: rows.length, answered: rows.filter((r) => r.status === 200).length, model_calls: sum("calls"), reserve_total: Math.round(sum("reserve")), typical_total: Math.round(sum("typical")),
    reserve_per_request: +(sum("reserve") / rows.length).toFixed(1), typical_per_request: +(sum("typical") / rows.length).toFixed(1),
    worst_reserve: +Math.max(...rows.map((r) => r.reserve)).toFixed(1), requests_without_model: rows.filter((r) => r.calls === 0).length, rows };
}
writeFileSync(new URL(`evidence/neurons-${label}${process.env.ESCALATE ? "-escalating" : ""}.json`, ROOT), JSON.stringify(out, null, 1));
console.log(`neurons per request, ${label} (offline, ${new Date().toISOString().slice(0, 10)})`);
console.log("miner".padEnd(18), "reqs", "answered", "modelcalls", "no-model", "reserve/req", "typical/req", "worst");
for (const [name, m] of Object.entries(out)) console.log(name.padEnd(18), String(m.requests).padStart(4), String(m.answered).padStart(8), String(m.model_calls).padStart(10), String(m.requests_without_model).padStart(8), String(m.reserve_per_request).padStart(11), String(m.typical_per_request).padStart(11), String(m.worst_reserve).padStart(6));
