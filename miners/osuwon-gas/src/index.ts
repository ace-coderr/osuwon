import { requireText } from "../../../packages/core/src/input.ts";
import { upstreamError } from "../../../packages/core/src/errors.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { COVERED, findChain, type Chain } from "../../../packages/chain/src/chains.ts";
import { compare, memo, read, sources } from "../../../packages/chain/src/rpc.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

/** Gas suggestions move from block to block; further apart than this and the two providers are said to disagree. */
export const AGREE_WITHIN = 0.25;
const KEEP_MS = 10_000;

interface Price {
  gwei: number;
  baseGwei: number | null;
  block: number;
}

const gwei = (hex: string) => Number(BigInt(hex)) / 1e9;
const round = (x: number) => Number(x.toPrecision(9));

async function priceFrom(chain: Chain, at: number, fetcher?: Fetcher) {
  const [price, head] = await Promise.all([read<string>(chain, at, "eth_gasPrice", [], fetcher), read<any>(chain, at, "eth_getBlockByNumber", ["latest", false], fetcher)]);
  if (price.value === null || !head.value) return { provider: price.provider, value: null, error: price.error ?? head.error };
  return { provider: price.provider, value: { gwei: gwei(price.value), baseGwei: head.value.baseFeePerGas ? gwei(head.value.baseFeePerGas) : null, block: Number(BigInt(head.value.number)) } satisfies Price };
}

const LIMITS = [
  "The gas price is what the node suggests for a transaction now (eth_gasPrice): the last block's base fee and a tip. A wallet may choose a higher tip to be included sooner.",
  "It changes with every block; the figure belongs to the block and time given.",
  "On Base, OP Mainnet and Arbitrum a transaction also pays for posting its data to Ethereum, which this price does not include.",
  `Chains read: ${COVERED}. Test networks are not read.`,
  "No US dollar figure is given: no price feed is read.",
];

export const miner = createMiner<Env>({
  miner: "osuwon-gas",
  version: "1.0.0",
  intent: "GAS_PRICE_GENERAL",
  path: "/gas",
  maxBodyBytes: 2_000,
  perMinute: 60,
  deadlineMs: 13_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const asked = requireText(params, "chain", 200);
    const chain = findChain(asked);
    const inputs = { chain: asked };
    const method = "Reads eth_gasPrice and the latest block's base fee from two independent public providers. No language model.";
    if (!chain) {
      return { inputs, method, sources: [], limits: LIMITS, result: { answer: `No gas price is given for "${asked}": the chains read here are ${COVERED}.`, chain: asked, chain_id: null, gas_price_gwei: null, transfer_fee_usd: null, as_of: null, agree: null } };
    }
    const readings = await memo(`gas:${chain.key}`, KEEP_MS, () => Promise.all([priceFrom(chain, 0, env.FETCHER), priceFrom(chain, 1, env.FETCHER)]), (r) => r.every((x) => x.value !== null));
    const seen = compare<Price>(readings, (a, b) => Math.abs(a.gwei - b.gwei) <= AGREE_WITHIN * Math.max(a.gwei, b.gwei), (p) => `${round(p.gwei)} gwei`);
    if (!seen.value) throw upstreamError(`neither provider gave a gas price for ${chain.name} just now`);
    const price = round(seen.value.gwei), asOf = new Date().toISOString().slice(0, 19) + "Z";
    return {
      inputs, method, sources: sources(chain, asOf), limits: LIMITS,
      result: {
        answer: `The gas price on ${chain.name} is ${price} gwei (block ${seen.value.block}, read ${asOf}). ${seen.note}`,
        chain: chain.name,
        chain_id: chain.id,
        gas_price_gwei: price,
        base_fee_gwei: seen.value.baseGwei === null ? null : round(seen.value.baseGwei),
        block_number: seen.value.block,
        transfer_fee_native: round((price * 21_000) / 1e9),
        transfer_fee_usd: null,
        native_symbol: chain.symbol,
        providers: readings.map((r) => ({ name: r.provider, gas_price_gwei: r.value ? round(r.value.gwei) : null })),
        agree: seen.agree,
        as_of: asOf,
      },
    };
  },
});

export default { fetch: miner.fetch };
