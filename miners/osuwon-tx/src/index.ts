import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checksum, formatUnits, isAddress } from "../../../packages/chain/src/abi.ts";
import { COVERED, findChain, type Chain } from "../../../packages/chain/src/chains.ts";
import { memo, PROVIDERS, read, sources } from "../../../packages/chain/src/rpc.ts";
import { best, hashFrom, seen, type Seen } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const LIMITS = [
  "Read from two public providers. A very old transaction may be held by only one of them, and then the answer says so.",
  "Confirmed means included in a block and not reverted; it is not a statement about finality. A transaction in a very new block can still be dropped.",
  "value_eth is the chain's own coin sent with the transaction (BNB, POL or AVAX on those chains). Token transfers made inside it are not listed.",
  "Pending transactions are seen only if a provider holds them; an unknown hash and a transaction not yet passed on look alike.",
  `Chains read: ${COVERED}. Test networks are not read.`,
];

async function account(chain: Chain, at: number, hash: string, fetcher?: Fetcher): Promise<{ provider: string; value: Seen | null }> {
  // Some of a provider's machines keep no old history and say at once that there is no such thing; asked again, another answers.
  const ask = async (method: string) => {
    const first = await read<any>(chain, at, method, [hash], fetcher);
    if (first.value !== null || first.error !== undefined) return first;
    const second = await read<any>(chain, at, method, [hash], fetcher);
    return second.error === undefined ? second : first;
  };
  const [tx, receipt] = await Promise.all([ask("eth_getTransactionByHash"), ask("eth_getTransactionReceipt")]);
  const failed = tx.error !== undefined || (tx.value && receipt.error !== undefined);
  return { provider: PROVIDERS[at]!.name, value: failed ? null : seen(tx.value, receipt.value) };
}

const address = (a: string | null) => (a && isAddress(a) ? checksum(a) : a);

export const miner = createMiner<Env>({
  miner: "osuwon-tx",
  version: "1.0.0",
  intent: "ONCHAIN_TX_LOOKUP_GENERAL",
  path: "/tx",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const asked = requireText(params, "tx_hash", 200).trim();
    const found = hashFrom(asked);
    const hash = found ?? asked;
    const chainText = requireText(params, "chain", 100);
    const chain = findChain(chainText);
    const inputs = { tx_hash: asked, chain: chainText };
    const method = "Asks two independent public providers for the transaction and its receipt, and compares what they say. No language model.";
    const blank = { from: null, to: null, block_number: null, value_eth: null, native_symbol: chain?.symbol ?? null };
    const nothing = (why: string) => ({ inputs, method, sources: [], limits: LIMITS, result: { answer: `No transaction status is given: ${why}.`, tx_hash: hash, status: null, ...blank, chain: chain?.name ?? chainText, chain_id: chain?.id ?? null, agree: null } });
    if (!chain) return nothing(`"${chainText}" is not a chain read here. The chains are ${COVERED}`);
    if (!found) return nothing("a transaction hash is 0x followed by 64 hexadecimal characters");

    const accounts = await memo(`tx:${chain.key}:${hash.toLowerCase()}`, 600_000, () => Promise.all([account(chain, 0, hash, env.FETCHER), account(chain, 1, hash, env.FETCHER)]), (a) => a.every((x) => x.value?.status === "confirmed" || x.value?.status === "reverted"));
    const answered = accounts.filter((a) => a.value !== null) as { provider: string; value: Seen }[];
    if (!answered.length) throw upstreamError(`neither provider answered for ${chain.name} just now`);
    const given = best(answered.map((a) => a.value));
    const same = answered.length === 2 && answered[0]!.value.status === answered[1]!.value.status && answered[0]!.value.block === answered[1]!.value.block;
    const agree = answered.length === 2 ? same : null;
    const holder = answered.find((a) => a.value === given)!.provider;
    const note =
      answered.length === 1 ? `Only ${holder} answered.`
      : same ? `${answered[0]!.provider} and ${answered[1]!.provider} agree.`
      : `The providers differ: ${answered.map((a) => `${a.provider} says ${a.value.status === null ? "found, without its receipt" : a.value.status.replace("_", " ")}`).join("; ")}.`;
    const value = given.value === null ? null : formatUnits(given.value, 18);
    const money = value === null ? "" : ` of ${value} ${chain.symbol}`;
    const parties = given.from ? ` from ${address(given.from)} to ${address(given.to) ?? "a new contract"}` : "";
    const sentence =
      given.status === "not_found" ? `No transaction with this hash is known on ${chain.name}.`
      : given.status === "pending" ? `The transaction${money}${parties} on ${chain.name} is pending, not yet in a block.`
      : given.status === null ? `The transaction${money}${parties} is in block ${given.block} on ${chain.name}, but no receipt was served, so whether it succeeded is not said.`
      : `The transaction${money}${parties} was ${given.status === "confirmed" ? "confirmed" : "reverted (it failed)"} in block ${given.block} on ${chain.name}.`;
    const flag = given.noFlag ? " A block this old records no success flag; it is given as confirmed because it was included." : "";
    return {
      inputs, method, sources: sources(chain, new Date().toISOString().slice(0, 19) + "Z"), limits: LIMITS,
      result: {
        answer: `${sentence} ${note}${flag}`,
        tx_hash: hash,
        status: given.status,
        from: address(given.from),
        to: address(given.to),
        block_number: given.block,
        value_eth: value === null ? null : Number(value),
        value_exact: value,
        native_symbol: chain.symbol,
        chain: chain.name,
        chain_id: chain.id,
        agree,
      },
    };
  },
});

export default { fetch: miner.fetch };
