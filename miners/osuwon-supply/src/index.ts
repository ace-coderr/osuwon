import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checksum, decodeText, formatUnits } from "../../../packages/chain/src/abi.ts";
import { chainOfToken, COVERED } from "../../../packages/chain/src/chains.ts";
import { both, commonBlock, compare, read, sources } from "../../../packages/chain/src/rpc.ts";
import { listed, listedByAddress, symbolIn, TOKENS } from "../../../packages/chain/src/tokens.ts";

/** Once one provider has answered, or the first one asked has not, the other has this long. */
const GRACE_MS = 1_500;

/** A chain's own coin asked about by itself: there is no contract whose supply could be read. */
const NATIVE = /^\s*(?:the\s+)?(eth|ether|bnb|pol|matic|avax)(?:\s*$|\s+(?:coin|native|on|total|supply)\b|\s*\()/i;

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

/** Where a proxy records the contract it hands its calls to: the EIP-1967 slot, and the older one of OpenZeppelin's first proxies. */
const PROXY_SLOTS = ["0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc", "0x7050c9e0f4ca769c69bd3a8ef740bc37934f8e2c036e5a723fd8ee048ed3f8c3"];
const LIMITS = [
  "Total supply is what the contract's totalSupply() reports, with its decimals applied. It counts tokens held by the issuer or sent to a burn address: it is not the circulating supply.",
  "It is for one contract on one chain. The same token on other chains is counted there, not here.",
  "Many contracts can use one symbol. A symbol is read only for our short list, one contract per symbol and chain; any other token needs its contract address.",
  "A proxy's supply is read at the proxy address, where the balances are kept.",
  `Chains read: ${COVERED}. Test networks are not read.`,
];

export const miner = createMiner<Env>({
  miner: "osuwon-supply",
  version: "1.0.0",
  intent: "TOKEN_TOTAL_SUPPLY_VERIFY_GENERAL",
  path: "/supply",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const asked = requireText(params, "token", 300);
    const where = chainOfToken(asked);
    const inputs = { token: asked };
    const method = "Reads totalSupply() from the token's contract at one block from two independent public providers and compares them; decimals, symbol and name are read from one of them. No language model.";
    const nothing = (why: string) => ({
      inputs, method, sources: [], limits: LIMITS,
      result: { answer: `No total supply is given: ${why}.`, total_supply: null, chain: where?.chain.name ?? null, chain_id: where?.chain.id ?? null, contract: null, symbol: null, agree: null },
    });
    if (!where) return nothing(`that chain is not read here. The chains are ${COVERED}`);
    const { chain, assumed } = where;

    const given = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/.exec(asked)?.[0];
    let contract: string, what: string;
    if (given) {
      contract = checksum(given);
      what = listedByAddress(chain.key, given)?.what ?? "the contract you gave; its symbol is not proof of who issued it";
    } else {
      const symbol = symbolIn(asked);
      const entry = symbol ? listed(chain.key, symbol) : null;
      if (!entry) {
        const elsewhere = symbol ? TOKENS.filter((t) => t.symbol === symbol).map((t) => t.chain) : [];
        const coin = symbol ? undefined : NATIVE.exec(asked)?.[1];
        if (coin) return nothing(`${coin.toUpperCase()} is the chain's own coin, not a token contract, so there is no totalSupply() to read it from`);
        return nothing(elsewhere.length ? `${symbol} is on our list for ${elsewhere.join(", ")} but not for ${chain.name}; give the contract address` : `no token on our list is named in "${asked}"; give the contract address and the chain`);
      }
      ({ address: contract, what } = entry);
    }

    const block = await commonBlock(chain, env.FETCHER, GRACE_MS);
    if (block === null) throw upstreamError(`neither provider answered for ${chain.name} just now`);
    const at = "0x" + block.toString(16);
    // The supply is read from both providers and compared. The rest describes the contract: one provider, the other if it fails.
    const either = (method: string, params: unknown[]) => new Promise<string | null>((done) => {
      let left = 2, asked = false;
      const take = (value: string | null) => {
        if (value === null && --left > 0) return other();
        clearTimeout(timer);
        done(value);
      };
      const other = () => {
        if (asked) return;
        asked = true;
        clearTimeout(timer);
        void read<string>(chain, 1, method, params, env.FETCHER).then((r) => take(r.value));
      };
      const timer = setTimeout(other, GRACE_MS);
      void read<string>(chain, 0, method, params, env.FETCHER).then((r) => take(r.value));
    });
    const call = (data: string) => either("eth_call", [{ to: contract, data }, at]);
    const [supply, places, symbol, name, ...slots] = await Promise.all([
      both<string>(chain, "eth_call", [{ to: contract, data: "0x18160ddd" }, at], env.FETCHER, GRACE_MS),
      call("0x313ce567"), call("0x95d89b41"), call("0x06fdde03"),
      ...PROXY_SLOTS.map((slot) => either("eth_getStorageAt", [contract, slot, at])),
    ]);
    const total = supply[0]!.value ?? supply[1]!.value;
    if (places === null || total === null) throw upstreamError(`neither provider answered about ${contract} on ${chain.name}`);
    if (places === "0x" || total === "0x" || BigInt(places) > 36n) return nothing(`${contract} is not a token contract on ${chain.name}`);
    const show = (v: string) => formatUnits(BigInt(v), Number(BigInt(places)));
    const seen = compare<string>(supply.map((r) => (r.value === "0x" ? { ...r, value: null } : r)), (a, b) => BigInt(a) === BigInt(b), show);
    const exact = show(seen.value ?? total), asOf = new Date().toISOString().slice(0, 19) + "Z";
    const ticker = (symbol && decodeText(symbol)) || "tokens", title = name ? decodeText(name) : null;
    const behind = slots.find((v) => v && !/^0x0*$/.test(v));
    const implementation = behind ? checksum("0x" + behind.slice(-40)) : null;
    return {
      inputs, method, sources: sources(chain, asOf), limits: LIMITS,
      result: {
        answer: `The total supply of ${ticker} on ${chain.name}${assumed ? " (no chain was named)" : ""} is ${exact} tokens at block ${block}, for contract ${contract}. ${seen.note}`,
        total_supply: Number(exact),
        total_supply_exact: exact,
        symbol: ticker,
        name: title,
        decimals: Number(BigInt(places)),
        chain: chain.name,
        chain_id: chain.id,
        contract,
        contract_note: what,
        proxy_implementation: implementation,
        block_number: block,
        agree: seen.agree,
        as_of: asOf,
      },
    };
  },
});

export default { fetch: miner.fetch };
