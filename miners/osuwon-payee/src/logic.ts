// Reading the words a caller uses for a token or an asset, and what an address's code is. No network here.
import { checksum } from "../../../packages/chain/src/abi.ts";
import { typedAddress } from "../../../packages/chain/src/address.ts";
import type { Chain } from "../../../packages/chain/src/chains.ts";
import { listed, TOKENS, type Token } from "../../../packages/chain/src/tokens.ts";

/** Symbols that are not also the name of a company or protocol, so they may be written in any case on their own. */
const PLAIN = new Set(["USDC", "USDT", "DAI", "WETH", "WBTC", "PYUSD", "USDC.e", "USDbC"]);

const symbolOf = (word: string) => TOKENS.find((t) => t.symbol.toLowerCase() === word.toLowerCase())?.symbol ?? null;

/**
 * A recipient that names a listed token: "USDC", "the USDC contract", "UNI token". The whole text must say that and
 * nothing else. "Aave" or "Uniswap" alone is a protocol, not its token contract.
 */
export function tokenNamed(text: string, chain: string): { symbol: string; token: Token | null } | null {
  const found = /^(?:the )?([A-Za-z.]{2,10})((?: token)?(?: contract)?)$/i.exec(text.trim());
  if (!found) return null;
  const symbol = symbolOf(found[1]!);
  if (!symbol) return null;
  if (!found[2] && !PLAIN.has(symbol) && found[1] !== symbol) return null;
  return { symbol, token: listed(chain, symbol) };
}

export type Asset = { kind: "none" } | { kind: "native" } | { kind: "token"; address: string } | { kind: "unlisted" };

/** The asset to be sent. Only the exact coin, a listed symbol or a contract address is taken; nothing is guessed. */
export function assetNamed(text: string, chain: Chain): Asset {
  const t = text.trim();
  if (!t) return { kind: "none" };
  const typed = typedAddress(t);
  if (typed.ok) return typed.badChecksum ? { kind: "unlisted" } : { kind: "token", address: typed.checksummed };
  const word = t.toLowerCase().replace(/^the /, "").replace(/ (token|coin)$/, "");
  const coin = [chain.symbol.toLowerCase(), "native", "gas"];
  if (chain.symbol === "ETH") coin.push("ether");
  if (chain.symbol === "POL") coin.push("matic");
  if (coin.includes(word)) return { kind: "native" };
  const symbol = symbolOf(word === "usd coin" ? "USDC" : word === "tether" ? "USDT" : word);
  const entry = symbol ? listed(chain.key, symbol) : null;
  return entry ? { kind: "token", address: entry.address } : { kind: "unlisted" };
}

/** An EIP-7702 delegated wallet carries 0xef0100 and the address it delegates to. It is still a wallet. */
export function codeKind(code: string): { kind: "none" | "contract" | "delegated"; delegate: string | null } {
  const c = code.toLowerCase();
  if (c === "0x" || c === "0x0") return { kind: "none", delegate: null };
  if (c.startsWith("0xef0100") && c.length === 48) return { kind: "delegated", delegate: checksum("0x" + c.slice(8)) };
  return { kind: "contract", delegate: null };
}

/** The whole text must be one of these, around one name or address. Anything more, or less, is left as it is. */
const ON = "(?: on (?:the )?([a-z0-9 ]{2,30}?)(?: chain| network)?)?";
const ONE = "([^\\s,;]+?)";
const PHRASES = [
  `(?:the )?address (?:that )?${ONE} resolves to${ON}`,
  `(?:the )?(?:wallet |wallet address |address )of ${ONE}${ON}`,
  `${ONE}(?:'s|\u2019s) (?:wallet address|address|wallet)${ON}`,
].map((p) => new RegExp(`^${p}[.?]?$`, "i"));

/** "the address that vitalik.eth resolves to on Ethereum" is vitalik.eth, with the chain it names. */
export function recipientPhrase(text: string): { subject: string; chainNamed: string | null } | null {
  for (const phrase of PHRASES) {
    const found = phrase.exec(text.trim());
    if (!found) continue;
    const subject = found[1]!;
    // One full address, or one thing shaped like a name.
    if (typedAddress(subject).ok || (!/^0x/i.test(subject) && subject.includes("."))) return { subject, chainNamed: found[2] ?? null };
  }
  return null;
}
