import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { ask, providers } from "../../../packages/chain/test/fake.ts";

const DEAD = "0x000000000000000000000000000000000000dEaD";
const uint = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");
const text = (s: string) => "0x" + "20".padStart(64, "0") + s.length.toString(16).padStart(64, "0") + Buffer.from(s).toString("hex").padEnd(64, "0");
const node = (wei: bigint, head = 100) => ({
  eth_blockNumber: "0x" + head.toString(16),
  eth_getBalance: "0x" + wei.toString(16),
  eth_call: ([call]: any[]) => (call.data === "0x313ce567" ? uint(6n) : call.data === "0x95d89b41" ? text("USDC") : uint(2_500_000n)),
});

test("a native balance is read at a block both providers have, in whole units", async () => {
  const p = providers(node(1_500_000_000_000_000_000n, 100), node(1_500_000_000_000_000_000n, 98));
  const { body } = await ask(worker, "/balance", { address: DEAD, chain: "ethereum" }, p.fetcher);
  assert.deepEqual([body.balance, body.balance_exact, body.token_symbol, body.block_number, body.agree], [1.5, "1.5", "ETH", 98, true]);
});

test("a token symbol means the listed contract; an unknown one gets no balance", async () => {
  const usdc = (await ask(worker, "/balance", { address: DEAD, chain: "base", token: "usdc" }, providers(node(0n)).fetcher)).body;
  assert.deepEqual([usdc.balance, usdc.token_contract], [2.5, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"]);
  const unknown = (await ask(worker, "/balance", { address: DEAD, chain: "base", token: "NOTATOKEN" }, providers(node(0n)).fetcher)).body;
  assert.deepEqual([unknown.balance, unknown.token_symbol], [null, null]);
  assert.match(unknown.answer, /not a token on our list/);
});

test("a disagreement is said, and a mistyped address or unread chain gets no balance", async () => {
  const apart = (await ask(worker, "/balance", { address: DEAD, chain: "arbitrum" }, providers(node(1n), node(2n)).fetcher)).body;
  assert.equal(apart.agree, false);
  for (const params of [{ address: "0x000000000000000000000000000000000000DEad", chain: "ethereum" }, { address: DEAD, chain: "solana" }, { address: "bob", chain: "ethereum" }]) {
    const r = await ask(worker, "/balance", params, providers("down").fetcher);
    assert.deepEqual([r.status, r.body.balance], [200, null], JSON.stringify(params));
  }
});

test("a provider that hangs is given two seconds after the other, and the answer says only one answered", async () => {
  const p = providers(node(1_000_000_000_000_000_000n), node(1_000_000_000_000_000_000n));
  const hanging = (url: string, init?: any) => (url.includes("publicnode") ? new Promise<Response>(() => {}) : p.fetcher(url, init));
  const started = Date.now();
  const { status, body } = await ask(worker, "/balance", { address: DEAD, chain: "ethereum" }, hanging);
  assert.deepEqual([status, body.balance, body.agree], [200, 1, null]);
  assert.match(body.answer, /Only Pocket Network answered/);
  assert.ok(Date.now() - started < 6_000);
});
