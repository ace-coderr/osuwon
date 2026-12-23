import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { factSentences } from "../src/facts.ts";
import { missingClauses } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

let caller = 0;
/** No model is needed: every duty here is worded with "shall", and the risk judgement is left out. */
async function audit(contract: string) {
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `198.51.100.${++caller}` }, body: JSON.stringify({ contract }) }),
    { AI: { run: async () => ({ response: "{}" }) }, NOW: () => new Date("2026-12-23T12:00:00Z") } as any,
  );
  const body = (await res.json()) as any;
  assert.equal(await verifyEnvelope(body), true);
  return body.result;
}
const statuses = (r: any) => r.obligation_details.filter((o: any) => !o.term_only).map((o: any) => o.status);

const BAKERY = "Harbour Bakery Pty Ltd shall deliver 200 loaves to Quay Cafe each Monday by 7am. Quay Cafe shall pay AUD 640 within 14 days of each invoice. Either party may end this agreement with 30 days written notice. Performance record: all Monday deliveries in November 2026 arrived before 7am. Quay Cafe paid the 2 November invoice on 25 November 2026.";

test("deliveries on time and a payment nine days late", async () => {
  const r = await audit(BAKERY);
  assert.equal(r.verdict, "Partially compliant");
  assert.deepEqual(statuses(r), ["met", "met late"]);
  assert.deepEqual([r.obligation_details[1].deadline, r.obligation_details[1].performed_on], ["2026-11-16", "2026-11-25"]);
  assert.equal(r.obligations.length, 3);
  for (const line of r.obligations) assert.doesNotMatch(line, /record|arrived|invoice on/i);
  assert.ok(!r.missing_clauses.includes("termination"));
});

test("a record is told apart from the terms", () => {
  assert.equal(factSentences(BAKERY).length, 2);
  for (const term of ["The Tenant shall pay rent.", "Payment is due within 7 days of delivery.", "Fees already paid are non-refundable.", "Title in goods delivered passes on payment.", "If the fee has not been paid, access stops.", "Either party may end this agreement with 30 days notice."]) assert.equal(factSentences(term).length, 0, term);
});

test("a delivery dates the period a payment counts from, and a part delivery is partly met", async () => {
  const r = await audit("The Farm shall deliver 40 crates of eggs each Friday. The Market shall pay within 5 days of delivery. Only 25 crates of eggs arrived on 6 November 2026. The Market paid on 9 November 2026.");
  assert.equal(r.verdict, "Partially compliant");
  assert.deepEqual(statuses(r), ["partly met", "met"]);
});

test("accounts that contradict each other are Unclear, and the answer says about what", async () => {
  const r = await audit("The Courier shall deliver the parcel by 3 November 2026. The Courier says the parcel was delivered on 2 November 2026. The customer says it never arrived.");
  assert.equal(r.verdict, "Unclear");
  assert.match(r.missing_facts[0], /conflicts on/);
  assert.match(r.summary, /^Unclear as of 2026-12-23: the text does not settle which account is right/);
});

test("a duty nothing is said about is named", async () => {
  const r = await audit("The Studio shall deliver the photos by 10 November 2026. The Client shall pay CAD 800 within 14 days of delivery. The photos were delivered on 9 November 2026.");
  assert.equal(r.verdict, "Unclear");
  assert.deepEqual(statuses(r), ["met", "past due date, performance not stated"]);
  assert.equal(r.missing_facts.length, 1);
  assert.match(r.missing_facts[0], /pay CAD 800/);
});

test("times of day and general statements are read", async () => {
  assert.equal((await audit("The Caterer shall deliver lunch by 12pm on each training day. Delivery log: lunch arrived at 12:40pm on 4 November 2026.")).verdict, "Non-compliant");
  assert.equal((await audit("The Guard shall submit a patrol report each Monday. No report has been late so far.")).verdict, "Compliant");
});

test("two reports joined by \"and\" date two duties", async () => {
  const r = await audit("1. The Provider shall deploy the portal by 1 March 2026. 2. The Provider shall train staff by 1 April 2026. As of 1 May 2026, the portal was deployed on 25 February 2026 and staff training was completed on 30 March 2026.");
  assert.equal(r.verdict, "Compliant");
});

test("a term with a past participle in it is not a record", () => {
  assert.equal(factSentences("The Distributor is tied to this arrangement for a fixed term of five years and has no right to end it early for any reason.").length, 0);
  assert.ok(missingClauses("Acme shall deliver the remediation plan by 1 August 2026.").includes("dispute resolution"));
});

test("a kind of clause is found however it is worded", () => {
  const worded: [string, string][] = [
    ["termination", "Either party may end this agreement with 30 days written notice."],
    ["termination", "The Member may cancel at any time."],
    ["limitation of liability", "The Host is not liable for lost data."],
    ["confidentiality", "Each side shall hold the other's figures in confidence."],
    ["governing law", "This agreement is under Kenyan law."],
    ["intellectual property", "All drawings belong to the Client."],
    ["force majeure", "Neither side is in breach for delay caused by flood or strike, and is excused."],
    ["dispute resolution", "Any disagreement shall be decided by a single referee."],
  ];
  for (const [name, text] of worded) assert.ok(!missingClauses(text).includes(name), `${name}: ${text}`);
  assert.ok(missingClauses("The Baker shall deliver bread.").includes("termination"));
});
