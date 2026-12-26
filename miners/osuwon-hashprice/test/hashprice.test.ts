import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { hashprice, heightFrom, subsidy } from "../src/logic.ts";

test("the formula, the halvings and the ways a height is written", () => {
  // At difficulty 1e14 a 3.125 BTC block gives 312,500,000 × 144 sats a day to 1e14 × 2^32 / 600 hashes a second.
  assert.ok(Math.abs(hashprice(312_500_000, 1e14) - (312_500_000 * 144) / ((1e14 * 2 ** 32) / 600 / 1e15)) < 1e-6);
  assert.deepEqual([0, 209_999, 210_000, 840_000].map(subsidy), [5e9, 5e9, 2.5e9, 312_500_000]);
  assert.deepEqual(["880000", "880,000", "hashprice at block height 880000?", "block 12", "later", "-4"].map(heightFrom), [880_000, 880_000, 880_000, 12, null, null]);
});

const source = (reward: number) => async (url: string) => {
  const ok = (body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body));
  if (url.includes("/block-height/9")) return new Response("Block not found", { status: 404 });
  if (url.includes("/tip/height")) return ok("8");
  if (url.includes("/block-height/")) return ok("aa");
  if (url.includes("mempool.space") && url.includes("/v1/block/")) return ok({ difficulty: 1e14, timestamp: 1_700_000_000, extras: { reward: 320_000_000 } });
  if (url.endsWith("/txid/0")) return ok("bb");
  if (url.includes("/tx/")) return ok({ vout: [{ value: reward - 1 }, { value: 1 }] });
  return ok({ difficulty: 1e14, timestamp: 1_700_000_000 });
};
let caller = 0;
const ask = async (block_height: string, reward = 320_000_000) =>
  ((await (await worker.fetch(new Request(`https://m.test/hashprice?block_height=${block_height}`, { headers: { "cf-connecting-ip": `10.3.0.${++caller}` } }), { FETCHER: source(reward) } as any)).json()) as any);

test("a height is found however it is put, and a year is not one", () => {
  for (const [text, height] of [["height 880000", 880_000], ["#840000", 840_000], ["what was the hashprice at 700000?", 700_000], ["block number 600000", 600_000], ["880000th block", 880_000], ["genesis block", 0], ["880000.0", 880_000]] as const) assert.equal(heightFrom(text), height, text);
  for (const text of ["hashprice in 2024", "-5", "1e6", "between 800000 and 900000"]) assert.equal(heightFrom(text), null, text);
});

test("both sources are read and compared", async () => {
  const same = await ask("840001");
  assert.deepEqual([same.agree, same.reward_sats, same.subsidy_sats, same.fees_sats], [true, 320_000_000, 312_500_000, 7_500_000]);
  assert.ok(same.hashprice_sats_per_ph_day > same.hashprice_sats_subsidy_only);
  const apart = await ask("840002", 330_000_000);
  assert.equal(apart.agree, false);
  assert.match(apart.answer, /disagree/);
});

test("a block not yet mined gets no figure", async () => {
  const r = await ask("9000000");
  assert.equal(r.hashprice_sats_per_ph_day, null);
  assert.match(r.answer, /has not been mined yet \(the newest block is 8\)/);
});
