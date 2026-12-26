import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { askedYear, findCountry, pick } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const code = (s: string) => findCountry(s)?.iso3 ?? null;

test("countries are found by name, everyday name, code and inside a question", () => {
  assert.deepEqual(["Nigeria", "UK", "america", "Türkiye", "Ivory Coast", "DR Congo", "de", "NGA", "the Gambia", "Papua New Guinea"].map(code), ["NGA", "GBR", "USA", "TUR", "CIV", "COD", "DEU", "NGA", "GMB", "PNG"]);
  assert.equal(code("What was the unemployment rate in Spain in 2013?"), "ESP");
  assert.equal(code("tell us the jobless rate for the US"), "USA");
  assert.equal(code("tell us the jobless rate for Kenya"), "KEN");
  assert.equal(code("Atlantis"), null);
});

test("the year comes from the parameter or the words, and a gap goes back to the last figure", () => {
  assert.deepEqual([askedYear("2019", "x"), askedYear(undefined, "Spain in 2013"), askedYear(undefined, "Spain")], [2019, 2013, null]);
  assert.throws(() => askedYear("1900", "x"), /1960 to 2100/);
  const rows = [{ year: 1991, value: 1 }, { year: 2025, value: 3 }];
  assert.deepEqual([pick(rows, null)?.year, pick(rows, 2027)?.year, pick(rows, 2000)?.year, pick(rows, 1970)], [2025, 2025, 1991, null]);
});

let caller = 0;
const ask = async (query: string, rows: [string, number | null][]) => {
  const res = await worker.fetch(new Request(`https://m.test/unemployment?${query}`, { headers: { "cf-connecting-ip": `10.0.4.${++caller}` } }), {
    FETCHER: async () => new Response(JSON.stringify([{ lastupdated: "2026-12-16" }, rows.map(([date, value]) => ({ date, value }))])),
  });
  return { status: res.status, body: (await res.json()) as any };
};

test("the rate, the year used and a note when that is not the year asked", async () => {
  const { body } = await ask("indicator=unemployment%20rate&country=Japan&year=2027", [["2025", 2.5], ["2024", 2.6]]);
  assert.deepEqual([body.rate_pct, body.year_used, body.year_asked, body.iso3], [2.5, 2025, 2027, "JPN"]);
  assert.match(body.answer, /no figure for 2027, so 2025 is used/);
  assert.equal(await verifyEnvelope(body), true);
});

test("when the Bank does not answer, the dated copy does, and says so", async () => {
  const res = await worker.fetch(new Request("https://m.test/unemployment?country=Netherlands&year=2000", { headers: { "cf-connecting-ip": "10.0.4.99" } }), { FETCHER: async () => new Response("down", { status: 503 }) });
  const body = (await res.json()) as any;
  assert.deepEqual([res.status, body.year_used, typeof body.rate_pct], [200, 2000, "number"]);
  assert.match(body.answer, /from our copy of \d{4}-\d{2}-\d{2}/);
});

test("no country and no data give a null rate; another indicator is refused", async () => {
  assert.equal((await ask("country=Atlantis", [])).body.rate_pct, null);
  const none = await ask("country=Kiribati", [["2025", null]]);
  assert.deepEqual([none.status, none.body.rate_pct], [200, null]);
  assert.equal((await ask("indicator=inflation&country=Kenya", [])).status, 400);
});
