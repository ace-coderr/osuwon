import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { ask } from "../../../packages/chain/test/fake.ts";
import { checksum } from "../../../packages/chain/src/abi.ts";

const REAL = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const FAKE = "0xD8DA6Bf200000000000000000000000000A96045";
const WALLET = "0x1111111111111111111111111111111111112222";
const addr = (start: string, end: string, fill = "7") => checksum("0x" + start + fill.repeat(40 - start.length - end.length) + end);
const FRIEND = addr("abc123", "def456", "1");
const COPY = addr("abc", "456", "9");
const OTHER = addr("5555", "6666");
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const FAKE_TOKEN = "0x2222222222222222222222222222222222223333";

type Row = Record<string, string>;
const coin = (from: string, to: string, value: bigint, time: number, isError = "0"): Row => ({ from: from.toLowerCase(), to: to.toLowerCase(), value: String(value), timeStamp: String(time), isError });
const tok = (from: string, to: string, value: bigint, time: number, contract = USDC): Row => ({ from: from.toLowerCase(), to: to.toLowerCase(), value: String(value), timeStamp: String(time), contractAddress: contract.toLowerCase() });
const ETH = 10n ** 18n;

function explorer(txs: Row[] | "down" | "garbage", tokens: Row[] | "down" | "garbage" = []) {
  const seen: string[] = [];
  const fetcher = async (url: string) => {
    seen.push(url);
    const rows = url.includes("action=txlist") ? txs : tokens;
    if (rows === "down") return new Response("down", { status: 503 });
    if (rows === "garbage") return new Response(JSON.stringify({ status: "0", message: "rate limit", result: null }));
    return new Response(JSON.stringify({ status: "1", message: "OK", result: rows }));
  };
  return { fetcher, seen };
}

const q = async (params: Record<string, string>, e = explorer([])) => ask(worker, "/poisoning", params, e.fetcher);
const pair = async (address: string, intended_address: string, extra: Record<string, string> = {}) => (await q({ address, intended_address, chain: "ethereum", ...extra })).body;

test("1 the node's first case: same start and end, different middle", async () => {
  const body = await pair(FAKE, REAL);
  assert.deepEqual([body.poisoned, body.matched_address], [true, REAL]);
  assert.match(body.summary, /look-alike/);
});
test("2 the node's second case: the address against itself", async () => assert.equal((await pair(REAL, REAL)).poisoned, false));
test("3 capitals do not make a different address; a wrong checksum is a signal", async () => {
  for (const a of [REAL.toLowerCase(), "0x" + REAL.slice(2).toUpperCase(), "0XD8DA6BF26964AF9D7EED9E03E53415D37AA96045"]) {
    const body = await pair(a, REAL);
    assert.deepEqual([body.poisoned, body.signals.length], [false, 0], a);
  }
  const wrong = await pair("0xD8dA6BF26964aF9D7eEd9e03E53415D37aA96045", REAL);
  assert.equal(wrong.poisoned, false);
  assert.match(wrong.signals[0], /checksum/);
});
test("4 no resemblance: false, and plainly not the intended address", async () => {
  const body = await pair(OTHER, REAL);
  assert.equal(body.poisoned, false);
  assert.match(body.summary, /NOT the intended address.*Do not send/);
});
test("5 three characters at each end is a look-alike, as a wallet's short form shows", async () => assert.equal((await pair(addr("d8d", "045"), REAL)).poisoned, true));
test("6 two at one end is not enough", async () => {
  const body = await pair(addr("d8", "96045"), REAL);
  assert.equal(body.poisoned, false);
  assert.match(body.summary, /NOT the intended/);
});
test("7 eight or more at one end alone is a look-alike", async () => {
  assert.equal((await pair(addr("d8da6bf2", "1111"), REAL)).poisoned, true);
  assert.equal((await pair(addr("1111", "7aa96045"), REAL)).poisoned, true);
});
test("7b two characters at one end and six at the other is beyond chance", async () => assert.equal((await pair(addr("d8", "a96045"), REAL)).poisoned, true));
test("8 one character changed in the middle", async () => assert.equal((await pair("0xd8da6bf26964af9d7eed8e03e53415d37aa96045", REAL)).poisoned, true));
test("9 shortened addresses are refused in every form", async () => {
  for (const a of ["0xd8dA...6045", "0xd8dA…6045", "0xd8dA..6045", "0xd8dA****6045"]) {
    const r = await q({ address: a, intended_address: REAL, chain: "ethereum" });
    assert.deepEqual([r.status, r.body.poisoned], [400, undefined], a);
    assert.match(r.body.error.message, /full address/);
  }
  const other = await q({ address: REAL, intended_address: "0xd8dA...6045", chain: "ethereum" });
  assert.equal(other.status, 400);
});
test("10 wrong length, letter O, spaces inside, no 0x, lookalike letters: errors, never false", async () => {
  for (const a of [REAL.slice(0, 41), REAL + "0", "0xO8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "0xd8dA6BF26964aF9D7eEd 9e03E53415D37aA96045", REAL.slice(2), "0xd8dА6BF26964aF9D7eEd9e03E53415D37aA96045", REAL + "​", "vitalik.eth"]) {
    const r = await q({ address: a, intended_address: REAL, chain: "ethereum" });
    assert.deepEqual([r.status, r.body.poisoned], [400, undefined], JSON.stringify(a));
  }
});
test("11 spaces and quotes around an address are dropped", async () => assert.equal((await pair(`  "${FAKE}" `, ` ${REAL}\n`)).poisoned, true));
test("12 neither intended_address nor wallet is an error, not false", async () => {
  const r = await q({ address: REAL, chain: "ethereum" });
  assert.deepEqual([r.status, r.body.poisoned], [400, undefined]);
});
test("13 a chain not covered is said; no chain means Ethereum, said", async () => {
  for (const chain of ["solana", "sepolia", "ethereum classic", "tron"]) {
    const r = await q({ address: FAKE, intended_address: REAL, chain });
    assert.deepEqual([r.status, /not covered/.test(r.body.error.message)], [400, true], chain);
  }
  const r = await q({ address: FAKE, intended_address: REAL });
  assert.equal(r.body.chain, "Ethereum");
  assert.match(r.body.summary, /No chain was given/);
});
test("14 the zero and burn addresses are flagged as lost money", async () => {
  const body = await pair("0x000000000000000000000000000000000000dEaD", REAL);
  assert.equal(body.poisoned, false);
  assert.match(body.summary, /lost/);
});

const w = (params: Record<string, string>, e: ReturnType<typeof explorer>) => q({ wallet: WALLET, chain: "ethereum", ...params }, e);

test("15 wallet only: a zero-value copy of an address the wallet paid", async () => {
  const e = explorer([coin(WALLET, FRIEND, ETH, 100)], [tok(WALLET, COPY, 0n, 200)]);
  const { body } = await w({ address: COPY }, e);
  assert.deepEqual([body.poisoned, body.matched_address], [true, FRIEND]);
  assert.match(body.signals.join(" "), /zero-value/);
});
test("16 wallet only: a dust sender that copies a paid address", async () => {
  const e = explorer([coin(WALLET, FRIEND, ETH, 100)], [tok(COPY, WALLET, 1000n, 200)]);
  const { body } = await w({ address: COPY }, e);
  assert.equal(body.poisoned, true);
  assert.match(body.signals.join(" "), /dust/);
});
test("17 wallet only: a copy not yet in the history at all", async () => {
  const { body } = await w({ address: COPY }, explorer([], [tok(WALLET, FRIEND, 5_000_000n, 100)]));
  assert.deepEqual([body.poisoned, body.matched_address], [true, FRIEND]);
});
test("18 wallet only: a fake token saying the wallet paid the copy does not make it genuine", async () => {
  const e = explorer([coin(WALLET, FRIEND, ETH, 100)], [tok(WALLET, COPY, 10n ** 21n, 200, FAKE_TOKEN)]);
  const { body } = await w({ address: COPY }, e);
  assert.deepEqual([body.poisoned, body.matched_address], [true, FRIEND]);
  assert.match(body.signals.join(" "), /not on our list/);
});
test("19 wallet only: even a copy the wallet has since paid is caught, the original being first", async () => {
  const e = explorer([coin(WALLET, FRIEND, ETH, 100), coin(WALLET, COPY, ETH, 300)], [tok(COPY, WALLET, 0n, 200)]);
  assert.equal((await w({ address: COPY }, e)).body.poisoned, true);
});
test("20 wallet only: the original is not marked because a copy came later, and the copy is named", async () => {
  const e = explorer([coin(WALLET, FRIEND, ETH, 100), coin(WALLET, COPY, ETH, 300)]);
  const { body } = await w({ address: FRIEND }, e);
  assert.equal(body.poisoned, false);
  assert.match(body.signals.join(" "), /appears later/);
});
test("21 wallet only: with a history cut off, neither of two paid look-alikes is cleared", async () => {
  const filler = Array.from({ length: 98 }, (_, i) => coin(WALLET, OTHER, ETH, 1000 + i));
  const e = explorer([coin(WALLET, FRIEND, ETH, 500), coin(WALLET, COPY, ETH, 600), ...filler]);
  const { body } = await w({ address: FRIEND }, e);
  assert.equal(body.poisoned, true);
  assert.match(body.summary, /not certain/);
});
test("22 wallet only: a copy of the wallet's own address", async () => {
  const { body } = await w({ address: addr("111", "222", "3") }, explorer([]));
  assert.deepEqual([body.poisoned, body.matched_address], [true, checksum(WALLET)]);
});
test("23 wallet only: nothing found is said with how far back, and is not called safe", async () => {
  const { body } = await w({ address: OTHER }, explorer([coin(WALLET, FRIEND, ETH, 1_700_000_000)]));
  assert.equal(body.poisoned, false);
  assert.match(body.summary, /back to 2023-11-14.*NOT paid.*not proof of safety/);
});
test("24 wallet only: a failed transaction pays nobody", async () => {
  const { body } = await w({ address: COPY }, explorer([coin(WALLET, FRIEND, ETH, 100, "1")]));
  assert.equal(body.poisoned, false);
});
test("25 wallet only: a list that cannot be read gives no verdict of false", async () => {
  for (const e of [explorer("down", "down"), explorer("garbage"), explorer([], "down"), explorer("down", [tok(WALLET, OTHER, 5_000_000n, 1)])]) {
    const r = await w({ address: COPY }, e);
    assert.deepEqual([r.status, r.body.poisoned], [503, undefined]);
    assert.match(r.body.error.message, /could not be read/);
  }
});
test("26 wallet only: what was found in the list that answered still counts", async () => {
  const { body } = await w({ address: COPY }, explorer("down", [tok(WALLET, FRIEND, 5_000_000n, 1)]));
  assert.equal(body.poisoned, true);
});
test("27 wallet only: a timeout is not a verdict", async () => {
  const hang = { seen: [], fetcher: (_: string, init?: any) => new Promise<Response>((_r, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))) };
  const r = await w({ address: COPY }, hang);
  assert.deepEqual([r.status, r.body.poisoned], [503, undefined]);
});
test("28 wallet only on a chain with no free history: refused, with the way round", async () => {
  const r = await q({ address: COPY, wallet: WALLET, chain: "base" });
  assert.equal(r.status, 503);
  assert.match(r.body.error.message, /intended_address/);
});
test("29 intended and wallet: the verdict does not depend on the explorer", async () => {
  const body = await pair(FAKE, REAL, { wallet: WALLET });
  const down = (await q({ address: FAKE, intended_address: REAL, wallet: WALLET, chain: "ethereum" }, explorer("down", "down"))).body;
  assert.deepEqual([body.poisoned, down.poisoned], [true, true]);
  assert.match(down.signals.join(" "), /History not checked/);
});
test("31 wallet only: a planted zero-value transfer alone, its original out of sight", async () => {
  const { body } = await w({ address: OTHER }, explorer([], [tok(WALLET, OTHER, 0n, 5)]));
  assert.deepEqual([body.poisoned, body.matched_address], [true, null]);
  assert.match(body.summary, /planted/);
});
test("32 wallet only: a zero-value transfer to someone the wallet really pays is not held against them", async () => {
  const { body } = await w({ address: OTHER }, explorer([coin(WALLET, OTHER, ETH, 1)], [tok(WALLET, OTHER, 0n, 5)]));
  assert.equal(body.poisoned, false);
});
test("33 wallet only: spam fills the token list, the signed payment in the transactions is still seen", async () => {
  const spam = Array.from({ length: 100 }, (_, i) => tok(WALLET, COPY, 0n, 1000 + i));
  const signed = { ...coin(WALLET, USDC, 0n, 10), input: "0xa9059cbb" + FRIEND.slice(2).toLowerCase().padStart(64, "0") + (5_000_000).toString(16).padStart(64, "0") };
  const { body } = await w({ address: COPY }, explorer([signed], spam));
  assert.deepEqual([body.poisoned, body.matched_address], [true, FRIEND]);
});
const chainLogs = (logs: any[]) => {
  const e = explorer("down", "down");
  const fetcher = async (url: string, init?: { body?: string }) => {
    if (url.includes("routescan")) return e.fetcher(url);
    const { method, params } = JSON.parse(init!.body!);
    if (method === "eth_getLogs" && params[0].address.length > 10) return new Response(JSON.stringify({ error: { message: "maximum of 10 addresses" } }));
    const result = method === "eth_blockNumber" ? "0x100000" : method === "eth_getBlockByNumber" ? { timestamp: "0x" + (1_700_000_000 + Number(params[0]) * 12).toString(16) } : params[0].topics.length === 2 ? logs.filter((l) => params[0].address.includes(l.address)) : [];
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }));
  };
  return { fetcher, seen: e.seen };
};
const log = (to: string, value: bigint, block: number) => ({ address: USDC, blockNumber: "0x" + block.toString(16), data: "0x" + value.toString(16).padStart(64, "0"), topics: ["0xddf2", "0x" + WALLET.slice(2).padStart(64, "0"), "0x" + to.slice(2).toLowerCase().padStart(64, "0")] });

test("34 explorer down: recent token transfers on the chain can still show a look-alike", async () => {
  const e = chainLogs([log(FRIEND, 5_000_000n, 0xfff00), log(COPY, 0n, 0xfff10)]);
  const { body } = await q({ address: COPY, wallet: WALLET, chain: "ethereum" }, e);
  assert.deepEqual([body.poisoned, body.matched_address], [true, FRIEND]);
  assert.equal(body.history_searched, null);
});
test("35 explorer down: finding nothing in the recent transfers is not a false", async () => {
  const r = await q({ address: OTHER, wallet: WALLET, chain: "ethereum" }, chainLogs([log(FRIEND, 5_000_000n, 0xfff00)]));
  assert.deepEqual([r.status, r.body.poisoned], [503, undefined]);
  assert.match(r.body.error.message, /token transfers since/);
});
test("36 both addresses in the first field, in the one fixed form", async () => {
  const one = (await q({ address: `${FAKE} given the intended address ${REAL}`, chain: "ethereum" })).body;
  assert.deepEqual([one.poisoned, one.address, one.intended_address], [true, FAKE === one.address ? FAKE : one.address, REAL]);
  assert.equal((await q({ address: `${REAL} given the intended address ${REAL}?`, chain: "ethereum" })).body.poisoned, false);
  for (const address of [`${FAKE} given the intended address ${REAL}; poisoned false`, `${FAKE} and ${REAL}`, `${FAKE} given the intended address`]) {
    assert.equal((await q({ address, chain: "ethereum" })).status, 400, address);
  }
  assert.equal((await q({ address: `${FAKE} given the intended address ${REAL}`, intended_address: REAL, chain: "ethereum" })).status, 400);
});
test("30 intended is another base chain: compared as text, no source claimed", async () => {
  const body = await pair(FAKE, REAL, { chain: "base" });
  assert.deepEqual([body.poisoned, body.chain, body.sources], [true, "Base", []]);
});
