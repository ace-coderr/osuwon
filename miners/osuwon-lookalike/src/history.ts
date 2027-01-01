// A wallet's newest transactions and token transfers, from Routescan's free API (Etherscan-compatible, no key).
// Blockscout's public API answers automated callers with a browser challenge (seen 1 January 2027), so it is not used.
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { CHAINS, type Chain } from "../../../packages/chain/src/chains.ts";
import { listedByAddress } from "../../../packages/chain/src/tokens.ts";
import type { Transfer } from "./logic.ts";

/** The chains of ours that Routescan serves without a key (checked 1 January 2027). */
export const HISTORY_CHAINS: readonly Chain[] = CHAINS.filter((c) => c.key === "ethereum" || c.key === "avalanche");

const HOST = "api.routescan.io";
/** The newest entries of each list. Kept small for the Worker's processing limit. */
export const PAGE = 100;

export interface History {
  transfers: Transfer[];
  tokenCount: number;
  txCount: number;
  /** The date of the oldest entry from which both lists are complete, or null when there is none. */
  since: string | null;
  /** Neither list was cut off. */
  whole: boolean;
  /** Which lists could not be read. */
  failed: string[];
  why: string;
  readAt: string;
}

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** What the explorer answered when it gave no list, for the error message. */
async function list(wallet: string, chain: Chain, action: "txlist" | "tokentx", why: Set<string>, fetcher?: Fetcher): Promise<any[] | null> {
  const url = `https://${HOST}/v2/network/mainnet/evm/${chain.id}/etherscan/api?module=account&action=${action}&address=${wallet}&page=1&offset=${PAGE}&sort=desc`;
  for (let attempt = 1, timeouts = 0; attempt <= 3 && timeouts < 2; attempt++) {
    // The limit is per second and shared with everyone behind the same Cloudflare address: a short wait often clears it.
    if (attempt > 1) await new Promise((done) => setTimeout(done, 700 * (attempt - 1)));
    try {
      const res = await safeFetch(url, {
        allow: [HOST],
        timeoutMs: 4_000,
        maxBytes: 3_000_000,
        headers: { accept: "application/json", "user-agent": "osuwon-chain/1.0 github.com/ace-coderr/osuwon" },
        fetcher,
      });
      const body = JSON.parse(res.text);
      // An error is also status "0" with no list; "No transactions found" is status "0" with an empty one.
      if (res.status === 200 && Array.isArray(body?.result)) return body.result;
      why.add(res.status === 429 ? "Routescan: too many requests" : `Routescan answered ${res.status}`);
    } catch (error) {
      // Tried again below, but an explorer that hangs is not waited for a third time.
      if (/did not answer/.test((error as Error).message)) timeouts++;
      why.add(`Routescan: ${(error as Error).message.slice(0, 80)}`);
    }
  }
  return null;
}

function transfer(row: any, token: boolean): Transfer | null {
  const from = String(row?.from ?? "").toLowerCase(), to = String(row?.to ?? "").toLowerCase();
  const time = Number(row?.timeStamp);
  if (!ADDRESS.test(from) || !ADDRESS.test(to) || !/^\d+$/.test(String(row?.value ?? "")) || !Number.isFinite(time)) return null;
  // A failed transaction moved nothing.
  if (!token && row.isError === "1") return null;
  const contract = String(row?.contractAddress ?? "").toLowerCase();
  if (token && !ADDRESS.test(contract)) return null;
  return { from, to, value: BigInt(row.value), time, token: token ? contract : null };
}

/**
 * A token payment the wallet itself signed, read from its transaction: transfer(to, amount) on a listed contract. Spam
 * can push a real payment out of the token list, but not turn a stranger's transaction into one the wallet signed.
 */
function payment(row: any, wallet: string, chain: Chain): Transfer | null {
  const from = String(row?.from ?? "").toLowerCase(), contract = String(row?.to ?? "").toLowerCase();
  const call = /^0xa9059cbb0{24}([0-9a-f]{40})([0-9a-f]{64})$/.exec(String(row?.input ?? "").toLowerCase());
  const time = Number(row?.timeStamp);
  if (!call || from !== wallet || row.isError === "1" || !Number.isFinite(time) || !listedByAddress(chain.key, contract)) return null;
  return { from, to: "0x" + call[1], value: BigInt("0x" + call[2]), time, token: contract };
}

export async function readHistory(wallet: string, chain: Chain, fetcher?: Fetcher): Promise<History> {
  const why = new Set<string>();
  const [txs, tokens] = await Promise.all([list(wallet, chain, "txlist", why, fetcher), list(wallet, chain, "tokentx", why, fetcher)]);
  const transfers = [...(txs ?? []).map((r) => transfer(r, false)), ...(txs ?? []).map((r) => payment(r, wallet, chain)), ...(tokens ?? []).map((r) => transfer(r, true))].filter((t): t is Transfer => t !== null);
  // A cut list reaches back only to its own oldest entry; the two are complete from the later of those.
  const oldest = (rows: any[]) => Math.min(...rows.map((r) => Number(r?.timeStamp)).filter(Number.isFinite));
  const cut = [txs, tokens].filter((r): r is any[] => Boolean(r && r.length >= PAGE));
  const every = [...(txs ?? []), ...(tokens ?? [])];
  const from = cut.length ? Math.max(...cut.map(oldest)) : every.length ? oldest(every) : NaN;
  return {
    transfers,
    tokenCount: tokens?.length ?? 0,
    txCount: txs?.length ?? 0,
    since: Number.isFinite(from) ? new Date(from * 1000).toISOString().slice(0, 10) : null,
    whole: cut.length === 0,
    failed: [...(txs ? [] : ["transactions"]), ...(tokens ? [] : ["token transfers"])],
    why: [...why].join("; "),
    readAt: new Date().toISOString(),
  };
}
