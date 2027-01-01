// The comparison, and what a wallet's history says. No network here.
import { checksum } from "../../../packages/chain/src/abi.ts";
import type { Chain } from "../../../packages/chain/src/chains.ts";
import { listedByAddress } from "../../../packages/chain/src/tokens.ts";

export interface Match {
  /** Characters after 0x that are the same from the start, and from the end. */
  prefix: number;
  suffix: number;
  differ: number;
  /** "16,777,216": how many random addresses it takes to match this well by chance. */
  odds: string;
}

/** Both addresses in lower case. */
export function compareAddresses(a: string, b: string): Match {
  const x = a.slice(2), y = b.slice(2);
  let prefix = 0, suffix = 0, differ = 0;
  while (prefix < 40 && x[prefix] === y[prefix]) prefix++;
  while (suffix < 40 - prefix && x[39 - suffix] === y[39 - suffix]) suffix++;
  for (let i = 0; i < 40; i++) if (x[i] !== y[i]) differ++;
  return { prefix, suffix, differ, odds: (16n ** BigInt(prefix + suffix)).toLocaleString("en-US") };
}

/** The least shared at each end, or else the least in all, however split. SPEC.md gives the odds behind both. */
export const EACH_END = 3;
export const IN_ALL = 8;

export const resembles = (m: Match) => m.differ > 0 && ((m.prefix >= EACH_END && m.suffix >= EACH_END) || m.prefix + m.suffix >= IN_ALL);

export interface Transfer {
  from: string;
  to: string;
  /** In the smallest unit. */
  value: bigint;
  /** Seconds since 1970. */
  time: number;
  /** The token contract, or null for the chain's own coin. */
  token: string | null;
}

/** Under this a received transfer says nothing about who the sender is: poisoners send such amounts. */
const DUST_COIN = 10n ** 14n;
const DOLLARS = new Set(["USDC", "USDT", "DAI", "PYUSD", "USDC.e", "USDbC"]);

type Kind = "zero" | "dust" | "real" | "unlisted";

function kindOf(t: Transfer, chain: Chain): Kind {
  if (t.value === 0n) return "zero";
  if (t.token === null) return t.value < DUST_COIN ? "dust" : "real";
  const entry = listedByAddress(chain.key, t.token);
  // Anyone can make a token that says it moved from your wallet. Only the listed contracts are believed.
  if (!entry) return "unlisted";
  const six = entry.symbol === "USDC" || entry.symbol === "USDT" || entry.symbol === "PYUSD" || entry.symbol === "USDC.e" || entry.symbol === "USDbC";
  // The Binance-Peg stablecoins have 18 decimals.
  const decimals = six && chain.key !== "bsc" ? 6n : 18n;
  return DOLLARS.has(entry.symbol) && t.value < 10n ** decimals ? "dust" : "real";
}

export interface Seen {
  signals: string[];
  /** The wallet has sent value to the address. */
  paid: boolean;
  /** The address is in the history only as a receiver of zero-value transfers made in the wallet's name. */
  planted: boolean;
  imitates: { address: string; match: Match; how: string } | null;
}

const day = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);

/** `address` and `wallet` in lower case. `whole`: nothing of the history was cut off or unread. */
export function judgeHistory(address: string, wallet: string, transfers: readonly Transfer[], chain: Chain, whole = true): Seen {
  /** When each counterparty was first genuinely dealt with, and whether the wallet paid it. */
  const genuine = new Map<string, { since: number; paid: boolean }>();
  let first = Infinity, zero = 0, dust = 0, unlisted = 0, forged = 0;
  for (const t of transfers) {
    const out = t.from === wallet, other = out ? t.to : t.from;
    if (!other || other === wallet || (!out && t.to !== wallet)) continue;
    const kind = kindOf(t, chain);
    if (other === address) {
      first = Math.min(first, t.time);
      if (kind === "zero") zero++;
      // A listed token moving nothing "from" the wallet is what a planted transfer looks like.
      if (kind === "zero" && out && t.token && listedByAddress(chain.key, t.token)) forged++;
      if (kind === "dust") dust++;
      if (kind === "unlisted") unlisted++;
    }
    if (kind !== "real") continue;
    const known = genuine.get(other);
    genuine.set(other, { since: Math.min(known?.since ?? Infinity, t.time), paid: out || Boolean(known?.paid) });
  }

  const signals: string[] = [];
  if (zero) signals.push(`${zero} zero-value transfer${zero > 1 ? "s" : ""} between the wallet and this address: a usual way to plant a look-alike in a history. Zero-value transfers can be sent in your name without your key.`);
  if (dust) signals.push(`${dust} dust-sized transfer${dust > 1 ? "s" : ""} between the wallet and this address.`);
  if (unlisted) signals.push(`${unlisted} transfer${unlisted > 1 ? "s" : ""} of a token not on our list between the wallet and this address. Such a token can report transfers that never happened.`);
  const paid = Boolean(genuine.get(address)?.paid);
  if (address === wallet) return { signals: [...signals, "The address given is the wallet's own."], paid: true, planted: false, imitates: null };

  const own = genuine.get(address);
  let best: Seen["imitates"] = null, bestLength = -1;
  for (const [other, known] of [...genuine, [wallet, { since: 0, paid: true }] as const]) {
    const match = compareAddresses(address, other);
    if (!resembles(match)) continue;
    // Where both were really dealt with, the one seen first is the original and the later one the copy. In a history
    // that is cut off, which came first cannot be told, so neither is cleared.
    if (own && whole && known.since > Math.min(own.since, first)) {
      signals.push(`A look-alike of this address, ${checksum(other)}, appears later in the history (${day(known.since)}). Make sure you copy the right one.`);
      continue;
    }
    if (match.prefix + match.suffix > bestLength) {
      bestLength = match.prefix + match.suffix;
      const unsure = own && !whole ? "; the history read is not whole, so which of the two came first is not certain" : "";
      best = { address: checksum(other), match, how: other === wallet ? "the wallet's own address" : `an address this wallet ${known.paid ? "has paid" : "has received money from"} (first on ${day(known.since)})${unsure}` };
    }
  }
  return { signals, paid, planted: forged > 0 && !own, imitates: best };
}
