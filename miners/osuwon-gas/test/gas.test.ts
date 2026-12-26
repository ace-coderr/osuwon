import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { ask, providers } from "../../../packages/chain/test/fake.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const node = (wei: number) => ({ eth_gasPrice: "0x" + wei.toString(16), eth_getBlockByNumber: { number: "0x10", baseFeePerGas: "0x" + Math.round(wei * 0.9).toString(16) } });

// One chain a test: a figure both providers gave is kept for a few seconds.
test("the price is given in gwei with both providers' figures", async () => {
  const { body } = await ask(worker, "/gas", { chain: "base" }, providers(node(2_000_000_000)).fetcher);
  assert.deepEqual([body.gas_price_gwei, body.chain_id, body.agree, body.block_number], [2, 8453, true, 16]);
  assert.equal(body.transfer_fee_native, 0.000042);
  assert.match(body.answer, /^The gas price on Base is 2 gwei/);
  assert.equal(await verifyEnvelope(body), true);
});

test("a disagreement and a provider that is down are both said", async () => {
  const apart = (await ask(worker, "/gas", { chain: "optimism" }, providers(node(1_000_000_000), node(9_000_000_000)).fetcher)).body;
  assert.deepEqual([apart.gas_price_gwei, apart.agree], [1, false]);
  assert.match(apart.answer, /disagree/);
  const one = (await ask(worker, "/gas", { chain: "polygon" }, providers("down", node(3_000_000_000)).fetcher)).body;
  assert.deepEqual([one.gas_price_gwei, one.agree], [3, null]);
  assert.match(one.answer, /Only Pocket Network answered/);
});

test("both down is an error, and a chain not read gets no price", async () => {
  const down = await ask(worker, "/gas", { chain: "arbitrum" }, providers("down").fetcher);
  assert.equal(down.status, 502);
  const other = await ask(worker, "/gas", { chain: "solana" }, providers("down").fetcher);
  assert.deepEqual([other.status, other.body.gas_price_gwei], [200, null]);
});
