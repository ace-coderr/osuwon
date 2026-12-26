import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { assetIn, FEEDS } from "../src/feeds.ts";
import { ask, providers } from "../../../packages/chain/test/fake.ts";

const word = (n: bigint) => n.toString(16).padStart(64, "0");
const rounds = (value: bigint, updated: number) => "0x" + word(7n) + word(value) + word(BigInt(updated)) + word(BigInt(updated)) + word(7n);
const node = (reserve: bigint, supply: bigint, updated = Math.floor(Date.now() / 1000) - 3600) => ({
  eth_blockNumber: "0x1800000",
  eth_call: ([call]: any[]) => (call.data === "0xfeaf968c" ? rounds(reserve, updated) : call.data === "0x313ce567" ? "0x" + word(8n) : call.data === "0x18160ddd" ? "0x" + word(supply) : undefined),
});

test("the reserve is given in millionths of the unit, with the block and the supply beside it", async () => {
  const { body } = await ask(worker, "/reserve", { asset: "WBTC" }, providers(node(11_749_924_840_000n, 11_748_462_000_000n)).fetcher);
  assert.deepEqual([body.attested_reserve, body.attested_reserve_units, body.unit, body.block_number, body.agree], [117_499_248_400, "117499.2484", "BTC", 25_165_824, true]);
  assert.match(body.answer, /117,499\.2484 BTC/);
  assert.match(body.answer, /not an audit/);
  assert.match(body.answer, /100\.01% of it/);
});

test("names, addresses and full questions find the right feed", () => {
  const is = (asked: string) => assetIn(asked).feed?.symbol ?? null;
  assert.deepEqual(
    ["wrapped bitcoin", "Coinbase Wrapped BTC", "cbBTC reserves?", "Lido staked ether", "xSolvBTC", "SolvBTC", "Do the reserves behind TrueUSD cover supply?", "ether.fi", "wstETH", "Kinesis gold", "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", "Swell restaked ETH"].map(is),
    ["WBTC", "cbBTC", "cbBTC", "stETH", "xSolvBTC", "SolvBTC", "TUSD", "eETH", "stETH", "KAU", "WBTC", "rswETH"],
  );
  assert.equal(assetIn("Is USDC backed by WBTC?").without, "usdc");
  assert.equal(is("How much is in the vault?"), null);
  assert.deepEqual(assetIn("WBTC and cbBTC").others, ["cbBTC"]);
});

test("an asset with no feed, or none named, gets no figure and no lookup", async () => {
  for (const asset of ["USDC", "Tether USDT", "PAXG", "the moon", "0x000000000000000000000000000000000000dEaD"]) {
    const p = providers("down");
    const r = await ask(worker, "/reserve", { asset }, p.fetcher);
    assert.deepEqual([r.status, r.body.attested_reserve, p.seen.length], [200, null, 0], asset);
  }
});

test("an old feed says how old, and a disagreement says so", async () => {
  const then = Math.floor(Date.now() / 1000) - 10 * 86_400;
  const { body } = await ask(worker, "/reserve", { asset: "HBTC" }, providers(node(1_000_00000000n, 1_000_000000000000000000n, then), node(999_00000000n, 1_000_000000000000000000n, then)).fetcher);
  assert.match(body.answer, /has not updated for 10 days/);
  assert.equal(body.agree, false);
});

test("every feed has its own address", () => {
  assert.equal(new Set(FEEDS.map((f) => f.feed.toLowerCase())).size, 22);
});
