// A short list of well-known tokens, so that a symbol means one contract and not any contract that uses the same letters.
// Each address was read back from its chain on 26 December 2026 (PEPE and stETH on 27 December) and reports the symbol beside it.
export interface Token {
  chain: string;
  symbol: string;
  address: string;
  /** Who issues this contract, said in the answer. */
  what: string;
}

const t = (chain: string, symbol: string, address: string, what: string): Token => ({ chain, symbol, address, what });
const CIRCLE = "the contract Circle publishes for USDC on this chain";
const TETHER = "the contract Tether publishes for USDT on this chain";
const BINANCE = "the Binance-Peg token on this chain, issued by Binance and not by the original issuer";
const USDT0 = "the USDT0 contract used for USDT on this chain";
const BRIDGED = "a bridged version, not issued on this chain by the original issuer";

export const TOKENS: readonly Token[] = [
  t("ethereum", "USDC", "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48", CIRCLE),
  t("base", "USDC", "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", CIRCLE),
  t("arbitrum", "USDC", "0xaf88d065e77c8cC2239327C5EDb3A432268e5831", CIRCLE),
  t("optimism", "USDC", "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85", CIRCLE),
  t("polygon", "USDC", "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359", CIRCLE),
  t("avalanche", "USDC", "0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E", CIRCLE),
  t("bsc", "USDC", "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d", BINANCE),
  t("ethereum", "USDT", "0xdAC17F958D2ee523a2206206994597C13D831ec7", TETHER),
  t("avalanche", "USDT", "0x9702230A8Ea53601f5cD2dc00fDBc13d4dF4A8c7", TETHER),
  t("bsc", "USDT", "0x55d398326f99059fF775485246999027B3197955", BINANCE),
  t("arbitrum", "USDT", "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9", USDT0),
  t("polygon", "USDT", "0xc2132D05D31c914a87C6611C10748AEb04B58e8F", USDT0),
  t("optimism", "USDT", "0x94b008aA00579c1307B0EF2c499aD98a8ce58e58", BRIDGED),
  t("ethereum", "DAI", "0x6B175474E89094C44Da98b954EedeAC495271d0F", "the Dai contract"),
  t("base", "DAI", "0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb", BRIDGED),
  t("arbitrum", "DAI", "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", BRIDGED),
  t("optimism", "DAI", "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1", BRIDGED),
  t("polygon", "DAI", "0x8f3Cf7ad23Cd3CaDbD9735AFf958023239c6A063", BRIDGED),
  t("ethereum", "WETH", "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2", "the canonical wrapped ether contract"),
  t("base", "WETH", "0x4200000000000000000000000000000000000006", "the chain's own wrapped ether contract"),
  t("optimism", "WETH", "0x4200000000000000000000000000000000000006", "the chain's own wrapped ether contract"),
  t("arbitrum", "WETH", "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1", "the chain's own wrapped ether contract"),
  t("polygon", "WETH", "0x7ceB23fD6bC0adD59E62ac25578270cFf1b9f619", BRIDGED),
  t("ethereum", "WBTC", "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599", "the Wrapped Bitcoin contract"),
  t("arbitrum", "WBTC", "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f", BRIDGED),
  t("ethereum", "LINK", "0x514910771AF9Ca656af840dff83E8264EcF986CA", "the Chainlink token contract"),
  t("ethereum", "UNI", "0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984", "the Uniswap token contract"),
  t("ethereum", "PYUSD", "0x6c3ea9036406852006290770BEdFcAbA0e23A0e8", "the PayPal USD contract"),
  t("ethereum", "SHIB", "0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE", "the Shiba Inu token contract"),
  t("ethereum", "AAVE", "0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9", "the Aave token contract"),
  t("ethereum", "PEPE", "0x6982508145454Ce325dDbE47a25d4ec3d2311933", "the Pepe token contract"),
  t("ethereum", "stETH", "0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84", "Lido's staked ether contract"),
  t("arbitrum", "ARB", "0x912CE59144191C1204E64559FE8253a0e49E6548", "the Arbitrum token contract"),
  t("optimism", "OP", "0x4200000000000000000000000000000000000042", "the Optimism token contract"),
  t("arbitrum", "USDC.e", "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8", BRIDGED),
  t("optimism", "USDC.e", "0x7F5c764cBc14f9669B88837ca1490cCa17c31607", BRIDGED),
  t("polygon", "USDC.e", "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174", BRIDGED),
  t("avalanche", "USDC.e", "0xA7D7079b0FEaD91F3e65f86E8915Cb59c1a4C664", BRIDGED),
  t("base", "USDbC", "0xd9aAEc86B65D86f6A7B5B1b0c42FFA531710b6CA", BRIDGED),
];

const NAMES: Record<string, string> = {
  "usd coin": "USDC", tether: "USDT", "tether usd": "USDT", "wrapped ether": "WETH", "wrapped ethereum": "WETH", "wrapped bitcoin": "WBTC", chainlink: "LINK",
  uniswap: "UNI", "paypal usd": "PYUSD", "shiba inu": "SHIB", "usdc.e": "USDC.e", "bridged usdc": "USDC.e", usdbc: "USDbC",
};

/** The symbol a piece of text names, if it is one of ours. A full name is read before a bare symbol. */
export function symbolIn(text: string): string | null {
  const lower = text.toLowerCase();
  for (const [name, symbol] of Object.entries(NAMES)) if (new RegExp(`(^|[^a-z0-9])${name.replace(".", "\\.")}($|[^a-z0-9.])`).test(lower)) return symbol;
  const words = lower.split(/[^a-z0-9.]+/).map((w) => w.replace(/\.+$/, ""));
  return TOKENS.find((token) => words.includes(token.symbol.toLowerCase()))?.symbol ?? null;
}

export const listed = (chain: string, symbol: string) => TOKENS.find((token) => token.chain === chain && token.symbol === symbol) ?? null;
export const listedByAddress = (chain: string, address: string) => TOKENS.find((token) => token.chain === chain && token.address.toLowerCase() === address.toLowerCase()) ?? null;
