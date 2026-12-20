import { upstreamError } from "../../../packages/core/src/errors.ts";

export interface KvStore {
  get(key: string, type: "json"): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface NvdRecord {
  /** NVD's own time for the answer. */
  timestamp: string;
  /** null when NVD has no record of the identifier. */
  cve: any | null;
}

/**
 * The parts of an NVD answer this miner reads. The affected-product list is cut out before parsing: on large
 * records it is most of the bytes and none of the answer.
 */
export function slimNvd(text: string): NvdRecord {
  const from = text.indexOf('"configurations":[');
  const to = from < 0 ? -1 : text.indexOf('"references":[', from);
  let body: any;
  try {
    body = JSON.parse(to < 0 ? text : text.slice(0, from) + text.slice(to));
  } catch {
    body = JSON.parse(text);
  }
  if (!Array.isArray(body?.vulnerabilities)) throw upstreamError("NVD sent an answer in an unknown shape");
  const c = body.vulnerabilities[0]?.cve;
  return {
    timestamp: String(body.timestamp ?? ""),
    cve: c
      ? {
          published: c.published,
          vulnStatus: c.vulnStatus,
          descriptions: (c.descriptions ?? []).filter((d: any) => d.lang === "en").slice(0, 1),
          metrics: c.metrics,
          cisaExploitAdd: c.cisaExploitAdd,
          cisaActionDue: c.cisaActionDue,
          cisaRequiredAction: c.cisaRequiredAction,
          references: (c.references ?? []).slice(0, 40).map((r: any) => ({ url: r.url, tags: r.tags })),
        }
      : null,
  };
}

/** The GitHub advisory an OSV record points to, read from its text so a large record is never parsed. */
export function ghsaAlias(text: string): string | null {
  const from = text.indexOf('"aliases":[');
  return from < 0 ? null : (/GHSA(?:-[a-z0-9]{4}){3}/.exec(text.slice(from, text.indexOf("]", from)))?.[0] ?? null);
}
