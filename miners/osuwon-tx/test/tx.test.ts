import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { hashFrom } from "../src/logic.ts";
import { ask, providers } from "../../../packages/chain/test/fake.ts";

const sender = "0x000000000000000000000000000000000000dead", receiver = "0x0000000000000000000000000000000000000001";
const tx = (block: string | null) => ({ from: sender, to: receiver, blockNumber: block, value: "0xde0b6b3a7640000" });
const hash = (n: number) => "0x" + n.toString(16).padStart(64, "0");
const node = (seen: unknown, receipt: unknown) => ({ eth_getTransactionByHash: seen, eth_getTransactionReceipt: receipt });

test("a hash is found in the words, with or without its 0x", () => {
  const h = "0x" + "ab".repeat(32);
  assert.deepEqual([`tx ${h}`, "AB".repeat(32), h].map(hashFrom), [h, h, h]);
  for (const text of [h.slice(0, -1), h + "0", `${h} and 0x${"cd".repeat(32)}`, "0x1234"]) assert.equal(hashFrom(text), null, text);
});

test("a confirmed and a reverted transaction are told apart", async () => {
  const ok = (await ask(worker, "/tx", { tx_hash: hash(1), chain: "ethereum" }, providers(node(tx("0x10"), { status: "0x1" })).fetcher)).body;
  assert.deepEqual([ok.status, ok.block_number, ok.value_eth, ok.agree, ok.from], ["confirmed", 16, 1, true, "0x000000000000000000000000000000000000dEaD"]);
  const bad = (await ask(worker, "/tx", { tx_hash: hash(2), chain: "base" }, providers(node(tx("0x10"), { status: "0x0" })).fetcher)).body;
  assert.deepEqual([bad.status, /reverted/.test(bad.answer)], ["reverted", true]);
});

test("a receipt only one provider holds is used, and it is said", async () => {
  const r = (await ask(worker, "/tx", { tx_hash: hash(3), chain: "polygon" }, providers(node(tx("0x10"), null), node(tx("0x10"), { status: "0x1" })).fetcher)).body;
  assert.deepEqual([r.status, r.agree, r.native_symbol], ["confirmed", false, "POL"]);
  assert.match(r.answer, /providers differ: PublicNode says found, without its receipt/);
});

test("a provider that says once it has no such transaction is asked again", async () => {
  const forgets = () => {
    let asked = 0;
    return (value: unknown) => () => (asked++ < 2 ? null : value);
  };
  const late = forgets();
  const p = providers(node(late(tx("0x10")), late({ status: "0x1" })), node(tx("0x10"), { status: "0x1" }));
  const r = (await ask(worker, "/tx", { tx_hash: hash(8), chain: "ethereum" }, p.fetcher)).body;
  assert.deepEqual([r.status, r.agree], ["confirmed", true]);
});

test("a receipt with many logs is still read", async () => {
  const busy = { status: "0x1", logs: Array.from({ length: 600 }, () => ({ data: "0x" + "0".repeat(512) })) };
  assert.ok(JSON.stringify(busy).length > 300_000);
  const r = (await ask(worker, "/tx", { tx_hash: hash(9), chain: "polygon" }, providers(node(tx("0x10"), busy)).fetcher)).body;
  assert.deepEqual([r.status, r.agree], ["confirmed", true]);
});

test("pending, unknown, and a request that cannot be read", async () => {
  const waiting = (await ask(worker, "/tx", { tx_hash: hash(4), chain: "arbitrum" }, providers(node(tx(null), null)).fetcher)).body;
  assert.deepEqual([waiting.status, waiting.block_number], ["pending", null]);
  const none = (await ask(worker, "/tx", { tx_hash: hash(5), chain: "bsc" }, providers(node(null, null)).fetcher)).body;
  assert.deepEqual([none.status, none.block_number], ["not_found", null]);
  for (const params of [{ tx_hash: "0x1234", chain: "ethereum" }, { tx_hash: hash(6), chain: "solana" }]) {
    const r = await ask(worker, "/tx", params, providers("down").fetcher);
    assert.deepEqual([r.status, r.body.status], [200, null], JSON.stringify(params));
  }
  assert.equal((await ask(worker, "/tx", { tx_hash: hash(7), chain: "optimism" }, providers("down").fetcher)).status, 502);
});
