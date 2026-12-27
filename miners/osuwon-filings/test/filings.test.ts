import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { companyFromText, enoughFor, findCompany, olderFiles, readPeriod, readRecord } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

// The record is laid out as SEC documents it; the companies and filings are made up.
const list = JSON.stringify({ 0: { cik_str: 11, ticker: "ZRV", title: "Zorvan Holdings Inc." }, 1: { cik_str: 12, ticker: "BHT", title: "BLUE HARBOR TRADING CO /DE/" }, 2: { cik_str: 13, ticker: "ZRVP", title: "Zorvan Partners L.P." } });
const columns = (rows: [string, string, string][]) => ({
  accessionNumber: rows.map((_, i) => `0000000011-26-${String(i).padStart(6, "0")}`), filingDate: rows.map((r) => r[0]), reportDate: rows.map((r) => r[2]), form: rows.map((r) => r[1]), primaryDocument: rows.map((_, i) => `d${i}.htm`),
});
const record = JSON.stringify({ cik: "11", name: "Zorvan Holdings Inc.", filings: { recent: columns([["2026-12-20", "8-K", "2026-12-19"], ["2026-11-01", "4", ""], ["2026-10-31", "10-Q", "2026-09-30"], ["2025-02-01", "10-K", "2024-12-31"]]), files: [{ name: "CIK0000000011-submissions-001.json", filingCount: 5, filingFrom: "2010-01-01", filingTo: "2024-12-31" }] } });

test("periods are read as dates, inclusive", () => {
  const now = new Date("2026-12-26T12:00:00Z");
  const of = (s: string) => { const p = readPeriod(s, now); return `${p.from}..${p.to}${p.assumed ? "?" : ""}`; };
  assert.equal(of("last 12 months"), "2025-12-26..2026-12-26");
  assert.equal(of("past 30 days"), "2026-11-26..2026-12-26");
  assert.equal(of("last quarter"), "2026-07-01..2026-09-30");
  assert.equal(of("Q1 2025"), "2025-01-01..2025-03-31");
  assert.equal(of("2025"), "2025-01-01..2025-12-31");
  assert.equal(of("since January 2026"), "2026-01-01..2026-12-26");
  assert.equal(of("this year"), "2026-01-01..2026-12-26");
  assert.equal(of("last year"), "2025-01-01..2025-12-31");
  assert.equal(of("2026-01-05 to 2026-02-06"), "2026-01-05..2026-02-06");
  assert.equal(of("recently"), "2025-12-26..2026-12-26?");
});

test("the company is found by name, ticker or question, and a stranger is not", () => {
  assert.equal(companyFromText("Did Zorvan file anything in the last 90 days?"), "Zorvan");
  assert.equal(companyFromText("Zorvan SEC filings"), "Zorvan");
  assert.deepEqual(["Zorvan", "zorvan holdings", "ZRV", "Blue Harbor Trading", "Blue Harbor"].map((n) => findCompany(list, n)?.cik), [11, 11, 11, 12, 12]);
  assert.equal(findCompany(list, "Fenwick"), null);
});

test("a record's filings are counted by date and the older files listed", () => {
  const read = readRecord(record, "2026-10-31", "2026-12-31", 2);
  assert.deepEqual([read.count, read.filings.map((f) => f.form), read.forms.get("10-Q")], [3, ["8-K", "4"], 1]);
  assert.equal(olderFiles(record)[0]!.filingCount, 5);
});

let caller = 0;
const ask = async (query: string, contact?: string) => {
  const res = await worker.fetch(new Request(`https://m.test/filings?${query}`, { headers: { "cf-connecting-ip": `10.0.6.${++caller}` } }), {
    SEC_CONTACT: contact,
    FETCHER: async (url: string, init: any) => (assert.match(init.headers["user-agent"], / contact-for-tests$/), new Response(url.endsWith("company_tickers.json") ? list : record)),
  });
  return { status: res.status, body: (await res.json()) as any };
};

test("without a contact nothing is asked of SEC", async () => {
  const { status, body } = await ask("entity=Zorvan&period=2026");
  assert.deepEqual([status, body.error.code], [503, "unavailable"]);
});

test("a refusal by SEC is said as one, and never as no filing", async () => {
  const refusals = [new Response("Your Request Originates from an Undeclared Automated Tool", { status: 403 }), new Response("", { status: 429 }), new Response("<!DOCTYPE html><title>SEC.gov</title>", { status: 200 })];
  for (const refusal of refusals) {
    const res = await worker.fetch(new Request("https://m.test/filings?entity=Zorvan&period=2026", { headers: { "cf-connecting-ip": `10.0.7.${++caller}` } }), {
      SEC_CONTACT: "contact-for-tests",
      FETCHER: async () => refusal.clone(),
    });
    const body = (await res.json()) as any;
    assert.deepEqual([res.status, body.error.code, body.answer, body.filing_count], [503, "unavailable", undefined, undefined]);
    assert.match(body.error.message, /^SEC refused the request \(/);
  }
});

test("the count, the titles and links, newest first, and the hash", async () => {
  const { body } = await ask("entity=Zorvan&period=2026", "contact-for-tests");
  assert.deepEqual([body.filing_count, body.cik, body.filings.length, body.urls[0]], [3, 11, 3, "https://www.sec.gov/Archives/edgar/data/11/000000001126000000/d0.htm"]);
  assert.match(body.filings[0], /^8-K \(current report\) filed 2026-12-20/);
  assert.match(body.answer, /^Zorvan Holdings Inc\. has 3 US SEC filings/);
  assert.equal(await verifyEnvelope(body), true);
});

test("an unlisted name and a period before EDGAR give no number", async () => {
  assert.equal((await ask("entity=Fenwick&period=2026", "contact-for-tests")).body.filing_count, null);
  assert.equal((await ask("entity=Zorvan&period=1985", "contact-for-tests")).body.filing_count, null);
});

test("the name people use finds the registrant, and a longer name that is something else does not", () => {
  const names = JSON.stringify({ 0: { cik_str: 21, ticker: "UBR", title: "Quillon Technologies, Inc" }, 1: { cik_str: 22, ticker: "FQ", title: "FENN MOTOR CO" }, 2: { cik_str: 23, ticker: "QAH", title: "Vale Hospitality Trust" } });
  assert.deepEqual(["Quillon", "Fenn", "Vale"].map((n) => findCompany(names, n)?.cik ?? null), [21, 22, null]);
});

test("a record that starts after the period began says so, and one that starts after it ended gives no number", async () => {
  const part = (await ask("entity=Zorvan&period=2000-01-01+to+2026-12-26", "contact-for-tests")).body;
  assert.match(part.answer, /begins on 2010-01-01/);
  const none = (await ask("entity=Zorvan&period=2005", "contact-for-tests")).body;
  assert.deepEqual([none.filing_count, /begins on 2010-01-01/.test(none.answer)], [null, true]);
});

test("a large record is left after the forms only when its recent block reaches back before the period", () => {
  const n = 60_000;
  const dates = Array.from({ length: n }, (_, i) => (i < n - 1 ? "2026-12-01" : "2026-01-01"));
  const big = JSON.stringify({ filings: { recent: { accessionNumber: dates.map(() => "0000000011-26-000000"), filingDate: dates, form: dates.map(() => "4"), primaryDocument: dates.map(() => "d.htm") }, files: [] } });
  const cut = big.indexOf('"primaryDocument"');
  const stops = (from: string) => { const enough = enoughFor(from); for (let at = 0; at < cut + 100; at += 4096) if (enough(big.slice(at, at + 4096), () => big.slice(0, at + 4096))) return at; return null; };
  assert.notEqual(stops("2026-06-01"), null);
  assert.equal(stops("2025-06-01"), null);
  assert.equal(readRecord(big.slice(0, cut), "2026-06-01", "2026-12-31", 2).count, n - 1);
});
