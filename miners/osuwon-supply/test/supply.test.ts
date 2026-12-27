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

test("a provider that hangs does not hold the answer, and the answer says only one answered", async () => {
  const p = providers(node(5_000_000n));
  for (const slow of ["publicnode", "pocket"]) {
    const hanging = (url: string, init?: any) => (url.includes(slow) ? new Promise<Response>(() => {}) : p.fetcher(url, init));
    const started = Date.now();
    const { body } = await ask(worker, "/supply", { token: "USDC on Ethereum" }, hanging);
    assert.deepEqual([body.total_supply, body.symbol, body.agree], [5, "USDC", null], slow);
    assert.match(body.answer, /Only .* answered/);
    assert.ok(Date.now() - started < 6_000, slow);
  }
});

test("a request that is never answered is asked again after a second, and both providers are still compared", async () => {
  const p = providers(node(5_000_000n));
  const unanswered = new Set<string>();
  // The first time each method is asked of PublicNode, it stays silent until the caller gives up on it.
  const fetcher = (url: string, init?: any) => {
    const key = `${new URL(url).hostname} ${JSON.parse(init.body).method}`;
    if (!url.includes("publicnode") || unanswered.has(key)) return p.fetcher(url, init);
    unanswered.add(key);
    return new Promise<Response>((_, fail) => init.signal.addEventListener("abort", () => fail(init.signal.reason)));
  };
  const started = Date.now();
  const { body } = await ask(worker, "/supply", { token: "USDC on Ethereum" }, fetcher);
  assert.deepEqual([body.total_supply, body.agree], [5, true]);
  assert.ok(Date.now() - started < 4_500);
});

test("a chain's own coin is said to have no contract to read, and two more common symbols are listed", async () => {
  for (const token of ["ETH", "BNB", "ETH on Ethereum"]) {
    const r = await ask(worker, "/supply", { token }, providers("down").fetcher);
    assert.match(r.body.answer, /own coin, not a token contract/, token);
  }
  for (const [token, contract] of [["PEPE (ERC-20)", "0x6982508145454Ce325dDbE47a25d4ec3d2311933"], ["stETH", "0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84"]] as const) {
    const r = await ask(worker, "/supply", { token }, providers(node(5_000_000n)).fetcher);
    assert.equal(r.body.contract, contract, token);
  }
});

test("an address that is not a token gets no figure", async () => {
  const empty = { eth_blockNumber: "0x64", eth_getStorageAt: uint(0n), eth_call: "0x" };
  const r = await ask(worker, "/supply", { token: "0x000000000000000000000000000000000000dEaD on ethereum" }, providers(empty).fetcher);
  assert.match(r.body.answer, /not a token contract/);
});
