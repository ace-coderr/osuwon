import { invalidInput, MinerError } from "../../../packages/core/src/errors.ts";
import { parseIpv4 } from "../../../packages/feeds/src/ipv4.ts";

export type Kind = "ipv4" | "domain" | "hash" | "cve";

export interface Indicator {
  kind: Kind;
  /** The normalised value that is looked up. */
  value: string;
  hash?: "md5" | "sha1" | "sha256";
  ip?: number;
  /** What was changed on the way in, e.g. a URL reduced to its host. */
  note?: string;
}

export const unsupported = (message: string) => new MinerError("unsupported_indicator", message, 422);

const HASH_BY_LENGTH: Record<number, "md5" | "sha1" | "sha256"> = { 32: "md5", 40: "sha1", 64: "sha256" };

/** Undoes the usual defanging: hxxp, [.] and (.) . */
export const refang = (text: string): string =>
  text.replace(/\[\.\]|\(\.\)|\[dot\]/gi, ".").replace(/^hxxp/i, "http").replace(/^(\w+)\[:\]\/\//, "$1://");

/** A host name as DNS sees it: lower case, ASCII (punycode), no trailing dot, labels of valid length. Null if it is not one. */
export function cleanHost(raw: string): string | null {
  let host = raw.trim().toLowerCase().replace(/\.$/, "");
  if (!host || host.length > 253 || /[\s/\\?#@:%]/.test(host)) return null;
  try {
    host = new URL(`http://${host}`).hostname;
  } catch {
    return null;
  }
  const labels = host.split(".");
  if (labels.length < 2) return null;
  if (!labels.every((l) => l.length >= 1 && l.length <= 63 && /^[a-z0-9_]([a-z0-9_-]*[a-z0-9_])?$/.test(l))) return null;
  // A name whose last label is all digits is a malformed address, not a domain.
  if (/^\d+$/.test(labels[labels.length - 1])) return null;
  return host;
}

export function parseIndicator(raw: string): Indicator {
  let text = refang(raw.trim().replace(/^["'<\[]+|["'>\]]+$/g, "")).trim();
  if (!text) throw invalidInput("indicator is required");

  const cve = /^cve-(\d{4})-(\d{4,})$/i.exec(text);
  if (cve) return { kind: "cve", value: `CVE-${cve[1]}-${cve[2]}` };

  if (/^[0-9a-f]+$/i.test(text) && HASH_BY_LENGTH[text.length]) return { kind: "hash", value: text.toLowerCase(), hash: HASH_BY_LENGTH[text.length] };

  const ip = parseIpv4(text);
  if (ip !== null) return { kind: "ipv4", value: text, ip };

  let note: string | undefined;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || text.includes("/")) {
    let url: URL;
    try {
      url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`);
    } catch {
      throw invalidInput("indicator looks like a URL but cannot be parsed");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") throw unsupported("only http and https URLs can be reduced to a host");
    text = url.hostname.replace(/^\[|\]$/g, "");
    note = "A URL was given; only its host was checked.";
    const hostIp = parseIpv4(text);
    if (hostIp !== null) return { kind: "ipv4", value: text, ip: hostIp, note };
  }

  if (text.includes(":") && /^[0-9a-f:.]+$/i.test(text)) throw unsupported("IPv6 addresses are not covered: no keyless, licensed IPv6 feed is used");
  const host = cleanHost(text);
  if (host) return { kind: "domain", value: host, note };
  throw unsupported("send an IPv4 address, a domain, a URL, a file hash (MD5, SHA-1 or SHA-256) or a CVE identifier; named actors and other text are not covered");
}
