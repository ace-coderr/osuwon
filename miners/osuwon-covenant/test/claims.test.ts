import { test } from "node:test";
import assert from "node:assert/strict";
import { grounded } from "../src/claims.ts";
import { judge, riskSentence } from "../src/risk.ts";
import { splitClauses } from "../src/logic.ts";

const say = (contract: string, why: string, quote = contract) => grounded(why, quote, contract);
const RENEWS = "1. The Licensee shall pay EUR 1,200 a year. 2. This agreement renews automatically each year.";
const quoted = "This agreement renews automatically each year";

test("automatic renewal with nothing about ending it: that is what is said, not that a party cannot leave", () => {
  const gap = "The agreement renews automatically; the contract does not state whether or how the Licensee can cancel";
  for (const why of ["Licensee cannot leave the agreement", "The Licensee is locked in", "Licensee has no right to cancel", "Licensee cannot terminate the renewal", "The Licensee can't get out"]) {
    assert.equal(say(RENEWS, why, quoted), gap, why);
  }
  assert.equal(say(RENEWS, "one side cannot leave", quoted), "The agreement renews automatically; the contract does not state whether or how it can be cancelled");
  assert.equal(say(RENEWS, "Agreement renews by itself", quoted), "Agreement renews by itself; the contract does not state whether or how it can be cancelled");
});

test("where the contract says how to get out, it is not said to be silent", () => {
  const text = "1. The subscription renews automatically each month unless the Member gives 14 days' notice.";
  assert.equal(say(text, "Member cannot cancel"), "The subscription renews automatically");
  assert.equal(say(text, "Subscription renews by itself"), "Subscription renews by itself");
  const both = "1. This agreement renews automatically. 2. Either party may terminate it on 30 days' notice.";
  assert.equal(say(both, "Client cannot leave", "This agreement renews automatically"), "The agreement renews automatically");
});

test("a real bar on leaving is reported as it is", () => {
  for (const [text, why] of [
    ["The Seller may not terminate this agreement during the first year.", "Seller cannot terminate in the first year"],
    ["The Member cannot cancel this membership before it ends.", "The Member is locked in"],
    ["This booking is non-cancellable and renews automatically each year.", "Customer cannot cancel the booking"],
    ["The Franchisee is committed for the full five years and has no way to leave sooner.", "Franchisee cannot leave"],
    ["Neither party may end this contract before 2030.", "one side cannot leave"],
    ["The Hirer has no right to cancel once the deposit is paid.", "Hirer has no right to cancel"],
  ]) assert.equal(say(text, why), why, why);
});

test("a bar on one party is not said of the other", () => {
  const text = "1. The Supplier may not terminate this agreement. 2. The Customer pays monthly.";
  assert.equal(say(text, "Customer cannot cancel", "The Customer pays monthly"), "The contract does not state whether or how the Customer can cancel");
  assert.equal(say(text, "Supplier cannot terminate", "The Supplier may not terminate this agreement"), "Supplier cannot terminate");
});

test('"alone can end" is kept only where the contract says only', () => {
  assert.equal(say("The Landlord may end this lease at any time.", "The Landlord alone can end the lease"), "The Landlord can end the lease");
  assert.equal(say("Only the Landlord may end this lease early.", "The Landlord alone can end the lease"), "The Landlord alone can end the lease");
});

test("no maximum: said as fact only where the contract says so, otherwise that none is stated", () => {
  assert.equal(say("The Licensee accepts unlimited liability.", "The Licensee's liability has no maximum"), "The Licensee's liability has no maximum");
  assert.equal(say("The Engineer pays to put matters right, however much that comes to.", "Engineer's liability has no maximum"), "Engineer's liability has no maximum");
  const silent = "The Operator shall indemnify the Landowner against every claim from the Operator's use of the site.";
  assert.equal(say(silent, "The Operator's liability has no maximum"), "The Operator's liability has no stated maximum");
  assert.equal(say(silent, "Unlimited indemnity for the Landowner"), "indemnity with no stated maximum for the Landowner");
  assert.equal(say(silent, "Operator indemnifies without limit"), "Operator indemnifies with no stated maximum");
  assert.equal(say("The Hirer's liability is limited to EUR 500.", "Hirer's liability has no maximum"), "a term that exposes one side");
  const found = (contract: string, why: string) => riskSentence(judge([{ quote: contract, why, level: "unlimited" }], splitClauses(contract), contract));
  assert.equal(found(silent, "The Operator's liability has no maximum"), "Risk: unlimited; the Operator's liability has no stated maximum.");
  assert.match(found("The Licensee accepts unlimited liability.", "The Licensee's liability has no maximum"), /has no maximum, so the exposure is open-ended\.$/);
});

test("notice, refunds, exclusivity, permanence and other bars need the contract's words too", () => {
  assert.equal(say("The Licensor may change the fees at any time without notice.", "Licensor can change fees without notice"), "Licensor can change fees without notice");
  assert.equal(say("The Licensor may change the fees at any time.", "Licensor can change fees without notice"), "Licensor can change fees with no notice period stated");
  assert.equal(say("The Licensor may change the fees on 30 days' notice.", "Licensor can change fees without notice"), "Licensor can change fees");
  assert.equal(say("The deposit of EUR 200 is non-refundable.", "Deposit is not refundable"), "Deposit is not refundable");
  assert.equal(say("The Tenant shall pay a deposit of EUR 200.", "Tenant's deposit is non-refundable"), "The contract does not state whether the money is returned");
  assert.equal(say("The Advertiser shall pay the full fee even if the advertisement is withdrawn.", "Payment not returned if withdrawn"), "Payment not returned if withdrawn");
  assert.equal(say("The Cafe shall buy coffee beans only from the Roaster.", "The Cafe cannot deal with others"), "The Cafe is limited in who it can deal with, as the quoted words set out");
  assert.equal(say("The Agent may not deal with any other maker.", "Agent cannot deal with others"), "Agent cannot deal with others");
  assert.equal(say("The Agent shall be the sole supplier of parts.", "Agent is the exclusive supplier"), "Agent is the exclusive supplier");
  assert.equal(say("The Buyer shall order parts from the Seller.", "Exclusive dealing ties the Buyer"), "The contract does not state that the arrangement is exclusive");
  assert.equal(say("The Author grants the Publisher the rights in the work.", "Author gives the rights for ever"), "Author gives the rights");
  assert.equal(say("The Author grants the rights in perpetuity.", "Author gives the rights for ever"), "Author gives the rights for ever");
  assert.equal(say("The Landlord may change the house rules.", "Tenant cannot object to changes"), "The contract does not state whether Tenant can object to changes");
  assert.equal(say("The Tenant may not sublet the flat.", "Tenant cannot sublet"), "Tenant cannot sublet");
});
