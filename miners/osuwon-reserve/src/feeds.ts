// Chainlink's proof-of-reserve feeds on Ethereum, as its SmartData address list gave them on 26 December 2026.
// `unit` is what one unit of the figure is; `token` is the token contract on Ethereum, checked by its symbol().
export interface Feed {
  symbol: string;
  name: string;
  feed: string;
  unit: string;
  issuer: string;
  /** What Chainlink's list says the figure comes from. */
  from: string;
  /** Lower-case names a question may use; the symbol is one of them already. */
  also: string[];
  token?: string;
}

const f = (symbol: string, name: string, feed: string, unit: string, issuer: string, from: string, also: string[], token?: string): Feed => ({ symbol, name, feed, unit, issuer, from, also, token });

export const FEEDS: readonly Feed[] = [
  f("WBTC", "Wrapped Bitcoin", "0xa81FE04086865e63E12dD3776978E49DEEa2ea4e", "BTC", "BitGo", "wallet addresses, across chains", ["wrapped bitcoin", "wrapped btc", "bitgo"], "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599"),
  f("cbBTC", "Coinbase Wrapped BTC", "0xcBe87Dc0Cf9d807848a3E703B01A90B28eCFb2a7", "BTC", "Coinbase", "wallet addresses, across chains", ["coinbase wrapped btc", "coinbase wrapped bitcoin", "coinbase btc", "coinbase bitcoin", "coinbase"], "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf"),
  f("stETH", "Lido Staked Ether", "0xAd410E655C0fE4741F573152592eeb766e686CE7", "ETH", "Lido", "the Beacon Chain and wallet addresses", ["lido staked ether", "lido staked eth", "lido", "steth"], "0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84"),
  f("TUSD", "TrueUSD", "0xBE456fd14720C3aCCc30A2013Bffd782c9Cb75D5", "USD", "TrueUSD", "MooreHK, a third party, off chain", ["trueusd", "true usd"], "0x0000000000085d4780B73119b644AE5ecd22b376"),
  f("eETH", "ether.fi Staked ETH", "0xC8cd82067eA907EA4af81b625d2bB653E21b5156", "ETH", "ether.fi", "the Beacon Chain and wallet addresses", ["ether.fi", "etherfi", "ether fi"], "0x35fA164735182de50811E8e2E824cFb9B6118ac2"),
  f("LBTC", "Lombard Staked Bitcoin", "0x70c158c7731Da2C14BC84aEBa39A4FF703DDc7d2", "BTC", "Lombard", "Lombard's ledger and the Bitcoin network", ["lombard"], "0x8236a87084f8B84306f72007F36F2618A5634494"),
  f("FBTC", "Ignition FBTC", "0x75A0d3264a949C2C920d7F25Df174af1FaF73399", "BTC", "Ignition", "BlockSec, a third party", ["ignition"], "0xC96dE26018A54D51c097160568752c4E3BD6C364"),
  f("SolvBTC", "Solv BTC", "0xda9258AFc797Cd64d1b6FC651051224cdAB1B25E", "BTC", "Solv Protocol", "wallet addresses, across chains", ["solv btc", "solv"], "0x7A56E1C57C7475CCf742a1832B028F0456652F97"),
  f("xSolvBTC", "xSolvBTC", "0x461790bDAF5aeD3df6a88cB97Dec42DD0EFA73c0", "BTC", "Solv Protocol", "wallet addresses, across chains", ["x solvbtc"], "0xd9D920AA40f578ab794426F5C90F6C731D159DEf"),
  f("uniBTC", "Bedrock uniBTC", "0xc590D9fb8eE78a0909dFF341ccf717000b7b7fF2", "BTC", "Bedrock", "wallet addresses, across chains", ["bedrock"], "0x004E9C3EF86bc1ca1f0bB5C7662861Ee93350568"),
  f("swETH", "Swell Staked ETH", "0x60cbE8D88EF519cF3C62414D76f50818D211fea1", "ETH", "Swell Network", "the Beacon Chain and wallet addresses", ["swell staked eth", "swell eth"], "0xf951E335afb289353dc249e82926178EaC7DEd78"),
  f("rswETH", "Swell Restaked ETH", "0x0c89c488e763AC2d69cB058CCAC7A8B283EE3DbA", "ETH", "Swell Network", "the Beacon Chain and wallet addresses", ["swell restaked eth", "swell restaked", "restaked sweth"], "0xFAe103DC9cf190eD75350761e95403b7b8aFa6c0"),
  f("HBTC", "Huobi BTC", "0x0A8cD0115B1EE87EbA5b8E06A9a15ED93e230f7a", "BTC", "Huobi", "wallet addresses, across chains", ["huobi btc", "huobi bitcoin"], "0x0316EB71485b0Ab14103307bf65a021042c6d380"),
  f("BGBTC", "Bitget Wrapped Bitcoin", "0xADcc914F882965Ef1B2f1043522b3B81ED081491", "BTC", "Bitget", "wallet addresses, across chains", ["bitget wrapped bitcoin", "bitget"]),
  f("svBTC", "Svalbard Bitcoin", "0x7A7E971902993850D597d04DdBFc356550525AD3", "BTC", "Svalbard", "wallet addresses and the Bitcoin network", ["svalbard"]),
  f("C1USD", "C1USD", "0xAFa801e508613be7CA88D2d0fDB3F84f4c1B0384", "USD", "Kinesis Money", "LedgerLens, a third party, off chain", []),
  f("USDW", "USDW", "0xe2c4E28D938aA42A5c5EDD5193f7BD2a972Bf7Bf", "USD", "Wenia", "Banco Agrícola El Salvador, off chain", ["wenia"]),
  f("KAU", "Kinesis Gold", "0xaB5Dd7DD7669072a1Ef27c0ba241120A27A1aeC3", "KAU", "Kinesis Money", "Bureau Veritas, a third party, off chain", ["kinesis gold"]),
  f("KAG", "Kinesis Silver", "0x3F0543aA057BcAeA152Fe9462Cb3ffaB305a6F8D", "KAG", "Kinesis Money", "Bureau Veritas, a third party, off chain", ["kinesis silver"]),
  f("ION", "Ion Digital total reserve", "0x016E9B9FEF398Da65eF33346cD2E3d717185A8B2", "units as the feed states", "Ion Digital", "Instruxi, a third party, off chain", ["ion digital"]),
  f("SPIRO", "Spiro oil reserves", "0xdA2AA1eb3c287fe7C9E000768e10d359BeF785bC", "units as the feed states", "Spiro", "Spiro's own interface", ["spiro"]),
  f("Nexus wETH", "Nexus Mutual wETH reserves", "0xCc72039A141c6e34a779eF93AEF5eB4C82A893c7", "wETH", "Nexus Mutual", "Enzyme, wallet addresses", ["nexus mutual", "nexus"]),
];

/** A wrapper of a token with a feed: the figure given is the wrapped token's, and the answer says so. */
const WRAPPERS: Record<string, string> = { wsteth: "stETH", "wrapped steth": "stETH", weeth: "eETH", "wrapped eeth": "eETH" };
/** Well-known tokenised assets for which that list has no reserve feed on Ethereum. */
const WITHOUT = ["usdc", "usd coin", "usdt", "tether", "dai", "usds", "pyusd", "paypal usd", "fdusd", "usde", "ethena", "rlusd", "usdp", "gusd", "busd", "frax", "paxg", "pax gold", "xaut", "tether gold", "buidl", "usdy", "ondo", "eurc", "gho", "crvusd", "lusd", "cbeth", "circle"];

export interface Asked {
  feed: Feed | null;
  /** Other assets with a feed that the question also names. */
  others: string[];
  wrapper?: string;
  /** A well-known asset named that has no feed. */
  without?: string;
}

const has = (text: string, name: string) => new RegExp(`(?<![a-z0-9])${name.replace(/[.]/g, "\\.")}(?![a-z0-9])`).test(text);

/** The asset a text names: a feed's or token's address, else a symbol or name. The first named wins. */
export function assetIn(asked: string): Asked {
  const address = /0x[0-9a-fA-F]{40}(?![0-9a-fA-F])/.exec(asked)?.[0]?.toLowerCase();
  if (address) return { feed: FEEDS.find((x) => x.feed.toLowerCase() === address || x.token?.toLowerCase() === address) ?? null, others: [] };
  let text = asked.toLowerCase();
  const found: { at: number; feed: Feed; wrapper?: string }[] = [];
  const names = [
    ...FEEDS.flatMap((feed) => [feed.symbol.toLowerCase(), ...feed.also].map((name) => ({ name, feed, wrapper: undefined as string | undefined }))),
    ...Object.entries(WRAPPERS).map(([name, symbol]) => ({ name, feed: FEEDS.find((x) => x.symbol === symbol)!, wrapper: name })),
  ].sort((a, b) => b.name.length - a.name.length);
  // The longest name first, and each struck out once read, so "coinbase wrapped btc" is not also read as "wrapped btc".
  for (const { name, feed, wrapper } of names) {
    if (!has(text, name)) continue;
    const at = text.indexOf(name);
    if (!found.some((x) => x.feed === feed)) found.push({ at, feed, wrapper });
    text = text.split(name).join(" ".repeat(name.length));
  }
  found.sort((a, b) => a.at - b.at);
  const first = found[0];
  const without = WITHOUT.find((name) => has(text, name));
  // "Is USDC backed by WBTC?" asks about USDC: an asset with no feed, named first, is the one asked about.
  if (without && (!first || text.indexOf(without) < first.at)) return { feed: null, others: found.map((x) => x.feed.symbol), without };
  return { feed: first?.feed ?? null, others: found.slice(1).map((x) => x.feed.symbol), wrapper: first?.wrapper };
}
