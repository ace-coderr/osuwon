// The chains read, and how a caller may name them.

export interface Chain {
  key: string;
  id: number;
  name: string;
  /** The native coin. */
  symbol: string;
  /** Host names at the two providers. */
  publicnode: string;
  pocket: string;
  words: RegExp;
}

const chain = (key: string, id: number, name: string, symbol: string, publicnode: string, pocket: string, words: RegExp): Chain => ({ key, id, name, symbol, publicnode, pocket, words });

/** Ethereum is last, so that "Base mainnet" is Base and a plain "mainnet" is Ethereum. */
export const CHAINS: readonly Chain[] = [
  chain("arbitrum", 42161, "Arbitrum One", "ETH", "arbitrum-one-rpc", "arb-one", /\b(arbitrum(?: one)?|arb one)\b/),
  chain("optimism", 10, "OP Mainnet", "ETH", "optimism-rpc", "op", /\b(optimism|op mainnet)\b/),
  chain("polygon", 137, "Polygon", "POL", "polygon-bor-rpc", "poly", /\b(polygon(?: pos)?|matic)\b/),
  chain("bsc", 56, "BNB Smart Chain", "BNB", "bsc-rpc", "bsc", /\b(bsc|bnb(?: smart)?(?: chain)?|binance(?: smart chain)?)\b/),
  chain("avalanche", 43114, "Avalanche C-Chain", "AVAX", "avalanche-c-chain-rpc", "avax", /\b(avalanche(?: c-chain)?|avax|c-chain)\b/),
  chain("base", 8453, "Base", "ETH", "base-rpc", "base", /\bbase\b/),
  chain("ethereum", 1, "Ethereum", "ETH", "ethereum-rpc", "eth", /\b(ethereum|eth|mainnet|erc-?20)\b/),
];

/**
 * Testnets and other chains are named so that they are not read as their mainnet. Several share a word with a chain that is
 * read: Arbitrum Nova, Polygon zkEVM and Ethereum Classic are not Arbitrum One, Polygon or Ethereum.
 */
const NOT_READ = /\b(sepolia|goerli|holesky|hoodi|testnet|amoy|fuji|nova|zkevm|classic|solana|bitcoin|btc|tron|near|aptos|sui|cardano|polkadot|cosmos|ton|zksync|linea|scroll|blast|mantle|fantom|sonic|gnosis|celo|opbnb|unichain|world ?chain|zora|starknet|moonbeam|moonriver|kaia|klaytn|berachain|ink|soneium|hedera|stellar|algorand|xrpl?|ripple|noble|hyperevm|hyperliquid|monad|plasma|katana|manta|metis|cronos|harmony|boba|taiko|ronin|sei|injective|osmosis|kava|flare)\b/;

/** Short names that mean a chain only when they are the whole of the name: ARB and OP are also tokens. */
const SHORT: Record<string, string> = { arb: "arbitrum", op: "optimism" };

const byId = (id: number) => CHAINS.find((c) => c.id === id) ?? null;
const byKey = (key: string) => CHAINS.find((c) => c.key === key)!;

export const COVERED = "Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain and Avalanche C-Chain";

/** The chain a caller means, or null when it is one that is not read here. A chain number is accepted too. */
export function findChain(text: string): Chain | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (NOT_READ.test(t)) return null;
  // A chain number, plain, in hexadecimal or as eip155:N.
  const numbered = /^(?:eip155:)?(\d+)$/.exec(t)?.[1] ?? /^0x[0-9a-f]{1,8}$/.exec(t)?.[0];
  if (numbered !== undefined) return byId(Number(numbered));
  if (SHORT[t]) return byKey(SHORT[t]);
  return CHAINS.find((c) => c.words.test(t)) ?? null;
}

/** The chain a token description names: Ethereum when it names none, null when it names one that is not read. */
export function chainOfToken(text: string): { chain: Chain; assumed: boolean } | null {
  // "Wrapped Bitcoin" is a token on Ethereum, not the Bitcoin chain.
  const t = text.toLowerCase().replace(/wrapped bitcoin/g, "wbtc").replace(/\s+/g, " ");
  if (NOT_READ.test(t)) return null;
  const numbered = /\b(?:chain(?:[ _-]?id)?\s*[:#=]?\s*|eip155:)(\d+)\b/.exec(t)?.[1];
  if (numbered !== undefined) {
    const found = byId(Number(numbered));
    return found && { chain: found, assumed: false };
  }
  const short = /\bon (arb|op)\b/.exec(t)?.[1];
  const chain = short ? byKey(SHORT[short]!) : CHAINS.find((c) => c.words.test(t));
  if (chain) return { chain, assumed: false };
  // "on Somewhere" names a chain we do not know: Ethereum's figure would be the wrong one.
  if (/\bon (?:the )?(?!chain\b|record\b)[a-z]/.test(t)) return null;
  return { chain: byKey("ethereum"), assumed: true };
}
