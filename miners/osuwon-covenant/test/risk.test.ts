import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { judge, plainWhy, riskSentence } from "../src/risk.ts";
import { groundObligations, obligationSentence, splitClauses } from "../src/logic.ts";

const TEXT = "1. The Tenant shall pay rent monthly.\n2. The Landlord may end this lease at any time on seven days' notice.";
const clauses = splitClauses(TEXT);
const named = (quote: string, level = "high") => ({ quote, level, why: "The Landlord alone can end the lease." });

test("a risk is kept only if the words it quotes are in the contract", () => {
  const risk = judge([named("may end this lease at any time"), named("may seize the Tenant's goods")], clauses, TEXT);
  assert.equal(risk.level, "high");
  assert.equal(risk.findings.length, 1);
  assert.equal(risk.findings[0].clause, clauses[1].id);
  assert.match(riskSentence(risk), /^Risk: high; the Landlord can end the lease\.$/);
  // Curly quotation marks, case and spacing are not a difference.
  assert.equal(judge([named("\u201CMay end this  lease at any time on seven days\u2019 notice.\u201D")], clauses, TEXT).findings.length, 1);
  // A right to end the lease leaves no one paying without a maximum, so "unlimited" is not borne out.
  assert.equal(judge([named("may end this lease at any time", "unlimited")], clauses, TEXT).level, "high");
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
  assert.match(body.result.summary, /Risk: high; the Landlord can end the lease\.$/);
  assert.deepEqual(body.result.risks.map((r: any) => r.flags), [["The Landlord can end the lease"]]);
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

test("an uncapped exposure is said as the party's liability having no maximum", () => {
  const text = "1. The Licensee accepts unlimited liability. 2. Acme accepts unlimited liability.";
  const cases: [string, string][] = [
    ["licensee can pay with no maximum", "The Licensee's liability has no maximum"],
    ["The Licensee may have to pay without any limit", "The Licensee's liability has no maximum"],
    ["Acme could be liable without a cap for data loss", "Acme's liability has no maximum for data loss"],
    ["Either party can pay with no maximum", "Either party's liability has no maximum"],
    ["Engineer pays all costs to fix errors", "Engineer pays all costs to fix errors"],
    ["Supplier can end the deal without limit on reasons", "Supplier can end the deal without limit on reasons"],
  ];
  for (const [given, said] of cases) assert.equal(plainWhy(given, text), said, given);
  const found = (quote: string, why: string) => judge([{ quote, why, level: "unlimited" }], splitClauses(text), text);
  assert.match(riskSentence(found("The Licensee accepts unlimited liability", "licensee can pay with no maximum")), /^Risk: unlimited; the Licensee's liability has no maximum, so/);
  assert.match(riskSentence(found("Acme accepts unlimited liability", "Acme can pay with no maximum")), /^Risk: unlimited; Acme's liability has no maximum, so/);
});

test('"must" goes before a task, not before what the contract states of the deal or a party', () => {
  const said = (text: string, party: string, action: string) => {
    const [o] = groundObligations([{ clause: 1, party, action }], splitClauses(text), text, "2026-12-22");
    return obligationSentence(o);
  };
  const renews = "1. This agreement renews automatically each year.";
  for (const action of ["renews automatically each year", "renew automatically each year"]) assert.equal(said(renews, "This agreement", action), "This agreement renews automatically each year");
  assert.equal(said("1. The Licensee accepts unlimited liability.", "The Licensee", "accept unlimited liability"), "The Licensee accepts unlimited liability");
  assert.equal(said("1. The Licensor may change the fees at any time.", "The Licensor", "may change the fees at any time"), "The Licensor may change the fees at any time");
  assert.match(said("1. The Client is due to pay the balance on delivery.", "The Client", "is due to pay the balance on delivery"), /^The Client is due to pay/);
  assert.match(said("1. The Client shall pay the balance on delivery.", "The Client", "pay the balance on delivery"), /^The Client must pay the balance/);
  assert.match(said("1. The Studio delivers the logo by 15 January 2027.", "The Studio", "delivers the logo by 15 January 2027"), /^The Studio must deliver the logo/);
  assert.equal(said("1. This Agreement shall renew automatically each year.", "This Agreement", "renew automatically each year"), "This Agreement renews automatically each year");
  assert.equal(said("1. The Supplier shall accept returns.", "The Supplier", "accept returns"), "The Supplier must accept returns");
});
