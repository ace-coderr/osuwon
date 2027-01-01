// When the explorer cannot be read: the wallet's transfers of listed tokens in the last blocks, from the chain itself.
// The window is short and coins are not seen, so this can show that an address is a look-alike, never that it is not.
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import type { Chain } from "../../../packages/chain/src/chains.ts";
import { read } from "../../../packages/chain/src/rpc.ts";
import { TOKENS } from "../../../packages/chain/src/tokens.ts";
import { word } from "../../../packages/chain/src/abi.ts";
import type { Transfer } from "./logic.ts";

const TRANSFER = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
/** What the providers allow in one question. */
const blocks = (chain: Chain) => (chain.key === "ethereum" ? 9_000 : 1_900);

export interface Recent {
  transfers: Transfer[];
  /** When the window read begins. */
  since: string;
  provider: string;
}

async function fromProvider(wallet: string, chain: Chain, at: number, why: Set<string>, fetcher?: Fetcher): Promise<Recent | null> {
  const head = await read<string>(chain, at, "eth_blockNumber", [], fetcher);
  const name = at === 0 ? "PublicNode" : "Pocket Network";
  const failed = (what: string, error?: string) => (why.add(`${name} ${what}: ${(error ?? "no usable answer").slice(0, 80)}`), null);
  if (!/^0x[0-9a-f]+$/i.test(String(head.value))) return failed("block number", head.error);
  const to = Number(BigInt(head.value!)), from = to - blocks(chain);
  const times = await Promise.all([from, to - 10].map((n) => read<{ timestamp: string }>(chain, at, "eth_getBlockByNumber", ["0x" + n.toString(16), false], fetcher)));
  const [start, end] = times.map((t) => Number(t.value?.timestamp ?? NaN));
  if (!Number.isFinite(start) || !Number.isFinite(end)) return failed("block time", times.find((t) => t.error)?.error);
  const address = TOKENS.filter((t) => t.chain === chain.key).map((t) => t.address);
  // Both providers take at most ten contracts in one question (their own error, seen from the Worker on 1 January 2027).
  const tens = Array.from({ length: Math.ceil(address.length / 10) }, (_, i) => address.slice(10 * i, 10 * i + 10));
  const logs = await Promise.all([[TRANSFER, "0x" + word(wallet)], [TRANSFER, null, "0x" + word(wallet)]].flatMap((topics) => tens.map((some) =>
    read<any[]>(chain, at, "eth_getLogs", [{ fromBlock: "0x" + from.toString(16), toBlock: "latest", address: some, topics }], fetcher))));
  if (logs.some((l) => !Array.isArray(l.value))) return failed("transfer logs", logs.find((l) => l.error)?.error);
  const each = (end! - start!) / Math.max(1, to - 10 - from);
  const transfers = logs.flatMap((l) => l.value!).flatMap((log): Transfer[] => {
    if (log?.topics?.length !== 3 || !/^0x[0-9a-fA-F]{1,64}$/.test(log.data ?? "")) return [];
    const who = (t: string) => "0x" + t.slice(-40).toLowerCase();
    return [{ from: who(log.topics[1]), to: who(log.topics[2]), value: BigInt(log.data), time: Math.round(start! + (Number(BigInt(log.blockNumber)) - from) * each), token: String(log.address).toLowerCase() }];
  });
  return { transfers, since: new Date(start! * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC", provider: name };
}

/** Pocket Network first, which refused less from Cloudflare; PublicNode if it cannot. `why` collects what failed. */
export async function readRecent(wallet: string, chain: Chain, why: Set<string>, fetcher?: Fetcher): Promise<Recent | null> {
  // An answer in an unexpected shape is a failed read, not a fault of the request.
  const tried = (at: number) => fromProvider(wallet, chain, at, why, fetcher).catch(() => null);
  return (await tried(1)) ?? (await tried(0));
}
