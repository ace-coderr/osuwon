// Reading a domain's mail records: SPF (RFC 7208), DMARC (RFC 7489), MX and null MX (RFC 7505), DKIM keys (RFC 6376).
import { invalidInput } from "../../../packages/core/src/errors.ts";

export function mailDomain(raw: string): string {
  const shown = raw.slice(0, 60);
  let text = raw.trim().toLowerCase();
  if (text.includes("://")) {
    try {
      text = new URL(text).hostname;
    } catch {
      throw invalidInput(`"${shown}" is not a domain name`);
    }
  }
  if (text.includes("@")) text = text.slice(text.lastIndexOf("@") + 1);
  text = text.replace(/[>\s]+$/, "").split(/[/?#]/)[0]!.replace(/\.$/, "");
  if (/[^\x00-\x7f]/.test(text)) {
    try {
      text = new URL(`http://${text}`).hostname;
    } catch {
      throw invalidInput(`"${shown}" is not a domain name`);
    }
  }
  const labels = text.split(".");
  if (text.length > 253 || labels.length < 2 || /^[\d.]+$/.test(text) || !labels.every((l) => /^[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9_])?$/.test(l))) throw invalidInput(`"${shown}" is not a domain name`);
  return text;
}

/** Suffixes of two labels under which anyone can register, enough to find a domain's own parent without the whole public list. */
const SHARED = new Set("co.uk org.uk ac.uk gov.uk me.uk ltd.uk plc.uk net.uk sch.uk nhs.uk com.au net.au org.au edu.au gov.au co.nz org.nz govt.nz co.jp ne.jp or.jp ac.jp com.br com.cn com.hk com.mx com.ng org.ng com.pk com.sg com.tr co.in co.za co.kr com.ar com.co workers.dev pages.dev github.io gitlab.io vercel.app netlify.app herokuapp.com appspot.com web.app firebaseapp.com onrender.com azurewebsites.net cloudfront.net".split(" "));

/** The domain DMARC falls back to (the organisational domain), or null when the name is already one. */
export function organisational(domain: string): string | null {
  const labels = domain.split(".");
  const keep = SHARED.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.length > keep ? labels.slice(-keep).join(".") : null;
}

export interface SpfReport {
  present: boolean;
  record: string | null;
  /** "-all", "~all", "?all", "+all", "redirect", or null when the record says nothing about other senders. */
  all: string | null;
  valid: boolean;
  problems: string[];
}

export function readSpf(txt: string[]): SpfReport {
  const records = txt.filter((t) => /^v=spf1(\s|$)/i.test(t));
  if (!records.length) return { present: false, record: null, all: null, valid: false, problems: ["No SPF record: receivers cannot tell which servers may send for this domain."] };
  const record = records[0]!;
  const terms = record.trim().split(/\s+/).slice(1).map((t) => t.toLowerCase());
  const problems: string[] = [];
  if (records.length > 1) problems.push(`${records.length} SPF records: receivers must treat this as an error.`);
  const all = terms.find((t) => /^[+?~-]?all$/.test(t));
  const qualifier = all ? (all === "all" ? "+all" : all) : terms.some((t) => t.startsWith("redirect=")) ? "redirect" : null;
  if (qualifier === "+all") problems.push("+all lets any server send for this domain.");
  if (qualifier === "?all") problems.push("?all says nothing about other servers.");
  if (qualifier === null) problems.push("No all or redirect term: other servers are treated as neutral.");
  const lookups = terms.filter((t) => /^[+?~-]?(include:|exists:|redirect=|a$|a[:/]|mx$|mx[:/]|ptr)/.test(t)).length;
  if (lookups > 10) problems.push(`${lookups} lookups in the record itself, over the limit of 10.`);
  return { present: true, record, all: qualifier, valid: records.length === 1 && lookups <= 10, problems };
}

export interface DmarcReport {
  present: boolean;
  record: string | null;
  policy: string | null;
  subdomain_policy: string | null;
  percent: number | null;
  reports_to: string | null;
  /** The domain the record was read from, when it is the parent's. */
  inherited_from: string | null;
  problems: string[];
}

export function readDmarc(txt: string[], from: string | null = null): DmarcReport {
  const records = txt.filter((t) => /^v=DMARC1(\s*;|\s*$)/i.test(t));
  const none = { present: false, record: null, policy: null, subdomain_policy: null, percent: null, reports_to: null, inherited_from: null };
  if (!records.length) return { ...none, problems: ["No DMARC record: receivers get no instruction for mail that fails the checks."] };
  if (records.length > 1) return { ...none, problems: [`${records.length} DMARC records: receivers ignore them all.`] };
  const record = records[0]!;
  const tags = new Map(record.split(";").map((p) => p.split("=")).filter((p) => p.length > 1).map(([k, ...v]) => [k!.trim().toLowerCase(), v.join("=").trim()]));
  const word = (v: string | undefined) => (v && ["none", "quarantine", "reject"].includes(v.toLowerCase()) ? v.toLowerCase() : null);
  // A subdomain under a parent's record takes the parent's sp, when it has one.
  const policy = (from ? word(tags.get("sp")) : null) ?? word(tags.get("p"));
  const percent = tags.has("pct") ? Number(tags.get("pct")) : null;
  const problems: string[] = [];
  if (!policy) problems.push("The record has no valid p= policy.");
  if (policy === "none") problems.push("p=none only asks for reports: failing mail is not to be blocked.");
  if (percent !== null && percent < 100) problems.push(`The policy is asked for only ${percent}% of mail.`);
  return { present: true, record, policy, subdomain_policy: word(tags.get("sp")), percent, reports_to: tags.get("rua") ?? null, inherited_from: from, problems };
}

export interface MxReport {
  present: boolean;
  hosts: { priority: number; host: string }[];
  null_mx: boolean;
}

export function readMx(records: string[]): MxReport {
  const hosts = records.map((r) => r.trim().split(/\s+/)).filter((p) => p.length === 2).map(([p, h]) => ({ priority: Number(p), host: h!.replace(/\.$/, "").toLowerCase() || "." })).sort((a, b) => a.priority - b.priority);
  return { present: hosts.length > 0, hosts, null_mx: hosts.length === 1 && hosts[0]!.host === "." };
}

export function protection(spf: SpfReport, dmarc: DmarcReport): "enforced" | "partial" | "none" {
  if (dmarc.policy === "reject" || dmarc.policy === "quarantine") return spf.present && spf.all !== "+all" && (dmarc.percent ?? 100) === 100 ? "enforced" : "partial";
  return spf.present || dmarc.present ? "partial" : "none";
}

const shorten = (s: string) => (s.length <= 90 ? s : `${s.slice(0, 89)}…`);

/** What a lookup found, as the end of the sentence that says whether it succeeded. */
export function found(type: string, domain: string, records: string[], lookupOk: boolean, dmarc: DmarcReport): string {
  if (type === "DMARC" && !records.length) {
    const none = lookupOk ? `_dmarc.${domain} holds no DMARC record` : `there is no _dmarc.${domain}`;
    return `${none}, so ${domain} publishes no DMARC record of its own${dmarc.inherited_from ? `; the policy of ${dmarc.inherited_from} applies` : ""}.`;
  }
  if (!records.length) return `${domain} has no ${type} record.`;
  if (type === "SPF") return `its SPF record is "${shorten(records[0]!)}".${records.length > 1 ? ` There are ${records.length}, which receivers treat as an error.` : ""}`;
  if (type === "DMARC") return `the record at _dmarc.${domain} is "${shorten(records[0]!)}".`;
  if (type === "MX" && readMx(records).null_mx) return `a null MX record, so ${domain} accepts no mail.`;
  const shown = records.slice(0, 3).map((r) => shorten(r.replace(/\.$/, "")));
  return `${records.length} ${type} record${records.length === 1 ? "" : "s"}${type === "TXT" ? "." : `: ${shown.join(", ")}${records.length > 3 ? " and more" : ""}.`}`;
}
