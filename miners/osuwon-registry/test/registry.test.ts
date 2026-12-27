import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { isLei, jurisdictionCode, otherSpelling } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const record = (lei: string, name: string, o: { jurisdiction?: string; status?: string; leiStatus?: string; number?: string; other?: string[] } = {}) => ({
  id: lei,
  attributes: {
    entity: { legalName: { name }, otherNames: (o.other ?? []).map((n) => ({ name: n })), jurisdiction: o.jurisdiction ?? "GB", status: o.status ?? "ACTIVE", registeredAs: o.number ?? null, legalAddress: { addressLines: ["1 High Street"], city: "London", country: "GB" } },
    registration: { status: o.leiStatus ?? "ISSUED", lastUpdateDate: "2026-11-01T00:00:00Z" },
  },
});

let caller = 0;
const ask = async (query: string, reply: (url: string) => Response) => {
  const env = { FETCHER: async (url: string) => reply(url) };
  const res = await worker.fetch(new Request(`https://m.test/registry${query}`, { headers: { "cf-connecting-ip": `10.0.0.${++caller}` } }), env);
  return { status: res.status, body: (await res.json()) as any };
};
const holding = (...records: unknown[]) => () => new Response(JSON.stringify({ data: records, meta: { pagination: { total: records.length } } }));

test("a name in full is matched and the receipt holds", async () => {
  const { body } = await ask("?company=acme%20plc&jurisdiction=United%20Kingdom", holding(record("A".repeat(20), "ACME PLC", { number: "01234567" })));
  assert.deepEqual([body.result.found, body.result.match, body.result.active, body.result.registry_number], [true, "exact_name", true, "01234567"]);
  assert.equal(await verifyEnvelope(body), true);
});

test("two live companies of one name are not chosen between, however fresh one LEI is", async () => {
  const { body } = await ask("?company=Acme%20Ltd", holding(record("A".repeat(20), "Acme Ltd"), record("B".repeat(20), "Acme Ltd", { leiStatus: "LAPSED" })));
  assert.deepEqual([body.result.found, body.result.ambiguous, body.result.registration_id, body.result.candidates.length], [false, true, null, 2]);
});

test("a dissolved namesake gives way to the live company, and is still listed", async () => {
  const { body } = await ask("?company=Acme%20Ltd", holding(record("A".repeat(20), "Acme Ltd", { status: "INACTIVE" }), record("B".repeat(20), "Acme Ltd")));
  assert.equal(body.result.registration_id, "B".repeat(20));
  assert.equal(body.result.candidates.length, 1);
  assert.match(body.result.reason, /1 other record of this name/);
});

test("a similar name is listed, never taken for the company", async () => {
  const { body } = await ask("?company=Acme", holding(record("A".repeat(20), "Acme Holdings Ltd")));
  assert.deepEqual([body.result.found, body.result.match, body.result.legal_name], [false, "similar_only", null]);
});

test("nothing found says that GLEIF is not every company", async () => {
  const { body } = await ask("?company=Nobody%20Ltd", holding());
  assert.deepEqual([body.result.found, body.result.active], [false, null]);
  assert.match(body.result.reason, /does not mean a company does not exist/);
});

test("GLEIF down is an error, never an empty result", async () => {
  const { status, body } = await ask("?company=Acme", () => new Response("no", { status: 503 }));
  assert.ok(status >= 500);
  assert.equal(body.result, undefined);
});

test("names of places become current codes, and check digits are checked", () => {
  assert.deepEqual(["Germany", "Myanmar (Burma)", "Yemen", "Vietnam", "uk", "Delaware", "US-CA"].map(jurisdictionCode), ["DE", "MM", "YE", "VN", "GB", "US-DE", "US-CA"]);
  assert.equal(jurisdictionCode("Atlantis"), null);
  assert.deepEqual(["GB-ENG", "gb-sct", "GB-WLS", "GB-NIR"].map(jurisdictionCode), ["GB", "GB", "GB", "GB"]);
  assert.equal(isLei("HWUPKR0MPOU8FGXBT394"), true);
  assert.equal(isLei("HWUPKR0MPOU8FGXBT395"), false);
});

test("a legal form written another way is the same name, and is searched for", async () => {
  const nestle = record("C".repeat(20), "NESTLÉ S.A.", { jurisdiction: "CH" });
  const { body } = await ask("?company=Nestle%20SA&jurisdiction=CH", (url) => holding(...(url.includes("S.A.") ? [nestle] : []))());
  assert.deepEqual([body.result.found, body.result.registration_id], [true, "C".repeat(20)]);
  assert.deepEqual(["BHP Group Ltd", "Deutsche Bank AG", "Apple Incorporated", "Tesco PLC"].map(otherSpelling), ["BHP Group Limited", "Deutsche Bank Aktiengesellschaft", "Apple Inc", null]);
});

test("a branch filed under the company's name is not a second company", async () => {
  const branch = record("D".repeat(20), "Acme Bank AG", { jurisdiction: "DE" });
  (branch.attributes.entity as any).category = "BRANCH";
  const { body } = await ask("?company=Acme%20Bank%20AG", holding(branch, record("E".repeat(20), "ACME BANK AG", { jurisdiction: "DE" })));
  assert.deepEqual([body.result.ambiguous, body.result.registration_id], [false, "E".repeat(20)]);
});

test("a name without its legal form lists the records that add one first, and picks none", async () => {
  const noise = [record("A".repeat(18) + "01", "APPLE 12"), record("B".repeat(18) + "02", "APPLE INN")];
  const formed = [record("C".repeat(18) + "03", "Apple Inc.", { jurisdiction: "US-CA" }), record("D".repeat(18) + "04", "Apple Ltd", { jurisdiction: "KY" }), record("E".repeat(18) + "05", "Apple Ford, Inc.")];
  const searched = (several: boolean) => (url: string) => holding(...(url.includes("Apple%20Inc%2C") ? (several ? formed : formed.slice(0, 1)) : noise))();
  const two = await ask("?company=Apple", searched(true));
  assert.deepEqual([two.body.result.found, two.body.result.match, two.body.result.ambiguous], [false, "similar_only", true]);
  assert.deepEqual(two.body.result.candidates.slice(0, 2).map((c: any) => c.legal_name), ["Apple Inc.", "Apple Ltd"]);
  assert.match(two.body.result.reason, /none is picked/);
  const one = await ask("?company=Apple", searched(false));
  assert.deepEqual([one.body.result.found, one.body.result.ambiguous, one.body.result.candidates[0].legal_name], [false, false, "Apple Inc."]);
});

test("a record literally named by a bare name is not chosen over one that adds a legal form", async () => {
  const bare = record("F".repeat(18) + "06", "Siemens", { jurisdiction: "ZA" });
  const ag = record("G".repeat(18) + "07", "Siemens Aktiengesellschaft", { jurisdiction: "DE" });
  const { body } = await ask("?company=Siemens", (url) => holding(...(url.includes("Siemens%20Inc%2C") ? [ag] : [bare]))());
  assert.deepEqual([body.result.found, body.result.ambiguous, body.result.candidates.map((c: any) => c.legal_name)], [false, true, ["Siemens Aktiengesellschaft", "Siemens"]]);
  assert.match(body.result.reason, /GLEIF also has 1 record named exactly "Siemens"/);
});

test("a bare name is answered with the likely companies by name, not with not found alone", async () => {
  const plc = record("H".repeat(18) + "08", "SHELL PLC", { jurisdiction: "GB" });
  const { body } = await ask("?company=Shell", (url) => holding(...(url.includes("Shell%20Inc%2C") ? [plc] : []))());
  assert.match(body.result.reason, /^Likely company for "Shell": SHELL PLC, GB, LEI H{18}08\. /);
  assert.match(body.result.reason, /not taken as confirmed/);
  assert.equal(body.result.found, false);
  // Similar names with no legal form added are offered by name too, with an English name beside another script.
  const toyota = record("I".repeat(18) + "09", "Toyota Trust", { jurisdiction: "US-DE" });
  const similar = await ask("?company=Toyota", (url) => holding(...(url.includes("Toyota%20Inc%2C") ? [] : [toyota]))());
  assert.match(similar.body.result.reason, /^Likely company for "Toyota": Toyota Trust, US-DE/);
  assert.match(similar.body.result.reason, /none is assumed to be the company meant/);
});
