import { test } from "node:test";
import assert from "node:assert/strict";
import { checksum, checksumOk, decodeText, formatUnits, namehash } from "../src/abi.ts";
import { chainOfToken, findChain } from "../src/chains.ts";
import { compare } from "../src/rpc.ts";
import { symbolIn, TOKENS } from "../src/tokens.ts";

test("chains are found by name or number, and testnets and other chains are not read as mainnets", () => {
  for (const [text, key] of [["ethereum", "ethereum"], ["ETH mainnet", "ethereum"], ["Base mainnet", "base"], ["Arbitrum One", "arbitrum"], ["OP Mainnet", "optimism"], ["matic", "polygon"], ["BNB Smart Chain", "bsc"], ["Avalanche C-Chain", "avalanche"], ["8453", "base"], ["what is the gas price on base?", "base"]] as const) assert.equal(findChain(text)?.key, key, text);
  for (const text of ["solana", "bitcoin", "base sepolia", "Ethereum testnet", "zzz", "999"]) assert.equal(findChain(text), null, text);
  assert.deepEqual([chainOfToken("USDC")?.chain.key, chainOfToken("USDC")?.assumed], ["ethereum", true]);
  assert.equal(chainOfToken("Wrapped Bitcoin")?.chain.key, "ethereum");
  assert.equal(chainOfToken("USDC on solana"), null);
});

test("a chain that shares a word with one that is read is not taken for it", () => {
  for (const text of ["Arbitrum Nova", "Ethereum Classic", "Polygon zkEVM", "opBNB", "Unichain", "eip155:100"]) assert.equal(findChain(text), null, text);
  for (const [text, key] of [["arb", "arbitrum"], ["OP", "optimism"], ["eip155:8453", "base"], ["0xa4b1", "arbitrum"]] as const) assert.equal(findChain(text)?.key, key, text);
  for (const text of ["USDC on Arbitrum Nova", "USDC on Unichain", "USDC on Somewhere", "USDC on chain 100"]) assert.equal(chainOfToken(text), null, text);
  for (const [text, key] of [["USDC on chain 8453", "base"], ["USDT on arb", "arbitrum"], ["the OP token on Optimism", "optimism"], ["DAI supply on-chain", "ethereum"], ["how much DAI is on chain", "ethereum"]] as const) assert.equal(chainOfToken(text)?.chain.key, key, text);
});

test("a symbol is read only for listed tokens, and no symbol is listed twice on a chain", () => {
  assert.deepEqual(["total supply of the OP token on Optimism", "Tether on BSC", "usdc.e on arbitrum", "USDC.", "NOTATOKEN"].map(symbolIn), ["OP", "USDT", "USDC.e", "USDC", null]);
  const keys = TOKENS.map((t) => `${t.chain} ${t.symbol}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const t of TOKENS) assert.ok(checksumOk(t.address), t.address);
});

test("the encodings match their published examples", () => {
  assert.equal(checksum("0x5aaeb6053f3e94c9b9a09f33669435e7ef1beaed"), "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
  assert.equal(namehash("foo.eth"), "0xde9b09fd7c5f901e23a3f19fecc54828e9c848539801e86591bd9801b019f84f");
  assert.equal(formatUnits(1234500000000000000000n, 18), "1234.5");
  assert.equal(formatUnits(5n, 6), "0.000005");
  assert.equal(decodeText("0x" + "20".padStart(64, "0") + "4".padStart(64, "0") + "55534443".padEnd(64, "0")), "USDC");
  assert.equal(decodeText("0x" + "4d4b52".padEnd(64, "0")), "MKR");
});

test("two answers are compared, and a missing one is said", () => {
  const r = (provider: string, value: number | null) => ({ provider, value });
  const same = (a: number, b: number) => a === b;
  assert.equal(compare([r("A", 1), r("B", 1)], same, String).agree, true);
  assert.match(compare([r("A", 1), r("B", 2)], same, String).note, /disagree: A gives 1, B gives 2/);
  const one = compare([r("A", null), r("B", 2)], same, String);
  assert.deepEqual([one.value, one.agree], [2, null]);
  assert.match(one.note, /Only B answered \(A did not\)/);
});
