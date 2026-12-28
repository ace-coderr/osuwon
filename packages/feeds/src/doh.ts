import { invalidInput, unavailable, upstreamError } from "../../core/src/errors.ts";
import { safeFetch, type Fetcher } from "../../core/src/safefetch.ts";

/**
 * Cloudflare's public resolvers, asked over HTTPS in their JSON form. "security" is the 1.1.1.2 family: it refuses
 * names that Cloudflare classes as malware or phishing by answering 0.0.0.0. "plain" is the ordinary resolver and
 * serves as the control, so a blocked name is told apart from one that does not exist.
 */
export const RESOLVERS = {
  security: "security.cloudflare-dns.com",
  plain: "cloudflare-dns.com",
} as const;
export type Resolver = keyof typeof RESOLVERS;

export interface Dns {
  status: number;
  addresses: string[];
  hasCname: boolean;
  comment: string;
}

/** A host name as DNS carries it: letters, digits, hyphens and underscores in labels of 1 to 63, at most 253 in all. Nothing else is ever sent to a resolver. */
export const isDnsName = (host: string): boolean =>
  host.length <= 253 && host.split(".").every((l) => /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$|^[a-z0-9_]$/.test(l));

export async function resolveA(host: string, resolver: Resolver, fetcher?: Fetcher): Promise<Dns> {
  if (!isDnsName(host)) throw invalidInput("the host is not a valid DNS name");
  const name = RESOLVERS[resolver];
  const url = `https://${name}/dns-query?name=${encodeURIComponent(host)}&type=A`;
  let res;
  try {
    res = await safeFetch(url, { allow: Object.values(RESOLVERS), timeoutMs: 4000, maxBytes: 30_000, cacheTtl: 30, fetcher, headers: { accept: "application/dns-json", "user-agent": "osuwon-feeds/1.0" } });
  } catch (error) {
    throw unavailable(`Cloudflare's ${resolver} resolver did not answer: ${(error as Error).message}`);
  }
  if (res.status !== 200) throw unavailable(`Cloudflare's ${resolver} resolver answered ${res.status}`);
  let body: any;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError(`Cloudflare's ${resolver} resolver sent a reply that is not JSON`);
  }
  if (typeof body?.Status !== "number") throw upstreamError(`Cloudflare's ${resolver} resolver sent an unexpected reply`);
  const answers: any[] = Array.isArray(body.Answer) ? body.Answer : [];
  return {
    status: body.Status,
    // every address is kept, in one order: a resolver may give them in any order, and each one is checked
    addresses: answers.filter((a) => a?.type === 1 && typeof a.data === "string").map((a) => a.data as string).sort(),
    hasCname: answers.some((a) => a?.type === 5),
    comment: Array.isArray(body.Comment) ? body.Comment.join(" ").slice(0, 120) : "",
  };
}

export interface DomainDns {
  blocked: boolean;
  /** The name has no DNS records at all (NXDOMAIN on the control resolver). */
  missing: boolean;
  /** Real addresses from the control resolver (never 0.0.0.0). */
  addresses: string[];
  detail: string;
}

/** Both resolvers are asked at once. A name is blocked when the security resolver answers only 0.0.0.0. */
export async function checkDomain(host: string, fetcher?: Fetcher): Promise<DomainDns> {
  const [security, plain] = await Promise.all([resolveA(host, "security", fetcher), resolveA(host, "plain", fetcher)]);
  const blocked = security.status === 0 && security.addresses.length > 0 && security.addresses.every((a) => a === "0.0.0.0");
  const addresses = plain.addresses.filter((a) => a !== "0.0.0.0");
  const missing = plain.status === 3 && !blocked;
  const detail = blocked
    ? `the security resolver answered 0.0.0.0 while the ordinary resolver ${plain.status === 0 ? "resolved the name" : "did not"}${security.comment ? ` (${security.comment})` : ""}`
    : missing
      ? "the name does not exist in DNS"
      : security.status === 0
        ? "the security resolver resolved it normally"
        : `the security resolver answered status ${security.status}`;
  return { blocked, missing, addresses, detail };
}
