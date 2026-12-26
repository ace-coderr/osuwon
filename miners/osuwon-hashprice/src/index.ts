import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { compare, memo, type Reading } from "../../../packages/chain/src/rpc.ts";
import { BLOCKS_PER_DAY, hashprice, hashrate, heightFrom, subsidy } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-hashprice/1.0 github.com/ace-coderr/osuwon";
const MEMPOOL = "https://mempool.space/api";
const BLOCKSTREAM = "https://blockstream.info/api";
export const FORMULA = `hashprice (sats per PH/s per day) = (subsidy + fees of that block, in sats) × ${BLOCKS_PER_DAY} ÷ (difficulty × 2^32 ÷ 600 ÷ 10^15)`;
const LIMITS = [
  `Formula: ${FORMULA}.`,
  "It is the expected earning at that block's difficulty, not what any miner was paid. Pool fees, electricity and hardware are not counted.",
  "The fees are those of the one block asked for, which vary a great deal from block to block; the figure without fees is given beside it. Sites that average fees over a day or longer give other numbers.",
  "No US dollar figure is given: no price feed is read.",
];

interface Block {
  hash: string;
  time: number;
  difficulty: number;
  reward: number;
}

/** Null when the source says there is no such block. */
async function get(url: string, env: Env, keep = 86_400): Promise<string | null> {
  const res = await safeFetch(url, { allow: ["mempool.space", "blockstream.info"], timeoutMs: 6_000, maxBytes: 200_000, cacheTtl: keep, headers: { "user-agent": AGENT }, fetcher: env.FETCHER });
  if (res.status === 404) return null;
  if (res.status !== 200) throw upstreamError(`${new URL(url).hostname} answered ${res.status}`);
  return res.text;
}

async function fromMempool(height: number, env: Env): Promise<Block | null> {
  const hash = await get(`${MEMPOOL}/block-height/${height}`, env);
  if (hash === null) return null;
  const b = JSON.parse((await get(`${MEMPOOL}/v1/block/${hash}`, env)) ?? "null");
  if (!(b?.difficulty > 0 && b?.extras?.reward >= 0)) throw upstreamError("mempool.space gave a block without its difficulty or reward");
  return { hash, time: b.timestamp, difficulty: b.difficulty, reward: b.extras.reward };
}

/** Blockstream gives no reward with a block, so it is added up from the outputs of the block's first transaction, the coinbase. */
async function fromBlockstream(height: number, env: Env): Promise<Block | null> {
  const hash = await get(`${BLOCKSTREAM}/block-height/${height}`, env);
  if (hash === null) return null;
  const [block, txid] = await Promise.all([get(`${BLOCKSTREAM}/block/${hash}`, env), get(`${BLOCKSTREAM}/block/${hash}/txid/0`, env)]);
  const tx = JSON.parse((await get(`${BLOCKSTREAM}/tx/${txid}`, env)) ?? "null");
  const b = JSON.parse(block ?? "null");
  if (!(b?.difficulty > 0 && Array.isArray(tx?.vout))) throw upstreamError("blockstream.info gave a block without its difficulty or coinbase");
  return { hash, time: b.timestamp, difficulty: b.difficulty, reward: tx.vout.reduce((t: number, o: { value: number }) => t + o.value, 0) };
}

async function reading(provider: string, work: () => Promise<Block | null>): Promise<Reading<Block> & { missing?: boolean }> {
  try {
    const value = await work();
    return { provider, value, ...(value === null && { missing: true }) };
  } catch (error) {
    return { provider, value: null, error: (error as Error).message };
  }
}

const figure = (x: number) => Number(x.toPrecision(12));

export const miner = createMiner<Env>({
  miner: "osuwon-hashprice",
  version: "1.0.0",
  intent: "MINING_HASHPRICE_VERIFY_GENERAL",
  path: "/hashprice",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["mempool.space", "blockstream.info"], formula: FORMULA }),
  async answer(params, env) {
    const asked = requireText(params, "block_height", 200);
    const height = heightFrom(asked);
    const inputs = { block_height: asked };
    const method = `Reads the block's difficulty and reward from mempool.space and from Blockstream and applies one formula: ${FORMULA}. No language model.`;
    const nothing = (why: string) => ({ inputs, method, sources: [], limits: LIMITS, result: { answer: `No hashprice is given: ${why}.`, hashprice_sats_per_ph_day: null, block_height: height, hashrate_eh_s: null, hashprice_usd_per_ph_day: null, agree: null } });
    if (height === null) return nothing(`"${asked}" is not a block height, a whole number from 0`);

    const readings = await memo(`hp:${height}`, 3_600_000, () => Promise.all([reading("mempool.space", () => fromMempool(height, env)), reading("Blockstream", () => fromBlockstream(height, env))]), (r) => r.every((x) => x.value !== null));
    if (readings.every((r) => r.missing)) {
      const tip = await get(`${MEMPOOL}/blocks/tip/height`, env, 60).catch(() => null);
      return nothing(`block ${height} has not been mined yet${tip ? ` (the newest block is ${tip})` : ""}`);
    }
    const seen = compare<Block>(readings, (a, b) => a.hash === b.hash && a.reward === b.reward, (b) => `a reward of ${b.reward} sats in block ${b.hash.slice(0, 16)}…`);
    if (!seen.value) throw upstreamError(`neither mempool.space nor Blockstream gave block ${height} just now`);
    const block = seen.value;
    const price = figure(hashprice(block.reward, block.difficulty));
    const fees = block.reward - subsidy(height);
    const time = new Date(block.time * 1000).toISOString().slice(0, 19) + "Z";
    return {
      inputs, method, limits: LIMITS,
      sources: [
        { name: "mempool.space API", url: `https://mempool.space/block/${block.hash}`, date: time, licence: "public API, used within its terms" },
        { name: "Blockstream Explorer API", url: `https://blockstream.info/block/${block.hash}`, date: time, licence: "public API, used within its terms" },
      ],
      result: {
        answer: `Bitcoin's hashprice at block ${height} was ${price} satoshis per PH/s per day (block reward ${block.reward} sats, difficulty ${figure(block.difficulty)}). ${seen.note}`,
        hashprice_sats_per_ph_day: price,
        hashprice_usd_per_ph_day: null,
        block_height: height,
        hashrate_eh_s: figure(hashrate(block.difficulty) / 1e18),
        difficulty: block.difficulty,
        reward_sats: block.reward,
        subsidy_sats: subsidy(height),
        fees_sats: fees,
        hashprice_sats_subsidy_only: figure(hashprice(subsidy(height), block.difficulty)),
        block_hash: block.hash,
        block_time: time,
        agree: seen.agree,
      },
    };
  },
});

export default { fetch: miner.fetch };
