// ENS names read through the ENS Universal Resolver on Ethereum, the entry point ENS asks clients to use, at a stated
// block from both providers. Off-chain lookups (CCIP-Read) are not followed: such a name is reported as not resolvable.
import type { Fetcher } from "../../core/src/safefetch.ts";
import { checksum, namehash } from "./abi.ts";
import { CHAINS, type Chain } from "./chains.ts";
import { reverted, twice } from "./quorum.ts";

const UNIVERSAL_RESOLVER = "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe";
const mainnet = () => CHAINS.find((c) => c.key === "ethereum")!;

export type Name =
  | { name: string }
  /** Looks like a name, but is not one that is read here. */
  | { refused: string };

/**
 * The normalised name, null when the text is not shaped like a name at all. Only ASCII is read: for ASCII, ENS
 * normalisation (ENSIP-15) is lower-casing plus the label rules below. Other scripts hold letters that look like Latin
 * ones, so they are refused rather than guessed at.
 */
export function ensName(text: string): Name | null {
  const t = text.trim().replace(/^["'`]+|["'`]+$/g, "");
  // A shortened address ("0xd8dA...6045") has dots too, and is not a name.
  if (!t.includes(".") || /\s/.test(t) || /^0x[0-9a-f]*(\.{2,}|$)/i.test(t)) return null;
  if (/[^\x21-\x7e]/.test(t)) return { refused: "it holds letters or marks that are not plain ASCII, which can look like Latin letters; only ASCII names are read here" };
  const name = t.toLowerCase();
  const labels = name.split(".");
  if (name.length > 255 || labels.some((l) => !l || l.length > 63)) return { refused: "it has an empty or over-long part" };
  if (labels.some((l) => !/^_*[a-z0-9-]*$/.test(l))) return { refused: "it holds a character an ENS name may not have" };
  if (labels.some((l) => l.slice(2, 4) === "--")) return { refused: "it has a part with -- in the third and fourth places, which ENS does not allow" };
  return { name };
}

const hex = (n: number | bigint) => n.toString(16).padStart(64, "0");
const bytesArg = (data: string) => hex(data.length / 2) + data.padEnd(Math.ceil(data.length / 64) * 64, "0");

function wireName(name: string): string {
  const out = name.split(".").map((l) => l.length.toString(16).padStart(2, "0") + [...new TextEncoder().encode(l)].map((b) => b.toString(16).padStart(2, "0")).join("")).join("");
  return out + "00";
}

/** `resolve(name, call)` on the Universal Resolver. */
export function resolveCall(name: string, inner: string): string {
  const first = bytesArg(wireName(name));
  return "0x9061b923" + hex(64) + hex(64 + first.length / 2) + first + bytesArg(inner.slice(2));
}

/** The bytes the resolver returned, without the outer wrapping. Null when the shape is not the one expected. */
function unwrap(answer: string): string | null {
  const body = answer.slice(2);
  const at = Number(BigInt("0x" + (body.slice(0, 64) || "0"))) * 2;
  const length = Number(BigInt("0x" + (body.slice(at, at + 64) || "0"))) * 2;
  return at >= 128 && body.length >= at + 64 + length ? body.slice(at + 64, at + 64 + length) : null;
}

/** The address in a resolver's answer: one word for addr(node), a bytes value of 20 for addr(node, coinType). */
function addressIn(data: string, coin: boolean): string | null {
  let word = data;
  if (coin) {
    if (data.length < 128) return null;
    const length = Number(BigInt("0x" + data.slice(64, 128)));
    if (length !== 20) return null;
    word = data.slice(128, 168).padStart(64, "0");
  }
  if (word.length !== 64 || !/^0{24}/.test(word) || /^0+$/.test(word)) return null;
  return checksum("0x" + word.slice(24));
}

export interface Looked {
  /** "none": both providers agree there is no address. "apart": they differ. "single": one answered. "down": neither did. */
  state: "agreed" | "none" | "apart" | "single" | "down";
  address: string | null;
}

async function record(name: string, inner: string, coin: boolean, block: number, fetcher?: Fetcher, used?: Set<string>): Promise<Looked> {
  const readings = await twice(mainnet(), "eth_call", [{ to: UNIVERSAL_RESOLVER, data: resolveCall(name, inner) }, "0x" + block.toString(16)], fetcher, used);
  // A revert is the resolver's answer ("no such name", "ask off chain"), not a provider that failed.
  const answers = readings.map((r) => {
    if (r.value !== null) {
      const data = unwrap(r.value);
      return { answered: true, address: data === null ? null : addressIn(data, coin) };
    }
    return { answered: reverted(r), address: null };
  });
  const answered = answers.filter((a) => a.answered);
  if (!answered.length) return { state: "down", address: null };
  if (answered.length === 1) return { state: "single", address: answered[0]!.address };
  const [a, b] = answered as [(typeof answered)[number], (typeof answered)[number]];
  if (a.address !== b.address) return { state: "apart", address: null };
  return { state: a.address ? "agreed" : "none", address: a.address };
}

export interface Resolved extends Looked {
  /** Which record gave the address: the payment chain's own, the name's default for EVM chains, or its Ethereum one. */
  from: "chain" | "default" | "ethereum" | null;
}

const DEFAULT_COIN = 0x80000000;

/** The address a name gives for a payment on `chain`, read at one mainnet block. */
export async function resolveFor(name: string, chain: Chain, block: number, fetcher?: Fetcher, used?: Set<string>): Promise<Resolved> {
  const node = namehash(name).slice(2);
  const eth = () => record(name, "0x3b3b57de" + node, false, block, fetcher, used);
  if (chain.key === "ethereum") {
    const found = await eth();
    return { ...found, from: found.address ? "ethereum" : null };
  }
  const coin = (type: number) => record(name, "0xf1cb7e06" + node + hex(type), true, block, fetcher, used);
  const [own, fallback, main] = await Promise.all([coin(DEFAULT_COIN + chain.id), coin(DEFAULT_COIN), eth()]);
  // A record that could not be read might name another address, so nothing after it is taken in its place.
  for (const [found, from] of [[own, "chain"], [fallback, "default"]] as const) {
    if (found.address) return { ...found, from };
    if (found.state !== "none") return { ...found, from: null };
  }
  return { ...main, from: main.address ? "ethereum" : null };
}
