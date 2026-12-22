import { invalidInput, MinerError } from "../../../packages/core/src/errors.ts";
import { isDnsName } from "../../../packages/feeds/src/doh.ts";
import { covers, type Certificate } from "./x509.ts";

const PRIVATE = /(^|\.)(localhost|local|internal|test|invalid|example|onion|arpa|lan|home|corp)$/;

/** The host name in what was sent: a bare name, or a link to it. Only public DNS names on port 443. */
export function parseHost(input: string): string {
  const text = input.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw invalidInput("host must be a domain name, for example example.com");
  }
  if (url.username || url.password) throw invalidInput("host must not carry a user name or password");
  if (url.port && url.port !== "443") throw invalidInput("only port 443 is checked");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (/^[\d.]+$/.test(host) || host.startsWith("[")) throw invalidInput("send a domain name, not an IP address");
  if (!host.includes(".") || PRIVATE.test(host) || !isDnsName(host)) throw invalidInput("host must be a public domain name, for example example.com");
  return host;
}

export type Platform = "accepted" | "rejected" | "unknown";

/** What Cloudflare's status for a request says about the certificate. 526 is its "invalid certificate"; the other 52x and 530 are failures before any verdict. */
export function platformVerdict(status: number): Platform {
  if (status === 526) return "rejected";
  if ((status >= 520 && status <= 527) || status === 530) return "unknown";
  return "accepted";
}

export type Reason = "valid" | "expired" | "not_yet_valid" | "wrong_host" | "self_signed" | "incomplete_chain" | "chain_expired" | "untrusted" | "unknown";

export interface Judgement {
  valid: boolean;
  reason_code: Reason;
  reason: string;
  problems: Reason[];
}

const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Cloudflare decides trust. What was read from the certificate explains a refusal, and a certificate that is plainly expired, not yet
 * valid, for another name, self-signed or served without its intermediate is invalid whatever the platform said.
 */
export function judge(host: string, platform: Platform, chain: Certificate[] | null, now: Date): Judgement {
  const leaf = chain?.[0];
  const problems: Reason[] = [];
  const say: Partial<Record<Reason, string>> = {};
  if (leaf) {
    if (leaf.notAfter < now) (problems.push("expired"), (say.expired = `the certificate expired on ${day(leaf.notAfter)}`));
    if (leaf.notBefore > now) (problems.push("not_yet_valid"), (say.not_yet_valid = `the certificate is not valid before ${day(leaf.notBefore)}`));
    if (!covers(leaf.names, host)) (problems.push("wrong_host"), (say.wrong_host = `the certificate does not cover ${host}; it names ${leaf.names.slice(0, 3).join(", ") || leaf.subject.cn || "no host"}`));
    if (leaf.selfIssued && chain!.length === 1) (problems.push("self_signed"), (say.self_signed = "the certificate is self-signed: it names itself as its issuer"));
    // No public root signs server certificates directly, so a certificate sent alone is missing the link to one. Cloudflare and most
    // browsers fetch it themselves; strict clients do not, and refuse the connection.
    if (!leaf.selfIssued && chain!.length === 1) (problems.push("incomplete_chain"), (say.incomplete_chain = "the server sends its certificate without the intermediate that links it to a trusted root, which strict clients refuse even where a browser fills the gap"));
  }
  const hard = problems.length > 0;
  if (!hard && platform === "accepted") {
    return { valid: true, reason_code: "valid", problems, reason: leaf ? `${host} presents a certificate from ${leaf.issuer.org ?? leaf.issuer.cn ?? "an unnamed issuer"}, valid until ${day(leaf.notAfter)}, and Cloudflare accepted it.` : `Cloudflare accepted the certificate of ${host}. Its details could not be read from here.` };
  }
  if (!hard && platform === "unknown") {
    throw new MinerError("host_unreachable", `no TLS verdict for ${host}: it did not answer, its name does not resolve or the handshake failed. Nothing is guessed`, 422, true);
  }
  if (!hard) {
    const old = chain?.slice(1).find((c) => c.notAfter < now);
    if (old) return { valid: false, reason_code: "chain_expired", problems: ["chain_expired"], reason: `Cloudflare rejected the certificate of ${host}, and a certificate in its chain expired on ${day(old.notAfter)}.` };
    if (!leaf) return { valid: false, reason_code: "unknown", problems, reason: `Cloudflare rejected the certificate of ${host}. It could not be read from here, so the reason cannot be determined.` };
    return { valid: false, reason_code: "untrusted", problems: ["untrusted"], reason: `Cloudflare rejected the certificate of ${host}: its chain does not lead to a trusted authority. It may be a private or unknown authority, a missing intermediate or a revocation; which one cannot be told from here.` };
  }
  return { valid: false, reason_code: problems[0], problems, reason: `The certificate of ${host} is not valid: ${problems.map((p) => say[p]).join("; ")}.` };
}
