import type { Fetcher } from "../../../packages/core/src/safefetch.ts";

/** Cloudflare's public resolver, asked over HTTPS in its JSON form. It is the only host this miner contacts. */
export const RESOLVER = "cloudflare-dns.com";

/**
 * The record types a record question takes. The registered file lists the first ten, which is all the network's question
 * carries; the last seven are answered for direct callers.
 */
export const TYPES = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33, CAA: 257, NAPTR: 35, DS: 43, SSHFP: 44, DNSKEY: 48, TLSA: 52, SVCB: 64, HTTPS: 65 } as const;
export type RecordType = keyof typeof TYPES;

export interface Lookup {
  name: string;
  type: RecordType;
  /** "ok" covers a name with no records of this type. */
  state: "ok" | "no such name" | "failed";
  /** Data of the records of the asked type, as the resolver gave them; TXT strings joined and unquoted. */
  records: string[];
  /** Seconds the resolver may still keep these records: the time left in its cache, at most the published TTL. */
  ttl: number | null;
  /** CNAME records met on the way, owner and target. */
  cnames: { name: string; target: string; ttl: number | null }[];
  read_at: string;
}

export const host = (value: string) => value.trim().replace(/\.$/, "").toLowerCase();

// A resolver hands back the records of a name in any order it likes. They are put in one fixed order here, before anything reads or cuts them.
const compare = (a: string | number, b: string | number) => (a < b ? -1 : a > b ? 1 : 0);
const byText = (a: string, b: string) => compare(host(a), host(b)) || compare(a, b);
const spfFirst = (txt: string) => (/^v=spf1(\s|$)/i.test(txt) ? 0 : 1);
const mxParts = (data: string): [number, string] => {
  const [priority, name = ""] = data.trim().split(/\s+/);
  return [Number(priority), host(name)];
};

/** MX by priority then name, TXT with SPF first and then by text, everything else by name. */
export function ordered(type: RecordType, records: string[]): string[] {
  return [...records].sort((a, b) => {
    if (type === "TXT") return spfFirst(a) - spfFirst(b) || compare(a, b);
    if (type === "MX") {
      const [x, xName] = mxParts(a), [y, yName] = mxParts(b);
      return compare(x, y) || compare(xName, yName) || compare(a, b);
    }
    return byText(a, b);
  });
}

/** A CNAME chain is read from the name asked, link by link, so its last link is the name the addresses belong to. */
function chained(from: string, cnames: Lookup["cnames"]): Lookup["cnames"] {
  const left = [...cnames].sort((a, b) => compare(a.name, b.name) || compare(a.target, b.target));
  const out: Lookup["cnames"] = [];
  for (let at = host(from), i = left.findIndex((c) => c.name === at); i >= 0; i = left.findIndex((c) => c.name === at)) {
    out.push(...left.splice(i, 1));
    at = out[out.length - 1]!.target;
  }
  return [...left, ...out];
}

/** A TXT record arrives as one or more quoted strings; a long one is the pieces joined with nothing between. */
export function txtValue(data: string): string {
  const parts = data.match(/"(?:[^"\\]|\\.)*"/g);
  return parts ? parts.map((p) => p.slice(1, -1).replace(/\\(.)/g, "$1")).join("") : data;
}

export async function lookup(name: string, type: RecordType, fetcher?: Fetcher, timeoutMs = 3000): Promise<Lookup> {
  const url = `https://${RESOLVER}/dns-query?name=${encodeURIComponent(name)}&type=${type}`;
  const out: Lookup = { name, type, state: "failed", records: [], ttl: null, cnames: [], read_at: "" };
  try {
    // The host is fixed, so the reply is taken whole by the runtime's own reader: it costs far less processor time than reading the stream here.
    const send: Fetcher = fetcher ?? ((u, init) => fetch(u, init));
    const res = await send(url, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { accept: "application/dns-json", "user-agent": "osuwon-footing/1.0" } });
    const text = await res.text();
    out.read_at = new Date().toISOString();
    if (res.status !== 200 || text.length > 60_000) return out;
    const body = JSON.parse(text) as { Status?: number; TC?: boolean; Answer?: { name?: string; type?: number; TTL?: number; data?: unknown }[] };
    if (typeof body?.Status !== "number") return out;
    if (body.Status !== 0 && body.Status !== 3) return out;
    // An answer marked as cut short is not all the records, so nothing may be concluded from it.
    if (body.TC === true) return out;
    out.state = body.Status === 3 ? "no such name" : "ok";
    for (const a of Array.isArray(body.Answer) ? body.Answer : []) {
      if (typeof a?.data !== "string") continue;
      const ttl = typeof a.TTL === "number" ? a.TTL : null;
      if (a.type === TYPES.CNAME) out.cnames.push({ name: host(String(a.name ?? name)), target: host(a.data), ttl });
      if (a.type === TYPES[type]) {
        out.records.push(type === "TXT" ? txtValue(a.data) : a.data);
        if (ttl !== null) out.ttl = out.ttl === null ? ttl : Math.min(out.ttl, ttl);
      }
    }
    out.records = ordered(type, out.records);
    out.cnames = chained(name, out.cnames);
    return out;
  } catch {
    out.read_at ||= new Date().toISOString();
    return out;
  }
}
