import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { judge, riskSentence } from "../src/risk.ts";
import { splitClauses } from "../src/logic.ts";

const TEXT = "1. The Tenant shall pay rent monthly.\n2. The Landlord may end this lease at any time on seven days' notice.";
const clauses = splitClauses(TEXT);
const named = (quote: string, level = "high") => ({ quote, level, why: "The Landlord alone can end the lease." });

test("a risk is kept only if the words it quotes are in the contract", () => {
  const risk = judge([named("may end this lease at any time"), named("may seize the Tenant's goods")], clauses, TEXT);
  assert.equal(risk.level, "high");
  assert.equal(risk.findings.length, 1);
  assert.equal(risk.findings[0].clause, clauses[1].id);
  assert.match(riskSentence(risk), /^Risk: high; the Landlord alone can end the lease\.$/);
  // Curly quotation marks, case and spacing are not a difference.
  assert.equal(judge([named("\u201CMay end this  lease at any time on seven days\u2019 notice.\u201D", "unlimited")], clauses, TEXT).level, "unlimited");
});

test('"low" is said only when the model named nothing', () => {
  assert.equal(judge([], clauses, TEXT).level, "low");
  for (const reply of [null, [named("may seize the Tenant's goods")], [named("lease")], [{}], ["may end this lease at any time"]]) {
    assert.equal(judge(reply as any, clauses, TEXT).level, "not assessed", JSON.stringify(reply));
  }
});

let caller = 0;
const audit = async (AI: unknown) => {
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", body: JSON.stringify({ contract: TEXT }), headers: { "content-type": "application/json", "cf-connecting-ip": `192.0.2.${++caller}` } }),
    { AI, NOW: () => new Date("2026-12-22T12:00:00Z") } as any,
  );
  assert.equal(res.status, 200);
  return (await res.json()) as any;
};
const says = (reply: string) => ({ run: async () => ({ response: reply }) });

test("the answer carries the level, the quotation and the clause it is in", async () => {
  const body = await audit(says(JSON.stringify({ risks: [named("may end this lease at any time")] })));
  assert.equal(body.result.risk.level, "high");
  assert.match(body.result.risk.reasons[0], /“may end this lease at any time”$/);
  assert.match(body.result.summary, /Risk: high; the Landlord alone can end the lease\.$/);
  assert.deepEqual(body.result.risks.map((r: any) => r.flags), [["The Landlord alone can end the lease"]]);
  assert.ok((await audit(says('{"risks":[]}'))).result.summary.includes("Risk: low;"));
});

test("a model that is down, refused or unintelligible gives no level, never low", async () => {
  const down = { run: async () => { throw new Error("down"); } };
  const spent = { run: async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); } };
  for (const AI of [down, spent, says("no json"), says("{}"), says('{"risks":"none"}')]) {
    const body = await audit(AI);
    assert.equal(body.result.risk, undefined);
    assert.match(body.result.summary, /Risk: not assessed\.$/);
    assert.doesNotMatch(body.result.summary, /Risk: low/);
    assert.ok(body.limits.some((l: string) => /not assessed/.test(l)));
  }
});
