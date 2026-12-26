import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { formatUnits } from "../../../packages/chain/src/abi.ts";
import { CHAINS } from "../../../packages/chain/src/chains.ts";
import { both, commonBlock, compare, read, sources } from "../../../packages/chain/src/rpc.ts";
import { assetIn, FEEDS } from "./feeds.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const ETHEREUM = CHAINS.find((c) => c.key === "ethereum")!;
const NOT_AN_AUDIT = "An attestation is not an audit.";
const COVERED = FEEDS.map((f) => f.symbol).join(", ");
const LIMITS = [
  "A reserve figure is what a proof-of-reserve feed reports: an attestation by the parties named, not an audit, and not checked here against banks, vaults or wallets.",
  `Only assets with a feed on Chainlink's Ethereum list of 26 December 2026 get a figure: ${COVERED}.`,
  "The token supply given is the supply on Ethereum alone. A token issued on several chains has more, so the comparison does not prove that reserves cover all of it.",
  "A feed updates on its own schedule; its figure can be hours or days old, and the answer gives the time.",
];
const METHOD = "Reads latestRoundData() and decimals() from the asset's proof-of-reserve feed at one Ethereum block from two independent public providers and compares them; reads the token's totalSupply() on Ethereum at the same block. attested_reserve is the figure in millionths of the reserve's unit. No language model.";

const round = (hex: string) => {
  const words = hex.slice(2).match(/.{64}/g);
  if (!words || words.length < 5) return null;
  const value = BigInt("0x" + words[1]), updated = Number(BigInt("0x" + words[3]));
  return value > 0n && value < 1n << 200n && updated > 0 ? { id: BigInt("0x" + words[0]), value, updated } : null;
};

const grouped = (s: string) => {
  const [whole, part] = s.split(".");
  return whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (part ? "." + part.slice(0, 4).replace(/0+$/, "") : "").replace(/\.$/, "");
};

export const miner = createMiner<Env>({
  miner: "osuwon-reserve",
  version: "1.0.0",
  intent: "ASSET_RESERVE_ATTESTATION_GENERAL",
  path: "/reserve",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const asked = requireText(params, "asset", 300);
    const given = (params.block ?? "").trim().slice(0, 20) || /\bblock\s*#?\s*(\d{6,9})\b/i.exec(asked)?.[1];
    const inputs = { asset: asked, ...(given ? { block: given } : {}) };
    const nothing = (why: string) => ({
      inputs, method: METHOD, sources: [], limits: LIMITS,
      result: { answer: `No attested reserve is given: ${why}.`, attested_reserve: null, asset: null, unit: null, block: null, source: null, attestation_not_audit: NOT_AN_AUDIT },
    });
    const { feed, others, wrapper, without } = assetIn(asked);
    if (!feed) {
      if (without) return nothing(`there is no on-chain proof-of-reserve feed for ${without === "circle" ? "Circle's coins" : without.toUpperCase()} on the list read here; an issuer's own reports are not read. Assets with a feed: ${COVERED}`);
      // A custodian or an underlying asset can stand for several feeds: name them rather than pick one.
      if (/\bkinesis\b/i.test(asked)) return nothing("Kinesis has more than one feed: ask for KAU (gold), KAG (silver) or C1USD");
      const unit = /\b(bitcoin|btc)\b/i.test(asked) ? "BTC" : /\b(ether|ethereum|eth)\b/i.test(asked) ? "ETH" : null;
      if (unit) return nothing(`name the token. Tokens backed by ${unit} with a feed: ${FEEDS.filter((f) => f.unit === unit).map((f) => f.symbol).join(", ")}`);
      return nothing(`no asset with a proof-of-reserve feed is named in "${asked.slice(0, 120)}". Assets with a feed: ${COVERED}`);
    }

    let block: number | null;
    if (given) {
      block = /^\d{6,9}$/.test(given) ? Number(given) : null;
      if (block === null) return nothing("the block must be a block number");
      const head = await commonBlock(ETHEREUM, env.FETCHER);
      if (head !== null && block > head) return nothing(`block ${block} has not happened yet; the latest is ${head}`);
    } else {
      block = await commonBlock(ETHEREUM, env.FETCHER);
      if (block === null) throw upstreamError("neither provider answered for Ethereum just now");
    }
    const at = "0x" + block.toString(16);
    const either = async (to: string, data: string) => (await read<string>(ETHEREUM, 0, "eth_call", [{ to, data }, at], env.FETCHER)).value ?? (await read<string>(ETHEREUM, 1, "eth_call", [{ to, data }, at], env.FETCHER)).value;
    const [rounds, places, supply, tokenPlaces] = await Promise.all([
      both<string>(ETHEREUM, "eth_call", [{ to: feed.feed, data: "0xfeaf968c" }, at], env.FETCHER),
      either(feed.feed, "0x313ce567"),
      feed.token ? either(feed.token, "0x18160ddd") : null,
      feed.token ? either(feed.token, "0x313ce567") : null,
    ]);
    const hex = rounds[0]!.value ?? rounds[1]!.value;
    if (hex === null || places === null) {
      if (given) return nothing(`neither provider could read block ${block}; public nodes keep only recent blocks for some reads`);
      throw upstreamError("neither provider answered about the feed just now");
    }
    const latest = round(hex);
    if (!latest || places === "0x" || BigInt(places) > 36n) return nothing(`the ${feed.symbol} feed holds no figure at block ${block}`);
    const decimals = Number(BigInt(places)), scale = 10n ** BigInt(decimals);
    const micro = (latest.value * 1_000_000n + scale / 2n) / scale;
    const exact = formatUnits(latest.value, decimals);
    const seen = compare<string>(rounds.map((r) => (r.value && round(r.value) ? r : { ...r, value: null })), (a, b) => round(a)!.value === round(b)!.value, (v) => formatUnits(round(v)!.value, decimals));
    const updated = new Date(latest.updated * 1000).toISOString().slice(0, 19) + "Z";
    const ageHours = Math.round((Date.now() / 1000 - latest.updated) / 360) / 10;

    let onEthereum: string | null = null, coverage = "";
    if (supply && supply !== "0x" && tokenPlaces && tokenPlaces !== "0x") {
      onEthereum = formatUnits(BigInt(supply), Number(BigInt(tokenPlaces)));
      const ratio = Number(exact) / Number(onEthereum);
      if (Number.isFinite(ratio)) {
        coverage = ` ${feed.symbol} supply on Ethereum is ${grouped(onEthereum)}; the attested reserve is ${(ratio * 100).toFixed(2)}% of it. Supply on other chains is not counted, so this is not proof of full backing.`;
      }
    }
    const unit = feed.unit;
    const old = ageHours > 72 ? ` The feed has not updated for ${Math.floor(ageHours / 24)} days.` : "";
    const also = others.length ? ` You also named ${others.join(", ")}: ask for one at a time.` : "";
    const wraps = wrapper ? `${wrapper} wraps ${feed.symbol}; the figure is ${feed.symbol}'s. ` : "";
    return {
      inputs, method: METHOD, limits: LIMITS,
      sources: sources(ETHEREUM, new Date().toISOString().slice(0, 19) + "Z"),
      result: {
        answer: `${wraps}The attested reserve for ${feed.symbol} (${feed.name}) is ${grouped(exact)} ${unit}, by its Chainlink proof-of-reserve feed at Ethereum block ${block}, last updated ${updated}. ${NOT_AN_AUDIT}${coverage}${old}${also}${seen.agree === false ? ` ${seen.note}` : ""}`,
        attested_reserve: Number(micro),
        attested_reserve_units: exact,
        unit,
        asset: feed.symbol,
        asset_name: feed.name,
        issuer: feed.issuer,
        attested_from: feed.from,
        block: String(block),
        block_number: block,
        contract: feed.feed,
        round_id: latest.id.toString(),
        updated_at: updated,
        age_hours: ageHours,
        token_supply_ethereum: onEthereum,
        source: `Chainlink proof-of-reserve feed ${feed.feed} on Ethereum`,
        agree: seen.agree,
        attestation_not_audit: NOT_AN_AUDIT,
      },
    };
  },
});

export default { fetch: miner.fetch };
