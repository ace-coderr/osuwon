import { invalidInput, unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { lookup, RESOLVER, TYPES, type Lookup, type RecordType } from "../../osuwon-footing/src/dns.ts";
import { mailDomain, organisational, protection, readDmarc, readMx, readSpf } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const status = (l: Lookup) => (l.state === "ok" ? "NOERROR" : l.state === "no such name" ? "NXDOMAIN" : "FAILED");

export const miner = createMiner<Env>({
  miner: "osuwon-mailguard",
  version: "1.0.0",
  intent: "EMAIL_SECURITY_GENERAL",
  path: "/mailguard",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 12_000,
  browser: true,
  health: () => ({ resolver: RESOLVER }),
  async answer(params, env) {
    const domain = mailDomain(requireText(params, "domain", 260));
    const type = (params.record_type?.trim() || "MX").toUpperCase() as RecordType;
    if (!(type in TYPES)) throw invalidInput(`record_type must be one of ${Object.keys(TYPES).join(", ")}`);
    const selector = params.selector?.trim().toLowerCase() || null;
    if (selector && !/^[a-z0-9_]([a-z0-9_.-]{0,61}[a-z0-9_])?$/.test(selector)) throw invalidInput("selector is not a DKIM selector");

    const ask = (name: string, t: RecordType) => lookup(name, t, env.FETCHER);
    const [asked, txt, mx, own] = await Promise.all([ask(domain, type), ask(domain, "TXT"), ask(domain, "MX"), ask(`_dmarc.${domain}`, "TXT")]);
    // A lookup that failed is not an empty answer: nothing is said about records that could not be read.
    if ([asked, txt, mx, own].some((l) => l.state === "failed")) throw unavailable("the DNS resolver did not answer every lookup; try again shortly");

    const exists = txt.state !== "no such name";
    const spf = readSpf(txt.records);
    let dmarc = readDmarc(own.records);
    const parent = organisational(domain);
    if (exists && !dmarc.present && parent) {
      const above = await ask(`_dmarc.${parent}`, "TXT");
      if (above.state === "failed") throw unavailable("the DNS resolver did not answer every lookup; try again shortly");
      const inherited = readDmarc(above.records, parent);
      if (inherited.present) dmarc = inherited;
    }
    const mail = readMx(mx.records);
    let dkim: Record<string, unknown> = { checked: false, reason: "A DKIM key sits under a selector the sender chooses. Without the selector its presence cannot be checked, and nothing here shows that DKIM is missing." };
    if (selector) {
      const key = await ask(`${selector}._domainkey.${domain}`, "TXT");
      if (key.state === "failed") throw unavailable("the DNS resolver did not answer every lookup; try again shortly");
      const record = key.records.find((r) => /(^|;)\s*p=/i.test(r)) ?? null;
      const revoked = record ? /(^|;)\s*p=\s*(;|$)/i.test(record) : false;
      dkim = { checked: true, selector, present: Boolean(record) && !revoked, record, reason: record ? (revoked ? "The key under this selector has been withdrawn (empty p=)." : "A key is published under this selector.") : "No key under this selector. Another selector may be in use." };
    }

    const level = exists ? protection(spf, dmarc) : null;
    const lookupOk = asked.state === "ok";
    const spoke = !exists
      ? `${domain} does not exist in DNS (NXDOMAIN), so it has no mail records.`
      : `${domain}: ${spf.present ? `SPF ${spf.all === "redirect" ? "redirects to another record" : spf.all ? `ends ${spf.all}` : "says nothing about other senders"}` : "no SPF"}; ${dmarc.present ? `DMARC p=${dmarc.policy ?? "invalid"}${dmarc.inherited_from ? ` (from ${dmarc.inherited_from})` : ""}` : "no DMARC"}; ${mail.null_mx ? "a null MX: it accepts no mail" : mail.present ? `${mail.hosts.length} MX host${mail.hosts.length === 1 ? "" : "s"}` : "no MX record"}. Protection against forged mail: ${level}.`;
    return {
      inputs: { domain, record_type: type, ...(selector && { selector }) },
      sources: [{ name: `Public DNS, asked of Cloudflare's resolver (${RESOLVER})`, url: `https://${RESOLVER}/dns-query?name=${domain}&type=${type}`, date: asked.read_at, licence: "public DNS records" }],
      method: "Reads the domain's DNS records over HTTPS and applies the SPF, DMARC and null MX rules of RFC 7208, 7489 and 7505. Nothing is sent to the domain. No language model.",
      result: {
        lookup_ok: lookupOk,
        domain,
        record_type: type,
        status: status(asked),
        records: asked.records.slice(0, 30),
        ttl: asked.ttl,
        spf,
        dmarc,
        mx: mail,
        dkim,
        protection: level,
        read_at: asked.read_at,
        reason: spoke,
      },
      limits: [
        "Records as the resolver's cache had them at the time shown.",
        "SPF includes and redirects are not followed, so the number of lookups is only what the record itself asks.",
        "A policy says what a receiver is asked to do, not what every receiver does. No message was examined.",
        "DKIM is checked only for a selector you send.",
        "A parent domain is found from a short list of shared suffixes, not the whole public suffix list.",
      ],
    };
  },
});

export default { fetch: miner.fetch };
