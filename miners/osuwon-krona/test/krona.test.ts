import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { miner, refresh } from "../src/index.ts";
import { checkCurrency, parseEcb, parseRiksbank } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { memoryKv } from "../../../packages/feeds/test/helpers.ts";

const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);
const xml = (usd: number, sek: number, date: string) => `<Cube><Cube time='${date}'><Cube currency='USD' rate='${usd}'/><Cube currency='JPY' rate='173.05'/><Cube currency='SEK' rate='${sek}'/></Cube></Cube>`;

function banks(options: { riksbank?: number | "down"; ecb?: number | "down"; date?: string } = {}) {
  const seen: string[] = [];
  const fetcher = async (url: string) => {
    seen.push(url);
    const date = options.date ?? day(1);
    if (url.includes("riksbank")) return options.riksbank === "down" ? new Response("too many", { status: 429 }) : new Response(JSON.stringify({ date, value: options.riksbank ?? 10.50388 }));
    if (options.ecb === "down") throw new TypeError("down");
    return new Response(xml(1.0707, options.ecb ?? 11.246525, date));
  };
  return { fetcher, seen };
}

const ask = async (query: string, env: any) => {
  const res = await miner.fetch(new Request(`https://m.test/krona${query}`), env);
  return { status: res.status, body: (await res.json()) as any, cors: res.headers.get("access-control-allow-origin") };
};

test("the fixed question: the Riksbank's rate, checked against the ECB's", async () => {
  const b = banks();
  const { status, body, cors } = await ask("?currency=SEK", { FETCHER: b.fetcher, RATES: memoryKv() });
  assert.equal(status, 200);
  assert.equal(cors, "*");
  assert.equal(await verifyEnvelope(body), true);
  assert.equal(body.intent, "FX_NOW_SEK");
  assert.equal(body.result.rate, 10.50388);
  assert.equal(body.result.pair, "USD/SEK");
  assert.equal(body.result.primary, "riksbank");
  assert.equal(body.result.ecb.rate, 10.50390);
  assert.deepEqual([body.result.agree, body.result.verdict], [true, "agree"]);
  assert.equal(body.result.riksbank.date, day(1));
  assert.match(body.result.reason, /1 US dollar is 10\.50388 Swedish kronor/);
  assert.equal(b.seen.length, 2);
});

test("a stored copy answers without asking the banks again", async () => {
  const RATES = memoryKv(), b = banks();
  await ask("?currency=SEK", { FETCHER: b.fetcher, RATES });
  await ask("?currency=USD/SEK", { FETCHER: b.fetcher, RATES });
  assert.equal(b.seen.length, 2);
});

test("the schedule keeps the copy, and a bank that fails keeps its earlier value", async () => {
  const RATES = memoryKv();
  const waits: Promise<unknown>[] = [];
  await worker.scheduled({}, { FETCHER: banks().fetcher, RATES }, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  const kept = await refresh({ FETCHER: banks({ riksbank: "down", ecb: "down" }).fetcher, RATES });
  assert.equal(kept.riksbank?.rate, 10.50388);
  assert.equal(kept.ecb?.sek_per_eur, 11.246525);
});

test("banks more than 0.5% apart are reported as differing", async () => {
  const r = (await ask("?currency=SEK", { FETCHER: banks({ riksbank: 10.6 }).fetcher, RATES: memoryKv() })).body.result;
  assert.deepEqual([r.rate, r.agree, r.verdict], [10.6, false, "differ"]);
  assert.match(r.reason, /more than the 0\.5% allowed/);
});

test("with one bank missing the other answers and says it is unchecked", async () => {
  const noEcb = (await ask("?currency=SEK", { FETCHER: banks({ ecb: "down" }).fetcher, RATES: memoryKv() })).body.result;
  assert.deepEqual([noEcb.primary, noEcb.agree, noEcb.verdict, noEcb.ecb], ["riksbank", null, "unchecked", null]);
  const noRiksbank = (await ask("?currency=SEK", { FETCHER: banks({ riksbank: "down" }).fetcher, RATES: memoryKv() })).body.result;
  assert.deepEqual([noRiksbank.primary, noRiksbank.rate, noRiksbank.riksbank], ["ecb", 10.5039, null]);
});

test("no rate, or only an old one, is refused; failures are not retried at once", async () => {
  const b = banks({ riksbank: "down", ecb: "down" }), RATES = memoryKv();
  for (let i = 0; i < 3; i++) {
    const r = await ask("?currency=SEK", { FETCHER: b.fetcher, RATES });
    assert.deepEqual([r.status, r.body.error.code], [503, "unavailable"]);
  }
  assert.equal(b.seen.length, 2);
  const old = await ask("?currency=SEK", { FETCHER: banks({ date: day(30) }).fetcher, RATES: memoryKv() });
  assert.equal(old.status, 503);
});

test("only the krona is served, and junk from a feed is not a rate", async () => {
  for (const good of ["SEK", "sek", "usd/sek", "SEK/USD", "USD-SEK", "Swedish krona"]) assert.doesNotThrow(() => checkCurrency(good), good);
  for (const query of ["?currency=EUR", "?currency=NOK", "", "?currency=" + "S".repeat(100)]) {
    const r = await ask(query, { FETCHER: banks().fetcher, RATES: memoryKv() });
    assert.ok(r.status === 400 || r.status === 413, query);
  }
  assert.equal(parseRiksbank("<html>"), null);
  assert.equal(parseRiksbank('{"date":"2026-12-21","value":0.095}'), null);
  assert.equal(parseEcb("<Cube time='2026-12-21'><Cube currency='USD' rate='1.07'/></Cube>"), null);
});

test("KV is written when a rate changes, not each time the banks are read", async () => {
  const RATES = memoryKv();
  let writes = 0;
  const put = RATES.put.bind(RATES);
  RATES.put = (async (...args: Parameters<typeof put>) => (writes++, put(...args))) as typeof put;
  for (let i = 0; i < 3; i++) await refresh({ FETCHER: banks().fetcher, RATES });
  assert.equal(writes, 1);
  await refresh({ FETCHER: banks({ riksbank: 10.6 }).fetcher, RATES });
  assert.equal(writes, 2);
});
