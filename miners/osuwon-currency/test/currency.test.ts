import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { amountIn, currencyIn } from "../src/currencies.ts";

const ECB_CSV = "KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE\nk,D,JPY,EUR,SP00,A,2026-12-24,173\nk,D,USD,EUR,SP00,A,2026-12-24,1.25\nk,D,USD,EUR,SP00,A,2026-12-23,1.2";
const A = [{ effectiveDate: "2026-12-23", rates: [{ code: "USD", mid: 4 }, { code: "EUR", mid: 5.02 }, { code: "JPY", mid: 0.029 }] }];
const B = [{ effectiveDate: "2026-12-23", rates: [{ code: "NGN", mid: 0.002 }] }];

let caller = 0;
async function ask(params: Record<string, string>, ecb = ECB_CSV) {
  const fetcher = async (url: string) => new Response(url.includes("ecb.europa") ? ecb : JSON.stringify(url.includes("/tables/B/") ? B : A), { status: url.includes("ecb.europa") && !ecb ? 503 : 200 });
  const res = await worker.fetch(new Request(`https://m.test/currency?${new URLSearchParams(params)}`, { headers: { "cf-connecting-ip": `10.5.0.${++caller}` } }), { FETCHER: fetcher } as never);
  return { status: res.status, body: (await res.json()) as any };
}

test("the ECB's cross is used, with the Polish central bank's beside it", async () => {
  const { body } = await ask({ from_currency: "USD", to_currency: "EUR", amount: "100" });
  assert.deepEqual([body.converted_amount, body.rate_date, body.from_currency, body.to_currency], [80, "2026-12-24", "USD", "EUR"]);
  assert.equal(body.check_converted_amount, 79.6813);
  assert.match(body.answer, /100 USD = 80 EUR/);
});

test("a currency the ECB does not quote comes from the Polish table B, and the ECB failing falls back", async () => {
  const naira = await ask({ from_currency: "dollar", to_currency: "Naira", amount: "1,000" });
  assert.deepEqual([naira.body.converted_amount, naira.body.to_currency, naira.body.rate_date], [2000000, "NGN", "2026-12-23"]);
  assert.match(naira.body.answer, /nbp\.pl/);
  assert.match(naira.body.answer, /read as the US one/);
  const down = await ask({ from_currency: "USD", to_currency: "EUR", amount: "100" }, "");
  assert.equal(down.body.rate_source, "Narodowy Bank Polski (nbp.pl), table A");
});

test("names, symbols and countries are read, and unknown ones get no figure", async () => {
  const known = (c: string) => ["USD", "EUR", "NGN", "JPY", "GBP", "MXN", "INR", "HTG"].includes(c);
  const is = (t: string) => { const m = currencyIn(t, known); return m && "code" in m ? m.code : null; };
  assert.deepEqual(["usd", "US dollars", "€", "Japan", "Nigerian naira", "pounds", "100 USD", "Mexican peso", "Haitian Gourde", "₹"].map(is), ["USD", "USD", "EUR", "JPY", "NGN", "GBP", "USD", "MXN", "HTG", "INR"]);
  assert.deepEqual(["peso", "XYZ", "bitcoin", "BTC"].map(is), [null, null, null, null]);
  const all = (c: string) => !["XYZ", "BTC", "CFA"].includes(c);
  const read = (t: string) => { const m = currencyIn(t, all); return m && "code" in m ? m.code : null; };
  assert.deepEqual(["Aussie dollars", "Bermudan dollars", "Zorgon dollars", "canadian", "Haitian gourdes", "CFA", "Zimbabwe", "US dollars", "dollars", "Belize dollar", "Niger", "Nigeria"].map(read), ["AUD", "BMD", null, "CAD", "HTG", "XOF", "ZWG", "USD", "USD", "BZD", "XOF", "NGN"]);
  assert.deepEqual(["Seychelles rupee", "Papua New Guinea kina", "Turkmen manat", "South Sudanese pound", "Sudanese pound", "Guinean franc", "Moldovan leu"].map(read), ["SCR", "PGK", "TMT", "SSP", "SDG", "GNF", "MDL"]);
  assert.deepEqual(["100", "1,000", "2.5k", "3 million", "€1 500", "1.000,50", "lots"].map(amountIn), [100, 1000, 2500, 3000000, 1500, 1000.5, null]);
  const refused: Record<string, string>[] = [{ from_currency: "BTC", to_currency: "USD" }, { from_currency: "USD", to_currency: "EUR", amount: "lots" }, { from_currency: "USD", to_currency: "EUR", date: "2030-01-01" }];
  for (const params of refused) {
    const r = await ask(params);
    assert.deepEqual([r.status, r.body.converted_amount], [200, null], JSON.stringify(params));
  }
});
