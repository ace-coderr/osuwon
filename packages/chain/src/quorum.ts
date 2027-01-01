// Two answers from two independent providers. PublicNode and Pocket Network are asked first; when one of them does not
// answer (PublicNode rate-limits some calls from Cloudflare, seen 1 January 2027), another free endpoint stands in.
import { safeFetch, type Fetcher } from "../../core/src/safefetch.ts";
import type { Source } from "../../core/src/receipt.ts";
import type { Chain } from "./chains.ts";
import { both, PROVIDERS, type Reading } from "./rpc.ts";

const drpc = (chain: string) => ({ name: "dRPC", url: `https://${chain}.drpc.org` });
const tenderly = (host: string) => ({ name: "Tenderly", url: `https://${host}` });
const blast = (chain: string) => ({ name: "Blast", url: `https://${chain}.public.blastapi.io` });

/** No key needed. Each answered from a Cloudflare Worker on 1 January 2027, some of them only part of the time. */
export const BACKUPS: Record<string, readonly { name: string; url: string }[]> = {
  ethereum: [tenderly("gateway.tenderly.co/public/mainnet"), { name: "Flashbots", url: "https://rpc.flashbots.net" }, blast("eth-mainnet")],
  base: [tenderly("base.gateway.tenderly.co"), blast("base-mainnet")],
  arbitrum: [blast("arbitrum-one"), drpc("arbitrum")],
  optimism: [tenderly("optimism.gateway.tenderly.co"), drpc("optimism")],
  polygon: [tenderly("polygon.gateway.tenderly.co"), drpc("polygon")],
  bsc: [{ name: "BNB Chain", url: "https://bsc-dataseed.bnbchain.org" }, blast("bsc-mainnet")],
  avalanche: [{ name: "Ava Labs", url: "https://api.avax.network/ext/bc/C/rpc" }, drpc("avalanche")],
};

async function backup(b: { name: string; url: string }, method: string, params: unknown[], fetcher?: Fetcher): Promise<Reading<string>> {
  try {
    const res = await safeFetch(b.url, {
      allow: [new URL(b.url).hostname],
      timeoutMs: 2_500,
      maxBytes: 200_000,
      headers: { "content-type": "application/json", "user-agent": "osuwon-chain/1.0 github.com/ace-coderr/osuwon" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      fetcher,
    });
    const body = JSON.parse(res.text);
    if (typeof body?.result !== "string") return { provider: b.name, value: null, error: String(body?.error?.message ?? `answered ${res.status}`).slice(0, 120) };
    return { provider: b.name, value: body.result };
  } catch (error) {
    return { provider: b.name, value: null, error: (error as Error).message };
  }
}

/** A contract that reverts has answered: "no". */
export const reverted = (r: Reading<string>) => r.value === null && /revert|invalid opcode/i.test(r.error ?? "");
const answered = (r: Reading<string>) => r.value !== null || reverted(r);

/** Two readings, the answered ones first. `used` collects the names of any backups that answered. */
export async function twice(chain: Chain, method: string, params: unknown[], fetcher?: Fetcher, used?: Set<string>): Promise<Reading<string>[]> {
  const first = await both<string>(chain, method, params, fetcher, 2_000);
  const got = first.filter(answered);
  // The first backup, then the provider that failed asked once more, then the other backups.
  const again = PROVIDERS.filter((p) => first.some((r) => r.provider === p.name && !answered(r))).map((p) => ({ name: p.name, url: p.url(chain) }));
  const [nearest, ...others] = BACKUPS[chain.key] ?? [];
  for (const b of [...(nearest ? [nearest] : []), ...again, ...others]) {
    if (got.length >= 2) break;
    // One operator is never counted twice.
    if (got.some((r) => r.provider === b.name)) continue;
    const r = await backup(b, method, params, fetcher);
    if (answered(r)) {
      got.push(r);
      used?.add(`${chain.key}|${b.name}`);
    }
  }
  return [...got, ...first.filter((r) => !answered(r))].slice(0, 2);
}

/** The backups that stood in on a chain, as sources. */
export const backupSources = (chain: Chain, used: Set<string>, date: string): Source[] =>
  (BACKUPS[chain.key] ?? []).filter((b) => used.has(`${chain.key}|${b.name}`)).map((b) => ({ name: `${b.name} public RPC, ${chain.name}`, url: b.url, date, licence: "public endpoint, used within its terms" }));
