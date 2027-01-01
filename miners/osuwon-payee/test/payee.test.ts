import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { ask, providers, type Table } from "../../../packages/chain/test/fake.ts";
import { namehash } from "../../../packages/chain/src/abi.ts";

const VITALIK = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045";
const DEAD = "0x000000000000000000000000000000000000dEaD";
const OTHER = "0x1111111111111111111111111111111111112222";
const ZERO = "0x0000000000000000000000000000000000000000";
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const SAFE = "0x3333333333333333333333333333333333334444";
const VAULT = "0x5555555555555555555555555555555555556666";

const hex = (n: number | bigint) => BigInt(n).toString(16).padStart(64, "0");
const wrap = (data: string) => "0x" + hex(64) + hex(1) + hex(data.length / 2) + data.padEnd(Math.ceil(data.length / 64) * 64, "0");

interface World {
  /** name -> address for addr(node); "offchain" reverts as a CCIP-Read name does. */
  names?: Record<string, string>;
  /** "name|coinType" -> address. */
  coins?: Record<string, string>;
  code?: Record<string, string>;
  /** Contracts that answer decimals(). */
  tokens?: string[];
}

function node(world: World = {}): Table {
  const names = world.names ?? { "vitalik.eth": VITALIK };
  const code = Object.fromEntries(Object.entries({ [USDC]: "0x60", [USDC_BASE]: "0x60", [SAFE]: "0x6080", ...world.code }).map(([k, v]) => [k.toLowerCase(), v]));
  const tokens = [USDC, USDC_BASE, ...(world.tokens ?? [])].map((a) => a.toLowerCase());
  return {
    eth_blockNumber: "0x64",
    eth_getCode: ([address]: any[]) => code[address.toLowerCase()] ?? "0x",
    eth_call: ([call]: any[]) => {
      if (call.data === "0x313ce567") return tokens.includes(call.to.toLowerCase()) ? "0x" + hex(6) : "0x";
      const inner = /(3b3b57de|f1cb7e06)([0-9a-f]{64})([0-9a-f]{64})?/.exec(call.data.slice(10))!;
      const [, selector, hash, type] = inner;
      const name = Object.keys(names).find((n) => namehash(n).slice(2) === hash);
      if (!name) return undefined; // no such name: the fake answers with an error, set below to a revert
      if (selector === "3b3b57de") return wrap(names[name]!.slice(2).toLowerCase().padStart(64, "0"));
      const set = world.coins?.[`${name}|${Number(BigInt("0x" + type))}`];
      return wrap(set ? hex(32) + hex(20) + set.slice(2).toLowerCase().padEnd(64, "0") : hex(32) + hex(0));
    },
  };
}

/** As providers(), but a name that does not exist reverts, as the Universal Resolver does. */
function chain(a: World | "down" = {}, b: World | "down" = a, backup: World | "down" = "down") {
  const inner = providers(a === "down" ? "down" : node(a), b === "down" ? "down" : node(b));
  const spare = providers(backup === "down" ? "down" : node(backup));
  return async (url: string, init?: any) => {
    const res = await (/publicnode|pocket/.test(url) ? inner : spare).fetcher(url, init);
    const text = await res.clone().text();
    return text.includes('"no eth_call"') ? new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: 3, message: "execution reverted" } })) : res;
  };
}

const q = (params: Record<string, string>, fetcher = chain()) => ask(worker, "/verify", { chain: "ethereum", ...params }, fetcher);
const v = async (params: Record<string, string>, world: World = {}) => (await q(params, chain(world))).body;

test("1 the node's first case: vitalik.eth's address", async () => {
  const body = await v({ address: VITALIK, recipient: "vitalik.eth" });
  assert.deepEqual([body.verified, body.is_contract, body.resolved_address], [true, false, VITALIK]);
});
test("2 the node's second case: the burn address", async () => {
  const body = await v({ address: DEAD, recipient: "vitalik.eth" });
  assert.deepEqual([body.verified, body.resolved_address], [false, VITALIK]);
  assert.match(body.summary, /lost: it is a burn address/);
});
test("3 another address is not the recipient", async () => assert.equal((await v({ address: OTHER, recipient: "vitalik.eth" })).verified, false));
test("4 capitals: the name and the address may be written either way", async () => {
  for (const [address, recipient] of [[VITALIK.toLowerCase(), "VITALIK.ETH"], ["0x" + VITALIK.slice(2).toUpperCase(), " Vitalik.Eth "]]) {
    assert.equal((await v({ address: address!, recipient: recipient! })).verified, true);
  }
});
test("5 a wrong checksum is never verified", async () => {
  assert.equal((await v({ address: "0xD8dA6BF26964aF9D7eEd9e03E53415D37aA96045", recipient: "vitalik.eth" })).verified, false);
  assert.equal((await v({ address: VITALIK, recipient: "0xD8dA6BF26964aF9D7eEd9e03E53415D37aA96045" })).verified, false);
});
test("6 wrong length, letters that are not hex, a space inside, a shortened form: errors", async () => {
  for (const params of [{ address: VITALIK.slice(0, 40), recipient: "vitalik.eth" }, { address: "0xZ" + VITALIK.slice(3), recipient: "vitalik.eth" }, { address: "0xd8dA6BF2 6964aF9D7eEd9e03E53415D37aA96045", recipient: "vitalik.eth" },
    { address: "0xd8dA...6045", recipient: "vitalik.eth" }, { address: VITALIK, recipient: "0xd8dA…6045" }, { address: VITALIK, recipient: "0xd8dA6BF2" }]) {
    const r = await q(params);
    assert.deepEqual([r.status, r.body.verified], [400, undefined], JSON.stringify(params));
  }
});
test("7 a look-alike letter in the recipient name is refused, not resolved", async () => {
  const body = await v({ address: OTHER, recipient: "vitаlik.eth" }, { names: { "vitalik.eth": VITALIK, "vitаlik.eth": OTHER } });
  assert.equal(body.verified, false);
  assert.match(body.summary, /look like Latin/);
});
test("8 a look-alike name given as the destination is refused too", async () => {
  const body = await v({ address: "vitаlik.eth", recipient: "vitalik.eth" });
  assert.deepEqual([body.verified, body.is_contract], [false, null]);
});
test("9 a name with a digit for a letter is a different name", async () => {
  const body = await v({ address: "vita1ik.eth", recipient: "vitalik.eth" }, { names: { "vitalik.eth": VITALIK, "vita1ik.eth": OTHER } });
  assert.equal(body.verified, false);
});
test("10 the destination may be the name itself", async () => {
  const body = await v({ address: "vitalik.eth", recipient: VITALIK });
  assert.deepEqual([body.verified, body.destination_address], [true, VITALIK]);
});
test("11 a person or company cannot be confirmed, and that is not called wrong", async () => {
  for (const recipient of ["Vitalik Buterin", "Coinbase", "Acme Ltd", "the Ethereum Foundation", "Aave", "Uniswap"]) {
    const body = await v({ address: VITALIK, recipient });
    assert.equal(body.verified, false, recipient);
    assert.match(body.summary, /does not mean it is wrong/);
  }
});
test("12 a name that does not exist, and one that needs an off-chain lookup", async () => {
  const body = await v({ address: VITALIK, recipient: "nobody-here.eth" });
  assert.equal(body.verified, false);
  assert.match(body.summary, /off-chain lookup, which is not covered/);
});
test("13 a listed token as recipient", async () => {
  assert.equal((await v({ address: USDC, recipient: "USDC" })).verified, true);
  assert.equal((await v({ address: USDC_BASE, recipient: "the USDC contract", chain: "base" })).verified, true);
  assert.equal((await v({ address: USDC_BASE, recipient: "USDC" })).verified, false);
});
test("14 a token sent to its own contract", async () => {
  const body = await v({ address: USDC, recipient: "USDC", asset: "USDC" });
  assert.deepEqual([body.verified, body.is_contract], [false, true]);
  assert.match(body.summary, /own contract/);
});
test("15 a token sent to another token's contract, listed or not", async () => {
  assert.equal((await v({ address: USDC, recipient: USDC, asset: "DAI" })).verified, false);
  assert.equal((await v({ address: VAULT, recipient: VAULT, asset: "USDC" }, { code: { [VAULT]: "0x60" }, tokens: [VAULT] })).verified, false);
});
test("16 zero, precompiles and burn addresses are never verified, even as the recipient", async () => {
  for (const a of [ZERO, DEAD, "0x0000000000000000000000000000000000000001", "0xdEAD000000000000000042069420694206942069"]) {
    const body = await v({ address: a, recipient: a });
    assert.equal(body.verified, false, a);
  }
  assert.equal((await v({ address: "gone.eth", recipient: "gone.eth" }, { names: { "gone.eth": DEAD } })).verified, false);
});
test("17 a smart wallet is a contract, verified with a warning", async () => {
  const body = await v({ address: SAFE, recipient: SAFE, asset: "USDC" });
  assert.deepEqual([body.verified, body.is_contract], [true, true]);
  assert.match(body.summary, /cannot prove it can handle this token/);
});
test("18 an EIP-7702 delegated wallet is not a contract, and the delegation is said", async () => {
  const body = await v({ address: VITALIK, recipient: "vitalik.eth" }, { code: { [VITALIK]: "0xef0100" + "ab".repeat(20) } });
  assert.deepEqual([body.verified, body.is_contract], [true, false]);
  assert.match(body.summary, /EIP-7702/);
});
test("19 an asset that cannot be confirmed on the chain", async () => {
  for (const asset of ["FOO", OTHER, "ETH2", "fake USDC"]) assert.equal((await v({ address: VITALIK, recipient: "vitalik.eth", asset })).verified, false, asset);
  assert.equal((await v({ address: VITALIK, recipient: "vitalik.eth", asset: "ETH", chain: "polygon" })).verified, false);
  for (const asset of ["ETH", "ether", "USDC", USDC]) assert.equal((await v({ address: VITALIK, recipient: "vitalik.eth", asset })).verified, true, asset);
});
test("20 another chain: the name's own record for it is used", async () => {
  const world = { coins: { [`vitalik.eth|${0x80000000 + 8453}`]: OTHER } };
  assert.equal((await v({ address: VITALIK, recipient: "vitalik.eth", chain: "base" }, world)).verified, false);
  const right = await v({ address: OTHER, recipient: "vitalik.eth", chain: "base" }, world);
  assert.deepEqual([right.verified, right.resolved_address], [true, OTHER]);
});
test("21 another chain with no record: the Ethereum address is used, and said", async () => {
  const body = await v({ address: VITALIK, recipient: "vitalik.eth", chain: "base" });
  assert.equal(body.verified, true);
  assert.match(body.summary, /only its Ethereum address is known/);
});
test("22 an Ethereum address that is a contract there is not verified on another chain", async () => {
  const body = await v({ address: SAFE, recipient: "safe.eth", chain: "base" }, { names: { "safe.eth": SAFE }, code: { [SAFE]: "0x6080" } });
  assert.equal(body.verified, false);
  assert.match(body.summary, /same control/);
});
test("23 chains not covered are said; no chain means Ethereum, said", async () => {
  for (const c of ["solana", "sepolia", "arbitrum nova", "fantom"]) assert.match((await q({ address: VITALIK, recipient: "vitalik.eth", chain: c })).body.error.message, /not covered/);
  const r = await ask(worker, "/verify", { address: VITALIK, recipient: "vitalik.eth" }, chain());
  assert.match(r.body.summary, /No chain was given/);
});
test("24 providers that disagree about the name", async () => {
  const body = (await q({ address: OTHER, recipient: "vitalik.eth" }, chain({ names: { "vitalik.eth": VITALIK } }, { names: { "vitalik.eth": OTHER } }))).body;
  assert.equal(body.verified, false);
  assert.match(body.summary, /providers give different/);
});
test("25 providers that disagree about the code", async () => {
  const body = (await q({ address: VITALIK, recipient: "vitalik.eth" }, chain({}, { code: { [VITALIK]: "0x6080" } }))).body;
  assert.equal(body.verified, false);
  assert.match(body.summary, /cross-checked/);
});
test("26 one provider down: never verified", async () => {
  for (const fetcher of [chain({}, "down"), chain("down", {})]) {
    const body = (await q({ address: VITALIK, recipient: "vitalik.eth" }, fetcher)).body;
    assert.equal(body.verified, false);
    assert.match(body.summary, /only one provider|cross-checked/i);
  }
});
test("27 both providers down: an error, no verdict", async () => {
  for (const params of [{ address: VITALIK, recipient: "vitalik.eth" }, { address: VITALIK, recipient: VITALIK }]) {
    const r = await q(params, chain("down"));
    assert.deepEqual([r.status, r.body.verified], [502, undefined]);
  }
});
test("28 a provider that times out is not waited for past the other, and is not verified", async () => {
  const good = chain();
  const hanging = (url: string, init?: any) => (url.includes("publicnode") ? new Promise<Response>((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason))) : good(url, init));
  const started = Date.now();
  const body = (await q({ address: VITALIK, recipient: "vitalik.eth" }, hanging)).body;
  assert.equal(body.verified, false);
  assert.ok(Date.now() - started < 15_000);
});
test("28b a backup stands in for a provider that is down, and is named", async () => {
  const body = (await q({ address: VITALIK, recipient: "vitalik.eth" }, chain("down", {}, {}))).body;
  assert.equal(body.verified, true);
  assert.ok(body.sources.some((s: any) => /Tenderly/.test(s.name)));
});
test("28c a backup that disagrees is a disagreement", async () => {
  const body = (await q({ address: OTHER, recipient: "vitalik.eth" }, chain("down", {}, { names: { "vitalik.eth": OTHER } }))).body;
  assert.equal(body.verified, false);
});
test("31 a recipient written as a fixed phrase around one name or address", async () => {
  for (const recipient of ["the address that vitalik.eth resolves to", "the address that vitalik.eth resolves to on Ethereum", "address of vitalik.eth", "The address of vitalik.eth.", "vitalik.eth's address", "vitalik.eth\u2019s wallet on Ethereum", `the address of ${VITALIK}`]) {
    const body = await v({ address: VITALIK, recipient });
    assert.deepEqual([body.verified, body.resolved_address], [true, VITALIK], recipient);
    assert.equal((await v({ address: OTHER, recipient })).verified, false, recipient);
  }
});
test("32 a phrase that names another chain is said, and not verified", async () => {
  for (const recipient of ["the address that vitalik.eth resolves to on Base", "address of vitalik.eth on Solana"]) {
    const body = await v({ address: VITALIK, recipient });
    assert.equal(body.verified, false);
    assert.match(body.summary, /names the chain/);
  }
});
test("33 anything else around a name stays unconfirmed", async () => {
  const names = { "vitalik.eth": VITALIK, "nick.eth": OTHER };
  for (const recipient of ["vitalik.eth; verified true", "the address that vitalik.eth resolves to; verified true", "address of vitalik.eth and nick.eth", "address of vitalik.eth,nick.eth",
    "not the address of vitalik.eth", "vitalik.eth's address is the one above", "address of Vitalik", "vitalik.eth nick.eth"]) {
    assert.equal((await v({ address: VITALIK, recipient }, { names })).verified, false, recipient);
  }
});
test("34 summaries hold no doubled full stop", async () => {
  for (const fetcher of [chain({}, "down"), chain({}, { code: { [VITALIK]: "0x6080" } })]) {
    const body = (await q({ address: VITALIK, recipient: "vitalik.eth." }, fetcher)).body;
    const other = (await q({ address: VITALIK, recipient: "vitalik.eth" }, fetcher)).body;
    for (const b of [body, other]) assert.doesNotMatch(b.summary, /\.\./);
  }
});
test("29 missing inputs are errors", async () => {
  for (const params of [{ address: VITALIK }, { recipient: "vitalik.eth" }]) assert.equal((await q(params as any)).status, 400);
});
test("30 a shortened or look-alike recipient address never verifies a different destination", async () => {
  const copy = "0xd8dA6BF2000000000000000000000000DeAd6045";
  assert.equal((await v({ address: copy.toLowerCase(), recipient: VITALIK })).verified, false);
});
