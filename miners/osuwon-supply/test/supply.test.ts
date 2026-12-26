import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { ask, providers } from "../../../packages/chain/test/fake.ts";

const uint = (n: bigint) => "0x" + n.toString(16).padStart(64, "0");
const text = (s: string) => "0x" + "20".padStart(64, "0") + s.length.toString(16).padStart(64, "0") + Buffer.from(s).toString("hex").padEnd(64, "0");
const node = (supply: bigint, implementation = 0n) => ({
  eth_blockNumber: "0x64",
  eth_getStorageAt: uint(implementation),
  eth_call: ([call]: any[]) => (({ "0x18160ddd": uint(supply), "0x313ce567": uint(6n), "0x95d89b41": text("USDC"), "0x06fdde03": text("USD Coin") }) as Record<string, string>)[call.data],
});

test("supply is given in whole tokens for the listed contract, with a proxy's implementation", async () => {
  const { body } = await ask(worker, "/supply", { token: "USDC on Base" }, providers(node(1_234_567_890n, 0xabcn)).fetcher);
  assert.deepEqual([body.total_supply, body.total_supply_exact, body.chain_id, body.agree], [1234.56789, "1234.56789", 8453, true]);
  assert.equal(body.contract, "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");
  assert.equal(body.proxy_implementation.toLowerCase(), "0x" + "abc".padStart(40, "0"));
});

test("a symbol with no listed contract on that chain gets no figure", async () => {
  for (const token of ["NOTATOKEN on ethereum", "PYUSD on polygon", "USDC on solana"]) {
    const r = await ask(worker, "/supply", { token }, providers("down").fetcher);
    assert.deepEqual([r.status, r.body.total_supply], [200, null], token);
  }
});

test("only the supply is asked of both providers", async () => {
  const p = providers(node(5_000_000n));
  await ask(worker, "/supply", { token: "USDC on Optimism" }, p.fetcher);
  assert.equal(p.seen.filter((s) => s.startsWith("optimism-rpc.publicnode")).length, 7);
  assert.equal(p.seen.filter((s) => s.startsWith("op.api.pocket")).length, 2);
});

test("an address that is not a token gets no figure", async () => {
  const empty = { eth_blockNumber: "0x64", eth_getStorageAt: uint(0n), eth_call: "0x" };
  const r = await ask(worker, "/supply", { token: "0x000000000000000000000000000000000000dEaD on ethereum" }, providers(empty).fetcher);
  assert.match(r.body.answer, /not a token contract/);
});
