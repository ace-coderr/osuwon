import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, riskSentence } from "../src/risk.ts";
import { splitClauses } from "../src/logic.ts";

const run = (text: string, quote: string, why: string, level = "high") => judge([{ quote, why, level }], splitClauses(text), text);

test("a price with a date is not a charge for paying late", () => {
  const text = "Lumen Prints Ltd must supply 500 brochures by 10 March 2026. Orchid Travel must pay EUR 900 within 30 days of delivery. The brochures were delivered on 9 March 2026. Orchid Travel paid on 2 April 2026.";
  const risk = run(text, "pay EUR 900 within 30 days of delivery", "charges for paying late");
  assert.equal(risk.level, "low");
  assert.equal(risk.findings.length, 0);
  assert.match(riskSentence(risk), /^Risk: low; /);
});

test("a risk is kept when the quoted words state it", () => {
  const cases: [string, string, string][] = [
    ["Invoices are due in 7 days. A charge of 2% a month is added to any sum paid late.", "A charge of 2% a month is added to any sum paid late", "charges for paying late"],
    ["If rent arrives after the 5th, a further EUR 35 is put on top of it.", "a further EUR 35 is put on top of it", "charges for paying late"],
    ["The deposit of EUR 500 is not refundable.", "The deposit of EUR 500 is not refundable", "money not returned"],
    ["The lease carries on for a further year unless the Tenant objects.", "carries on for a further year", "renews by itself"],
    ["The Host may cancel the booking for any reason.", "may cancel the booking for any reason", "one side can end the deal"],
    ["The Agent shall indemnify the Owner against every claim.", "shall indemnify the Owner against every claim", "indemnity"],
    ["The Driver shall not work for a rival firm for 12 months.", "shall not work for a rival firm", "restriction on competing"],
  ];
  for (const [text, quote, why] of cases) {
    const risk = run(text, quote, why);
    assert.equal(risk.findings.length, 1, text);
    assert.equal(risk.level, "high", text);
  }
});

test("words that do not state the risk named are dropped, and the level with them", () => {
  const cases: [string, string, string][] = [
    ["The Baker shall deliver 200 loaves each Monday.", "shall deliver 200 loaves each Monday", "one-sided duty"],
    ["The Client shall pay a fee of EUR 900 within 30 days.", "shall pay a fee of EUR 900 within 30 days", "charges for paying late"],
    ["Either party may end this agreement on 30 days' notice.", "Either party may end this agreement", "one side can end the deal"],
    ["The Surveyor's liability is limited to the fee paid.", "liability is limited to the fee paid", "liability for damage"],
    ["Each of them shall keep the other's information private.", "keep the other's information private", "money held back"],
    ["The licence does not continue after June unless both agree in writing.", "does not continue after June unless both agree", "renews by itself"],
  ];
  for (const [text, quote, why] of cases) assert.equal(run(text, quote, why).level, "low", text);
});

test("a reason the words do not bear out is replaced by what they do state", () => {
  const text = "The Supplier may change the price at any time.";
  const risk = run(text, "may change the price at any time", "money is not returned");
  assert.deepEqual(risk.findings.map((f) => f.why), ["one side can end or change the deal"]);
  // A late charge is never replaced: the words must be about one, or the finding goes.
  assert.equal(run(text, "may change the price at any time", "charges for paying late").level, "low");
});

test('"unlimited" needs words that leave a payment open', () => {
  const late = "A fee of EUR 20 is added to any payment made late.";
  assert.equal(run(late, "A fee of EUR 20 is added to any payment made late", "late fee", "unlimited").level, "high");
  const open = "The Carrier shall pay for all loss, however large.";
  assert.equal(run(open, "shall pay for all loss, however large", "liability with no maximum", "unlimited").level, "unlimited");
});

test("a quotation cut short of the risk is widened to its sentence", () => {
  const text = "2. The Member's plan renews automatically for a further year unless cancelled.";
  const risk = run(text, "The Member's plan", "renews by itself");
  assert.equal(risk.findings[0].quote, "The Member's plan renews automatically for a further year unless cancelled");
});

test("other wordings of a late charge, a renewal and a price change are still read", () => {
  const cases: [string, string, string][] = [
    ["Bills not cleared by the 20th bear interest at 2% a month while they remain unpaid.", "bear interest at 2% a month", "charges for paying late"],
    ["The plan is renewed for another year unless the Holder stops it.", "renewed for another year unless the Holder stops it", "renews by itself"],
    ["The Club may put up the price when it wishes.", "may put up the price", "one side can change the deal"],
  ];
  for (const [text, quote, why] of cases) assert.equal(run(text, quote, why).findings.length, 1, text);
});

test("a quotation with its middle left out is read as its sentence", () => {
  const text = "The Grocer shall pay ZAR 3,200 for them within 10 days.";
  assert.equal(run(text, "pay ZAR 3,200... within 10 days", "late fee").level, "low");
});
