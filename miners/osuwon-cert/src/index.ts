import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { judge, parseHost, platformVerdict, type Platform } from "./logic.ts";
import { HandshakeError, hedged, readServedChain, type Connect } from "./tls.ts";
import { parseCertificate, type Certificate } from "./x509.ts";

export interface Env extends CoreEnv {
  /** Test seams. In production the Worker uses fetch() and Cloudflare's TCP sockets. */
  FETCHER?: Fetcher;
  CONNECT?: Connect;
}

const WAIT_MS = 7_000;
/** A silent server is read again beside the first try; every read gives up at the same moment. Waiting costs no CPU time. */
const MORE_READS_AT_MS = [2_000, 4_000];
const READS_END_MS = 8_500;

/** A plain TCP socket: no TLS from the platform, because tls.ts speaks the first part of the handshake itself. */
const tcp: Connect = async (host) => {
  const { connect } = await import("cloudflare:sockets");
  return connect({ hostname: host, port: 443 }, { secureTransport: "off", allowHalfOpen: false });
};

async function platformCheck(host: string, fetcher: Fetcher): Promise<{ platform: Platform; detail: string }> {
  try {
    const response = await fetcher(`https://${host}/`, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(WAIT_MS) });
    await response.body?.cancel();
    const platform = platformVerdict(response.status);
    return { platform, detail: platform === "rejected" ? "Cloudflare rejected the certificate (status 526)" : platform === "accepted" ? `Cloudflare completed the TLS handshake and got a reply (status ${response.status})` : `no verdict: Cloudflare reported status ${response.status}` };
  } catch {
    return { platform: "unknown", detail: "no verdict: the request did not complete" };
  }
}

async function served(host: string, connect: Connect): Promise<{ chain: Certificate[] | null; detail: string }> {
  try {
    const chain = (await hedged((at) => readServedChain(host, connect, READS_END_MS - at), MORE_READS_AT_MS)).slice(0, 8).map(parseCertificate);
    return { chain, detail: `read ${chain.length} certificate(s) the server presented` };
  } catch (error) {
    return { chain: null, detail: error instanceof HandshakeError ? error.message : "the certificate could not be decoded" };
  }
}

export const miner = createMiner<Env>({
  miner: "osuwon-cert",
  version: "1.0.0",
  intent: "SSL_VERIFICATION_CERT",
  path: "/cert",
  maxBodyBytes: 4_000,
  perMinute: 60,
  deadlineMs: 14_000,
  browser: true,
  health: () => ({}),
  async answer(params, env) {
    const host = parseHost(requireText(params, "host", 300));
    const [trust, read] = await Promise.all([platformCheck(host, env.FETCHER ?? ((u, init) => fetch(u, init))), served(host, env.CONNECT ?? tcp)]);
    const now = new Date();
    const verdict = judge(host, trust.platform, read.chain, now);
    const leaf = read.chain?.[0];
    return {
      inputs: { host },
      sources: [
        { name: `The TLS handshake of ${host} itself`, date: now.toISOString(), licence: "no third-party data: the certificate is what the server presents to anyone who connects" },
        { name: "Cloudflare's certificate verification of outbound requests", url: "https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-526/", licence: "a platform check, not a data source" },
      ],
      method: "Two looks at the server, both live: a request through Cloudflare, which refuses an untrusted certificate with status 526, and a TLS 1.2 handshake read as far as the certificate, which gives the issuer, names and dates. No third-party database and no language model.",
      result: {
        certificate_valid: verdict.valid,
        verdict: verdict.valid ? "valid" : "invalid",
        host,
        reason_code: verdict.reason_code,
        reason: verdict.reason,
        problems: verdict.problems,
        certificate: leaf
          ? {
              subject: leaf.subject.cn,
              issuer: leaf.issuer.cn,
              issuer_organisation: leaf.issuer.org,
              not_before: leaf.notBefore.toISOString(),
              not_after: leaf.notAfter.toISOString(),
              days_to_expiry: Math.floor((leaf.notAfter.getTime() - now.getTime()) / 86_400_000),
              names: leaf.names.slice(0, 20),
              names_total: leaf.names.length,
              chain_length: read.chain!.length,
            }
          : null,
        certificate_note: leaf ? null : read.detail,
        checks: [
          { check: "Cloudflare verification", ran: trust.platform !== "unknown", passed: trust.platform === "unknown" ? null : trust.platform === "accepted", detail: trust.detail },
          { check: "certificate read from the handshake", ran: Boolean(leaf), passed: leaf ? verdict.problems.length === 0 || verdict.reason_code === "untrusted" : null, detail: read.detail },
        ],
      },
      limits: [
        "Trust is decided by Cloudflare's verification. Revocation is not checked.",
        "The certificate is read with TLS 1.2 from one Cloudflare location. It cannot be read from a server that accepts only TLS 1.3, or from a host behind Cloudflare; the answer then says so.",
        "For a host behind Cloudflare, the verification may not examine the certificate its visitors see.",
        "Only port 443. The answer holds for the moment it was made.",
      ],
    };
  },
});

export default { fetch: miner.fetch };
