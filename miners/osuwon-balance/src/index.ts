import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checksum, checksumOk, decodeText, formatUnits, isAddress, namehash, word } from "../../../packages/chain/src/abi.ts";
import { CHAINS, COVERED, findChain, type Chain } from "../../../packages/chain/src/chains.ts";
import { both, commonBlock, compare, memo, sources } from "../../../packages/chain/src/rpc.ts";
import { listed, listedByAddress, symbolIn } from "../../../packages/chain/src/tokens.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const ENS_REGISTRY = "0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e";
/** How long the second provider has once the first has answered. */
const GRACE_MS = 2_000;
const LIMITS = [
  "The balance at the block given, read from two public providers. It can change with the next block.",
  "A token symbol is read only for the tokens on our short list, one contract per symbol and chain. Any other token is read by its contract address.",
  "ENS names are resolved on Ethereum mainnet, for plain ASCII names with a resolver on chain. Names kept off chain are not resolved.",
  `Chains read: ${COVERED}. Test networks are not read.`,
  "Balances of staking, lending or vesting contracts held on someone's behalf are not included.",
];

async function firstOf(chain: Chain, to: string, data: string, fetcher?: Fetcher, block = "latest"): Promise<string | null> {
  const [a, b] = await both<string>(chain, "eth_call", [{ to, data }, block], fetcher, GRACE_MS);
  return a!.value ?? b!.value;
}

/** The address an ENS name points to now, or null when it points nowhere we can read. */
export async function resolveName(name: string, fetcher?: Fetcher): Promise<string | null> {
  const mainnet = CHAINS.find((c) => c.key === "ethereum")!;
  const node = namehash(name).slice(2);
  const resolver = await firstOf(mainnet, ENS_REGISTRY, "0x0178b8bf" + node, fetcher);
  if (!resolver || /^0x0*$/.test(resolver)) return null;
  const found = await firstOf(mainnet, "0x" + resolver.slice(-40), "0x3b3b57de" + node, fetcher);
  return found && found.length >= 66 && !/^0x0*$/.test(found) ? checksum("0x" + found.slice(-40)) : null;
}

type Token = { address: string | null; symbol: string; decimals: number; what: string };

/** The coin or token asked for, or why it cannot be read. */
async function tokenFor(chain: Chain, asked: string, fetcher?: Fetcher): Promise<Token | string> {
  const t = asked.trim();
  const native = { address: null, symbol: chain.symbol, decimals: 18, what: `${chain.name}'s native coin` };
  if (!t || /^(native|coin|gas)( coin| token)?$/i.test(t) || t.toUpperCase() === chain.symbol || (chain.symbol === "POL" && t.toUpperCase() === "MATIC")) return native;
  let address: string;
  let what: string;
  if (isAddress(t)) {
    address = checksum(t);
    what = listedByAddress(chain.key, t)?.what ?? "the contract you gave; its symbol is not proof of who issued it";
  } else {
    const symbol = symbolIn(t);
    const entry = symbol ? listed(chain.key, symbol) : null;
    if (!entry) return `"${t}" is not a token on our list for ${chain.name}; give its contract address`;
    ({ address, what } = entry);
  }
  const [decimals, symbol] = await memo(`token:${chain.key}:${address}`, 3_600_000, () => Promise.all([firstOf(chain, address, "0x313ce567", fetcher), firstOf(chain, address, "0x95d89b41", fetcher)]), (r) => r.every(Boolean));
  if (decimals === null) throw upstreamError(`neither provider answered about ${address} on ${chain.name}`);
  if (decimals === "0x" || BigInt(decimals) > 36n) return `${address} is not a token contract on ${chain.name}`;
  return { address, symbol: (symbol && decodeText(symbol)) || "tokens", decimals: Number(BigInt(decimals)), what };
}

export const miner = createMiner<Env>({
  miner: "osuwon-balance",
  version: "1.0.0",
  intent: "WALLET_BALANCE_CHECK_GENERAL",
  path: "/balance",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const wanted = requireText(params, "address", 120).trim();
    const chainText = requireText(params, "chain", 100);
    const tokenText = (params.token ?? "").slice(0, 100);
    const chain = findChain(chainText);
    const inputs = { address: wanted, chain: chainText, ...(tokenText && { token: tokenText }) };
    const method = "Reads eth_getBalance, or the token's balanceOf, at one block from two independent public providers. No language model.";
    const nothing = (why: string, date: string) => ({
      inputs, method, sources: chain ? sources(chain, date) : [], limits: LIMITS,
      result: { answer: `No balance is given: ${why}.`, address: null, chain: chain?.name ?? chainText, chain_id: chain?.id ?? null, balance: null, token_symbol: null, as_of: date, agree: null },
    });
    const now = () => new Date().toISOString().slice(0, 19) + "Z";
    if (!chain) return nothing(`"${chainText}" is not a chain read here. The chains are ${COVERED}`, now());

    let address: string, name: string | null = null;
    if (isAddress(wanted)) {
      if (!checksumOk(wanted)) return nothing("the capital letters of this address do not match its checksum, so a character may be wrong", now());
      address = checksum(wanted);
    } else if (/^[a-z0-9_-]+(\.[a-z0-9_-]+)*\.eth$/i.test(wanted)) {
      const found = await resolveName(wanted, env.FETCHER);
      if (!found) return nothing(`the ENS name ${wanted} does not resolve to an address on chain`, now());
      [address, name] = [found, wanted.toLowerCase()];
    } else return nothing(`"${wanted}" is neither a 0x address nor a .eth name`, now());

    const token = await tokenFor(chain, tokenText, env.FETCHER);
    if (typeof token === "string") return nothing(token, now());
    const block = await commonBlock(chain, env.FETCHER, GRACE_MS);
    if (block === null) throw upstreamError(`neither provider answered for ${chain.name} just now`);
    const at = "0x" + block.toString(16);
    const readings = token.address === null
      ? await both<string>(chain, "eth_getBalance", [address, at], env.FETCHER, GRACE_MS)
      : await both<string>(chain, "eth_call", [{ to: token.address, data: "0x70a08231" + word(address) }, at], env.FETCHER, GRACE_MS);
    const usable = readings.map((r) => (r.value === "0x" ? { ...r, value: null, error: "no answer from the contract" } : r));
    const show = (v: string) => formatUnits(BigInt(v), token.decimals);
    const seen = compare<string>(usable, (a, b) => BigInt(a) === BigInt(b), show);
    if (seen.value === null) throw upstreamError(`neither provider gave the balance at block ${block} on ${chain.name}`);
    const exact = show(seen.value), asOf = now();
    return {
      inputs, method, sources: sources(chain, asOf), limits: LIMITS,
      result: {
        answer: `${name ? `${name} (${address})` : address} holds ${exact} ${token.symbol} on ${chain.name} at block ${block}. ${seen.note}`,
        address,
        ens_name: name,
        chain: chain.name,
        chain_id: chain.id,
        balance: Number(exact),
        balance_exact: exact,
        token_symbol: token.symbol,
        token_contract: token.address,
        token_note: token.what,
        block_number: block,
        agree: seen.agree,
        as_of: asOf,
      },
    };
  },
});

export default { fetch: miner.fetch };
