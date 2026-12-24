import { test } from "node:test";
import assert from "node:assert/strict";
import { settle, weigh, type Duty, type Seen } from "../src/facts.ts";

const duty = (action: string, party: string | null = null): Duty => ({ party, action, wording: action, deadline: null, relative: null, payment: null });
const status = (duties: Duty[], record: string[], seen: Seen[]) => weigh(duties, record, 2026, "2026-12-23", seen).map((f, i) => settle(f, duties[i].deadline, "2026-12-23"));

test("a pair from the model is used where the words hold up", () => {
  const duties = [{ ...duty("launch the booking website by 1 April 2026", "Pixel Wharf"), deadline: "2026-04-01" }];
  const record = ["The site went live on 9 April 2026."];
  assert.deepEqual(status(duties, record, []), [null]);
  assert.deepEqual(status(duties, record, [{ duty: 0, report: record[0] }]), ["met late"]);
});

test("someone else's act does not settle a duty that names nobody, whatever the model says", () => {
  const record = ["A colleague of the warden cleared some litter on 3 August 2026."];
  assert.deepEqual(status([duty("leave the meadow clean")], record, [{ duty: 0, report: record[0] }]), [null]);
});

test("a plan, another thing and another payee are not taken on the model's word", () => {
  const pair = (action: string, party: string, record: string) => status([duty(action, party)], [record], [{ duty: 0, report: record }])[0];
  assert.equal(pair("fit the panels", "Solar Nest", "Solar Nest confirmed the panels would be fitted the following week."), null);
  assert.equal(pair("replace the north window", "the Glazier", "The south window was replaced on 28 May 2026."), null);
  assert.equal(pair("pay GBP 3,600", "the couple", "The couple paid their florist GBP 3,600 on 10 September 2026."), null);
});
