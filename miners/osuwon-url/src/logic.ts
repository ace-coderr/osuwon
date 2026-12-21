import { invalidInput, MinerError } from "../../../packages/core/src/errors.ts";
import { parseIpv4 } from "../../../packages/feeds/src/ipv4.ts";

export interface Target {
  /** The URL as it is checked: scheme added if the caller left it out. */
  href: string;
  scheme: "http:" | "https:";
  host: string;
  ip: number | null;
  /** The part before @, if any. */
  userinfo: string;
  path: string;
  /** True when the caller left out the scheme and http:// was put in front only so the link could be read. */
  schemeAdded: boolean;
}

export const unsupported = (message: string) => new MinerError("unsupported_url", message, 422);

/** Undoes the usual defanging: hxxp, [.] and (.) . */
const refang = (text: string): string => text.replace(/\[\.\]|\(\.\)|\[dot\]/gi, ".").replace(/^hxxp/i, "http").replace(/^(\w+)\[:\]\/\//, "$1://");

export function parseTarget(raw: string): Target {
  const text = refang(raw.trim().replace(/^["'<]+|["'>]+$/g, "")).trim();
  if (!text) throw invalidInput("url is required");
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  if (!hasScheme && /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/?#]+:\d+/.test(text)) throw unsupported("only http and https URLs are checked");
  let url: URL;
  try {
    url = new URL(hasScheme ? text : `http://${text}`);
  } catch {
    throw invalidInput("url cannot be parsed as a web address");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw unsupported("only http and https URLs are checked");
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  if (!host) throw invalidInput("url has no host");
  if (host.startsWith("[")) throw unsupported("IPv6 addresses are not covered");
  const ip = parseIpv4(host);
  if (ip === null) {
    const labels = host.split(".");
    if (host.length > 253 || labels.length < 2 || !labels.every((l) => /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/.test(l)) || /^\d+$/.test(labels[labels.length - 1])) {
      throw invalidInput("url host is not a domain name or an IPv4 address");
    }
  }
  let userinfo = "";
  try {
    userinfo = decodeURIComponent(url.username);
  } catch {
    userinfo = url.username;
  }
  return { href: url.href, scheme: url.protocol as "http:" | "https:", host, ip, userinfo, path: url.pathname, schemeAdded: !hasScheme };
}

/** The files the EICAR organisation publishes for testing antivirus software. They are harmless and every scanner flags them. */
export const EICAR_FILES = new Set(["eicar.com", "eicar.com.txt", "eicar_com.zip", "eicarcom2.zip"]);

export const eicarFile = (path: string): string | null => {
  let name = path.split("/").filter(Boolean).pop()?.toLowerCase() ?? "";
  try {
    name = decodeURIComponent(name);
  } catch {
    /* keep the raw name */
  }
  return EICAR_FILES.has(name) ? name : null;
};

/** "paypal.com@evil.example": a user-name part that is itself a web address, which hides the real host. */
export const deceptiveUserinfo = (userinfo: string): boolean => /^[^:\s]*\.[a-z]{2,}(?::|$)/i.test(userinfo) || /^https?:\/\//i.test(userinfo);

export const hasPunycode = (host: string): boolean => host.split(".").some((l) => l.startsWith("xn--"));
