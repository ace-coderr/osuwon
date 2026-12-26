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

/** Testnets and other chains are named so that they are not read as their mainnet. */
const NOT_READ = /\b(sepolia|goerli|holesky|hoodi|testnet|amoy|fuji|solana|bitcoin|btc|tron|near|aptos|sui|cardano|polkadot|cosmos|ton|zksync|linea|scroll|blast|mantle|fantom|sonic|gnosis|celo)\b/;

export const COVERED = "Ethereum, Base, Arbitrum One, OP Mainnet, Polygon, BNB Smart Chain and Avalanche C-Chain";

/** The chain a caller means, or null when it is one that is not read here. A chain number is accepted too. */
export function findChain(text: string): Chain | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  if (NOT_READ.test(t)) return null;
  if (/^\d+$/.test(t)) return CHAINS.find((c) => c.id === Number(t)) ?? null;
  return CHAINS.find((c) => c.words.test(t)) ?? null;
}

/** The chain a token description names: Ethereum when it names none, null when it names one that is not read. */
export function chainOfToken(text: string): { chain: Chain; assumed: boolean } | null {
  // "Wrapped Bitcoin" is a token on Ethereum, not the Bitcoin chain.
  const t = text.toLowerCase().replace(/wrapped bitcoin/g, "wbtc").replace(/\s+/g, " ");
  if (NOT_READ.test(t)) return null;
  const chain = CHAINS.find((c) => c.words.test(t));
  return chain ? { chain, assumed: false } : { chain: CHAINS.find((c) => c.key === "ethereum")!, assumed: true };
}
