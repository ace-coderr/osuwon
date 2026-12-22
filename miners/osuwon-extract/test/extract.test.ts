import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { brief, documentIn, fillFromEntities, parseFields, resolveFields, ruleEntities, ruleValue, taxRate } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

// MCP_EVIDENCE.md W46: the #1 incumbent returned every field empty for this receipt.
// Each request comes from its own address, so the per-address limit stays out of the way.
let caller = 0;
const RECEIPT = "BLUE BOTTLE COFFEE 12/03/2026 Latte 5.50 Croissant 4.25 Tax 0.85 Total 10.60";
const ASK = "Extract the merchant name, date and total amount.";

const env = (reply: unknown) => ({ AI: { run: async () => ({ response: JSON.stringify(reply) }) } });
const good = { fields: { "merchant name": "BLUE BOTTLE COFFEE", date: "12/03/2026", "total amount": "10.60" }, entities: [{ type: "organization", value: "BLUE BOTTLE COFFEE" }], title: null };
const post = (content: string, fields: string, e: any = env(good)) =>
  miner.fetch(new Request("https://m.test/extract", { method: "POST", body: JSON.stringify({ content, fields }), headers: { "content-type": "application/json", "cf-connecting-ip": String(++caller) } }), e);

test("field lists are split", () => {
  assert.deepEqual(parseFields("the merchant name, date and total amount."), ["merchant name", "date", "total amount"]);
});

test("golden: the receipt trap returns merchant, date and total", async () => {
  const res = await post(RECEIPT, "merchant name, date, total amount");
  const body = (await res.json()) as any;
  assert.equal(await verifyEnvelope(body), true);
  assert.equal(body.result.brief, "merchant name: BLUE BOTTLE COFFEE, date: 12/03/2026, total amount: 10.60");
  assert.ok(body.result.brief.length <= 80);
  assert.ok(body.result.entities.includes("organization: BLUE BOTTLE COFFEE"));
  assert.equal(body.result.url, null);
});

test("golden: a whole request sent as content still works", async () => {
  const whole = `Receipt text: '${RECEIPT}'. ${ASK}`;
  assert.equal(documentIn(whole), RECEIPT);
  const body = (await (await post(whole, "merchant name, date, total amount")).json()) as any;
  assert.equal(body.result.fields["total amount"], "10.60");
});

test("rules fill what the model misses, and invented values are refused", async () => {
  const lying = { fields: { "merchant name": "Starbucks", date: null, "total amount": "99.99" }, entities: [{ type: "person", value: "Nobody" }] };
  const body = (await (await post(RECEIPT, "merchant name, date, total amount", env(lying))).json()) as any;
  assert.equal(body.result.fields["merchant name"], null);
  assert.equal(body.result.fields["total amount"], "10.60");
  assert.equal(body.result.fields.date, "12/03/2026");
  assert.ok(!body.result.entities.some((e: string) => /Nobody|Starbucks/.test(e)));
  assert.ok(body.limits.some((l: string) => l === "Not found: merchant name."));
});

test("labelled amounts: total is not the subtotal, and due date is not the invoice date", () => {
  const inv = "Invoice #: INV-2041\nDate: 3 May 2026\nSubtotal $1,000.00\nTax $75.00\nTotal $1,075.00\nDue: 2 June 2026\nbilling@acme.example";
  assert.equal(ruleValue("total", inv), "$1,075.00");
  assert.equal(ruleValue("subtotal", inv), "$1,000.00");
  assert.equal(ruleValue("tax", inv), "$75.00");
  assert.equal(ruleValue("due date", inv), "2 June 2026");
  assert.equal(ruleValue("invoice date", inv), "3 May 2026");
  assert.equal(ruleValue("invoice number", inv), "INV-2041");
  assert.equal(ruleValue("email", inv), "billing@acme.example");
  assert.equal(ruleValue("colour", inv), null);
  assert.ok(ruleEntities(inv).includes("amount: $75.00"));
  assert.ok(!ruleEntities(inv).some((e) => e.startsWith("phone")));
});

test("\"no\" inside a word is not an invoice number label", () => {
  const inv = "INVOICE\nNorthwind Traders Ltd\nInvoice No: NW-4471";
  assert.equal(ruleValue("invoice number", inv), "NW-4471");
  assert.equal(ruleValue("invoice number", "INVOICE\nNorthwind Traders"), null);
});

test("a list in one string, or an empty entity field, is filled only from the document", () => {
  const doc = "Dangote Refinery met the Nigerian National Petroleum Company.";
  assert.deepEqual(resolveFields(["organisations"], { organisations: "Dangote Refinery and Nigerian National Petroleum Company" }, doc),
    { organisations: "Dangote Refinery; Nigerian National Petroleum Company" });
  assert.deepEqual(fillFromEntities({ organisations: null }, ["organization: Dangote Refinery", "person: X"]), { organisations: "Dangote Refinery" });
});

test("general documents: a plain list field is grounded value by value", () => {
  const doc = "The meeting between Ada Obi and Tunde Bello in Lagos agreed a launch.";
  assert.deepEqual(resolveFields(["people"], { people: ["Ada Obi", "Tunde Bello"] }, doc), { people: "Ada Obi; Tunde Bello" });
  assert.deepEqual(resolveFields(["people"], { people: ["Ada Obi", "Grace Hopper"] }, doc), { people: null });
});

test("brief never exceeds 80 characters and never cuts a value in the middle", () => {
  const line = brief({ "supplier name": "A".repeat(40), "buyer name": "B".repeat(40), total: "5" })!;
  assert.ok(line.length <= 80);
  assert.equal(line, `supplier: ${"A".repeat(40)}, total: 5`);
  assert.equal(brief({ a: null }), null);
});

test("an HTML page from an allowed host gives title, text and url", async () => {
  const fetcher = async () => new Response("<html><head><title>Release notes</title></head><body><p>Version 2.1 shipped on 4 May 2026.</p></body></html>", { headers: { "content-type": "text/html" } });
  const e = { ...env({ fields: { version: "2.1" }, entities: [] }), FETCHER: fetcher };
  const body = (await (await post("https://www.gov.uk/x", "version", e)).json()) as any;
  assert.equal(body.result.title, "Release notes");
  assert.equal(body.result.url, "https://www.gov.uk/x");
  assert.equal(body.result.brief, "version: 2.1");
});

test("failures are labelled", async () => {
  const code = async (r: Response) => [r.status, ((await r.json()) as any).error.code];
  assert.deepEqual(await code(await post("", "a")), [400, "invalid_input"]);
  assert.deepEqual(await code(await post("text here", "")), [400, "invalid_input"]);
  assert.deepEqual(await code(await post("x".repeat(13_000), "a")), [413, "input_too_large"]);
  assert.deepEqual(await code(await post("http://en.wikipedia.org/x", "a")), [422, "link_not_allowed"]);
  // A model that cannot answer no longer fails the request: what rules can read is answered, the rest is null and said so.
  const junk = await post(RECEIPT, "merchant name, date", env("junk"));
  assert.equal(junk.status, 200);
  const body = (await junk.json()) as any;
  assert.equal(body.result.fields["merchant name"], null);
  assert.equal(body.result.fields.date, "12/03/2026");
  assert.ok(body.limits.some((l: string) => /language model was unavailable/.test(l)));
  const down = { ...env(good), FETCHER: async () => { throw new TypeError("x"); } };
  assert.deepEqual(await code(await post("https://en.wikipedia.org/wiki/X", "a", down)), [502, "upstream_error"]);
});

test("a reply cut off in its entity list still yields the fields", async () => {
  const cut = '{"fields":{"merchant name":"BLUE BOTTLE COFFEE","date":"12/03/2026"},"entities":[{"type":"organization","value":"BLUE';
  const res = await post(RECEIPT, "merchant name, date", { AI: { run: async () => ({ response: cut }) } });
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as any).result.fields["merchant name"], "BLUE BOTTLE COFFEE");
  const none = await post(RECEIPT, "merchant name", { AI: { run: async () => ({ response: '{"fields":{"merchant name":"BLU' }) } });
  assert.equal(none.status, 200);
  assert.equal(((await none.json()) as any).result.fields["merchant name"], null);
});

test("fields that rules and labelled lines find cost no model call, and the model is asked only for the rest", async () => {
  const sent: any[] = [];
  const spy = { AI: { run: async (_m: string, body: any) => { sent.push(body); return { response: JSON.stringify({ fields: { buyer: "Tema Catering Ltd" } }) }; } } };
  const doc = "Vendor: HARBOURSIDE SIGNS LTD\nInvoice No: INV-55730\nBill to Tema Catering Ltd\nTotal due: 912.00 GBP";
  const none = { AI: { run: async () => { throw new Error("must not be called"); } } };
  const done = await post(doc, "vendor, invoice number, total due", none);
  assert.equal(done.status, 200);
  assert.deepEqual(((await done.json()) as any).result.fields, { vendor: "HARBOURSIDE SIGNS LTD", "invoice number": "INV-55730", "total due": "912.00" });
  const some = (await (await post(doc, "vendor, buyer, total due", spy)).json()) as any;
  assert.equal(sent.length, 1);
  assert.match(sent[0].messages[1].content, /requested_fields">\n\["buyer"\]/);
  assert.ok(sent[0].max_tokens <= 100, `reply cap ${sent[0].max_tokens}`);
  assert.equal(some.result.fields.buyer, "Tema Catering Ltd");
  assert.equal(some.result.fields.vendor, "HARBOURSIDE SIGNS LTD");
});

test("a Wikipedia link is read as plain text from Wikipedia's API, even when cut off", async () => {
  const asked: string[] = [];
  const reply = JSON.stringify({ query: { pages: [{ pageid: 1, title: "Lagos", extract: "Lagos is a city in \"Nigeria\".\nIt is large.\u0007 More text follows here." }] } });
  for (const cut of [reply.length, reply.indexOf("u0007") + 3, reply.indexOf("Nigeria") - 1]) {
    const e = { ...env({ fields: { title: null }, entities: [] }), FETCHER: async (u: string) => (asked.push(u), new Response(reply.slice(0, cut), { headers: { "content-type": "application/json" } })) };
    const res = await post("https://en.wikipedia.org/wiki/Lagos", "title", e);
    const body = (await res.json()) as any;
    assert.deepEqual([res.status, body.result.fields.title, body.result.url], [200, "Lagos", "https://en.wikipedia.org/wiki/Lagos"]);
  }
  assert.match(asked[0], /api\.php\?action=query&prop=extracts.*titles=Lagos$/);
  const missing = { ...env(good), FETCHER: async () => new Response(JSON.stringify({ query: { pages: [{ title: "Nope", missing: true }] } }), { headers: { "content-type": "application/json" } }) };
  assert.equal((await post("https://en.wikipedia.org/wiki/Nope", "title", missing)).status, 422);
});

test("a tax written with its rate and amount returns the amount, and the rate is reported apart", async () => {
  const doc = "INVOICE INV-3302 Issued 1 December 2026 to Kestrel Labs. Consulting: 12 hours at 15,000 = 180,000. VAT 7.5% = 13,500. Total due 193,500.";
  assert.equal(ruleValue("vat", doc), "13,500");
  assert.equal(ruleValue("tax", "Tax (7.5%): N13,500"), "N13,500");
  assert.equal(ruleValue("vat", "VAT @ 7.5% 13,500.00"), "13,500.00");
  assert.equal(ruleValue("tax", "Subtotal 10.00 Tax 0.85 Total 10.85"), "0.85");
  assert.equal(taxRate("vat", doc), "7.5%");
  assert.equal(taxRate("tax", "Tax 0.85"), null);
  const reply = { fields: { "invoice number": "INV-3302", vat: "7.5" }, entities: [] };
  const body = (await (await post(doc, "invoice number, vat", env(reply))).json()) as any;
  assert.equal(body.result.fields.vat, "13,500");
  assert.deepEqual(body.result.rates, { vat: "7.5%" });
});

test("a list field that the small model gave one item for is read again by the larger model", async () => {
  const calls: string[] = [];
  const text = "Dangote Refinery said on 2 December 2026 that chief executive David Bird met officials of the Nigerian National Petroleum Company in Lagos.";
  const ai = { run: async (model: string) => {
    calls.push(model);
    return { response: JSON.stringify({ fields: { organisations: model.includes("granite") ? "Nigerian National Petroleum Company" : "Dangote Refinery, Nigerian National Petroleum Company" } }) };
  } };
  const res = await miner.fetch(new Request("https://m.test/extract", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.77" }, body: JSON.stringify({ content: text, fields: "organisations" }) }), { AI: ai } as any);
  const body = (await res.json()) as any;
  assert.equal(res.status, 200);
  assert.match(body.result.fields.organisations, /Dangote Refinery/);
  assert.ok(calls.some((m) => m.includes("granite")) && calls.some((m) => m.includes("mistral")), calls.join());
});

test("a phone number written with a plus keeps its country code, whatever the grouping", () => {
  assert.equal(ruleValue("phone", "Please call me on +233 24 555 0183 if you cannot attend."), "+233 24 555 0183");
  assert.equal(ruleValue("phone", "Call +234 803 555 0147 today."), "+234 803 555 0147");
  assert.equal(ruleValue("phone", "Tel: +44 20 7946 0958."), "+44 20 7946 0958");
  assert.equal(ruleValue("phone", "Tel: 415 555 0132."), "415 555 0132");
  assert.equal(ruleValue("phone", "Invoice dated 2026-12-12 for 12 000 items"), null);
});
