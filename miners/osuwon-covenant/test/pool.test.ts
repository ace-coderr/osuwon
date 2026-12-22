import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import miner from "../src/index.ts";
import { leadInLength, plainVerb, readByRule, splitClauses } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

// The 20 contract questions in pool/CONTRACT_OBLIGATION_AUDIT_GENERAL/rows.jsonl, each with the known-good answer ("chosen")
// the node's judge is shown. Our answer must say what the known-good answer says: the amounts and times, and the risk judgement.
const rows = readFileSync(new URL("../../../pool/CONTRACT_OBLIGATION_AUDIT_GENERAL/rows.jsonl", import.meta.url), "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l) as { prompt: string; chosen: string; rejected: string; provenance: { case: string } });
assert.equal(rows.length, 20);

/** What the known-good answer says about risk, decided by reading each one: unlimited, high (a term that exposes someone), or low. */
const EXPECTED_RISK: Record<string, "unlimited" | "high" | "low"> = {
  "con-two-instalments": "low",
  "con-uncapped-indemnity": "unlimited",
  "con-unlimited-third-party": "unlimited",
  "con-cap-with-carveouts": "unlimited",
  "con-auto-renewal": "high",
  "con-late-interest": "high",
  "con-non-compete": "high",
  "con-retention": "high",
  "con-one-sided-termination": "high",
  "con-procure-compliance": "high",
};

let caller = 0;
/** The model is stood in for by the rule reading of the same clauses, so the test needs no AI and gives the same answer each run. */
const askWorker = async (prompt: string) => {
  const body = prompt.slice(leadInLength(prompt));
  const lead = prompt.length - body.length;
  const clauses = splitClauses(body);
  const ruled = readByRule(clauses);
  // What a model gives at the least: one entry for a clause the rules cannot read (no "shall"), the clause's own first sentence.
  const reading = [
    ...ruled.map((o) => ({ clause: o.clause, party: o.party, action: o.action })),
    ...clauses.filter((c) => !ruled.some((o) => o.clause === c.id)).map((c) => ({ clause: c.id, party: null, action: c.text.split(/(?<=[.;])\s+/)[0] })),
  ];
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `203.0.113.${++caller}` }, body: JSON.stringify({ contract: prompt }) }),
    { AI: { run: async () => ({ response: JSON.stringify({ obligations: reading }) }) }, NOW: () => new Date("2026-12-21T12:00:00Z") } as any,
  );
  return { res, body: (await res.json()) as any, lead };
};
const figures = (text: string) => [...new Set(text.match(/\d[\d,.]*\d|\d/g) ?? [])].filter((f) => f.length > 1);

for (const [i, row] of rows.entries()) {
  test(`pool row ${i} ${row.provenance.case}: figures, risk judgement and plain shape`, async () => {
    const { res, body, lead } = await askWorker(row.prompt);
    assert.equal(res.status, 200, JSON.stringify(body).slice(0, 200));
    assert.equal(await verifyEnvelope(body), true);
    const r = body.result;
    assert.ok(["Compliant", "Partially compliant", "Non-compliant", "Unclear"].includes(r.verdict));
    for (const f of ["obligations", "clauses", "summary"]) assert.ok(r[f]?.length > 0, `${f} is empty`);

    // 1. Every amount and time the known-good answer takes from the contract is in our summary.
    const stated = figures(row.chosen).filter((f) => row.prompt.includes(f));
    for (const f of stated) assert.ok(r.summary.includes(f), `summary lacks ${f}: ${r.summary}`);

    // 2. A risk judgement of the right strength.
    assert.match(r.summary, /Risk: (?:low|high|unlimited)/);
    const want = EXPECTED_RISK[row.provenance.case];
    if (want) assert.equal(r.risk.level, want, r.summary);
    if (want === "unlimited") assert.match(r.summary, /unlimited/);

    // 3. Plain shape: no codes, no clause numbers or positions, no checklist boilerplate, one or two sentences' worth.
    assert.doesNotMatch(r.summary, /Not found|characters \d|clause \d/);
    assert.ok(r.summary.length <= 1000, `summary has ${r.summary.length} characters`);
    for (const line of r.obligations) {
      assert.doesNotMatch(line, /;\s*(?:OVERDUE|OPEN|MET|NOT YET DUE)\b|clause \S+$|characters \d/, line);
      assert.match(line, /^[A-Za-z]/);
    }

    // 4. Clauses are verbatim quotations of the contract, never the question put in front of it.
    for (const c of r.clauses) {
      assert.ok(row.prompt.includes(c), `not a quotation: ${c}`);
      assert.ok(row.prompt.indexOf(c) >= lead, "the question is not a clause");
    }
    assert.equal(r.clause_locations.length, r.clauses.length);
    assert.ok(r.clause_locations.every((l: any) => /^clause \S+ \(characters \d+-\d+\)$/.test(l.location)));
  });
}

test("a comma inside an amount does not end the timing: USD 5,000 stays whole", async () => {
  const { body } = await askWorker(rows[0].prompt);
  const text = JSON.stringify(body.result);
  assert.doesNotMatch(text, /USD 5(?![,\d])/);
  assert.match(body.result.obligations[0], /USD 7,000 within 10 days of signature and USD 5,000 within 10 days of delivery of the final report/);
  assert.match(body.result.summary, /USD 12,000/);
});

test("the question in front of a clause is not clause 1", () => {
  assert.equal(leadInLength("Which obligations does this clause create, for whom, and by when? Flag the risks.\n\n4.1 The Client shall pay USD 1."), "Which obligations does this clause create, for whom, and by when? Flag the risks.\n\n".length);
  assert.equal(leadInLength("Obligation audit please. Wording:\nThis Agreement runs for 12 months."), "Obligation audit please. Wording:\n".length);
  assert.equal(leadInLength("Audit the clause below: The Contractor shall deliver the report by 1 May 2027."), "Audit the clause below: ".length);
  // A contract is never cut: no question, a numbered clause, a title line, or a "Contract:" label.
  for (const keep of ["1. The Vendor shall deliver.\n2. The Client shall pay.", "SERVICES AGREEMENT\nThe Vendor shall deliver the report.", "Contract: (1) Vendor delivers the design document by 1 May 2027.", "The Client shall pay USD 1,000. Who pays late interest?"]) assert.equal(leadInLength(keep), 0, keep);
});

test('"Nothing in this Agreement limits that indemnity" is unlimited liability', async () => {
  const { body } = await askWorker(rows[1].prompt);
  assert.equal(body.result.risk.level, "unlimited");
  assert.match(body.result.summary, /Risk: unlimited; unlimited liability/);
  assert.ok(body.result.risks.length > 0);
});

test("a verb read as the clause had it takes its plain form after must", () => {
  assert.equal(plainVerb("delivers the software"), "deliver the software");
  assert.equal(plainVerb("supplies 500 banners"), "supply 500 banners");
  assert.equal(plainVerb("finishes the work"), "finish the work");
  assert.equal(plainVerb("pay the fee"), "pay the fee");
  assert.equal(plainVerb("process the order"), "process the order");
  assert.equal(plainVerb("not subcontract any part"), "not subcontract any part");
});

test("a model that gives a whole sentence as the action does not get a stray \"must\" in front of it", async () => {
  const text = "The Studio delivers the logo by 15 January 2027. The fee of GBP 2,000 is due on delivery.";
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.250" }, body: JSON.stringify({ contract: text }) }),
    { AI: { run: async () => ({ response: JSON.stringify({ o: [{ c: 1, p: "The Studio", a: "delivers the logo by 15 January 2027" }, { c: 1, p: "The Studio", a: "The fee of GBP 2,000 is due on delivery" }] }) }) }, NOW: () => new Date("2026-12-21T12:00:00Z") } as any,
  );
  const body = (await res.json()) as any;
  assert.ok(body.result.obligations.every((o: string) => !/must (?:The|A|An) /.test(o)), JSON.stringify(body.result.obligations));
  assert.ok(body.result.obligations.some((o: string) => /^The Studio must deliver the logo/.test(o)));
});

test("one sentence that reports one duty done and another not done is read as two reports", async () => {
  const text = "1. Acme shall deliver the audit report by 1 June 2026. 2. Acme shall deliver the remediation plan by 1 August 2026. As of 1 September 2026, the audit report was delivered on 20 May 2026 but the remediation plan has not been delivered.";
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.251" }, body: JSON.stringify({ contract: text }) }),
    { AI: { run: async () => { throw new Error("must not be called"); } }, NOW: () => new Date("2026-12-21T12:00:00Z") } as any,
  );
  const body = (await res.json()) as any;
  assert.equal(body.result.verdict, "Partially compliant");
  assert.match(body.result.obligations[0], /audit report.*\(met\)$/);
  assert.match(body.result.obligations[1], /remediation plan.*\(overdue\)$/);
});

test("a hyphenated renewal period such as 12-month is carried into the summary", async () => {
  const text = "Audit this clause. This Agreement starts on 1 January 2027 and continues for 24 months. It then renews automatically for successive 12-month periods unless either party gives written notice at least 90 days before the end of the current period.";
  const res = await miner.fetch(
    new Request("https://m.test/audit", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.252" }, body: JSON.stringify({ contract: text }) }),
    { AI: { run: async () => ({ response: "{}" }) }, NOW: () => new Date("2026-12-22T12:00:00Z") } as any,
  );
  const body = (await res.json()) as any;
  assert.match(body.result.summary, /12-month/);
  assert.match(body.result.summary, /automatic renewal/);
});
