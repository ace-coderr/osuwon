import { invalidInput, tooLarge } from "../../../packages/core/src/errors.ts";
import { isDnsName } from "../../../packages/feeds/src/doh.ts";
import { host, lookup, type Lookup, type RecordType } from "./dns.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { findProviders, forwards, matchRecord, vendorNamed, type Kind } from "./providers.ts";
import { findRange, type Ranges } from "./ranges.ts";

export const MAX_DOMAINS = 6;
/** Cloudflare's free plan allows 50 outgoing calls a request. What the domains' own lookups leave under 46 is shared between them for SPF includes. */
export const MAX_CALLS = 46;
const MAX_FOLLOWED_EACH = 12;
const MAX_DEPTH = 3;
/** AAAA records are read as well as A records up to this many domains; beyond it the calls would leave none for SPF includes. */
export const AAAA_DOMAINS = 4;

export const EXPOSURE = "A dependency is possible exposure, not evidence of an attack, outage or loss.";

export type Strength = "in use now" | "authorised to send email" | "verified at some point";
const RANK: Record<Strength, number> = { "in use now": 3, "authorised to send email": 2, "verified at some point": 1 };
export type Layer = "dns hosting" | "incoming mail" | "email sending" | "web delivery" | "domain verification";

export interface Finding {
  layer: Layer;
  record_type: "NS" | "MX" | "SPF" | "CNAME" | "TXT" | "A" | "AAAA";
  /** The name that was looked up, or the owner of the record. */
  name: string;
  /** The organisation's own name the record was read for: the domain, or its www name. */
  hostname: string;
  /** The record as the resolver gave it. For SPF it is the term; the whole record is in spf_records under the same name. */
  record: string;
  /** Further records of the same kind at the same name that point at the same service. */
  also?: string[];
  /** The part of the record the provider was read from. */
  match: string;
  provider: string | null;
  service: string | null;
  strength: Strength;
  /** For an address in a published range: "edge" for CDN and global ranges, else the region the list gives. */
  region?: string;
  /** The range the address falls in, as the provider lists it. */
  range?: { prefix: string; service: string; region: string | null };
  /** Seconds left in the resolver's cache when read; the published TTL is this or higher. */
  ttl: number | null;
  read_at: string;
  /** For SPF read through includes: the chain of names that led here. */
  via?: string[];
  note?: string;
}

// ---------- the domains asked about

const SUFFIXES = new Set(("com.au net.au org.au gov.au edu.au asn.au id.au nsw.gov.au vic.gov.au qld.gov.au wa.gov.au sa.gov.au tas.gov.au nt.gov.au act.gov.au " +
  "co.uk org.uk gov.uk ac.uk me.uk co.nz org.nz net.nz govt.nz com.ng gov.ng org.ng edu.ng co.za org.za gov.za com.br co.jp co.in gov.in com.sg gov.sg com.hk co.ke com.gh").split(" "));
const RESERVED = new Set(["localhost", "local", "internal", "invalid", "test", "example", "onion", "arpa", "lan", "home"]);

const suffixLabels = (labels: string[]) => {
  for (let n = Math.min(3, labels.length); n > 1; n--) if (SUFFIXES.has(labels.slice(-n).join("."))) return n;
  return 1;
};
export const isSubdomain = (domain: string) => {
  const labels = domain.split(".");
  return labels.length > suffixLabels(labels) + 1;
};

export function parseDomain(raw: string): string {
  const shown = raw.slice(0, 60);
  let text = raw.trim().toLowerCase();
  if (text.includes("@")) throw invalidInput(`"${shown}" looks like an email address; send the domain only`);
  if (text.includes("://")) {
    try {
      text = new URL(text).hostname;
    } catch {
      throw invalidInput(`"${shown}" is not a domain name`);
    }
  }
  text = text.split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/\.$/, "");
  if (/[^\x00-\x7f]/.test(text)) {
    try {
      text = new URL(`http://${text}`).hostname;
    } catch {
      throw invalidInput(`"${shown}" is not a domain name`);
    }
  }
  const labels = text.split(".");
  if (/^[\d.]+$/.test(text) || text.includes(":") || text.startsWith("[")) throw invalidInput(`"${shown}" is an address; send a domain name`);
  if (labels.length < 2 || !isDnsName(text) || text.includes("_")) throw invalidInput(`"${shown}" is not a domain name; send something like example.org`);
  if (RESERVED.has(labels[labels.length - 1])) throw invalidInput(`"${shown}" is a reserved or private name`);
  if (SUFFIXES.has(text)) throw invalidInput(`"${shown}" is a public suffix, not one organisation's domain`);
  if (text.startsWith("www.") && labels.length > suffixLabels(labels) + 1) return text.slice(4);
  return text;
}

export function parseDomains(raw: string): string[] {
  const parts = raw.split(/[\s,;]+/).filter(Boolean);
  if (parts.length === 0) throw invalidInput("domains is required: 1 to 6 domain names, separated by commas");
  const domains = [...new Set(parts.map(parseDomain))];
  if (domains.length > MAX_DOMAINS) throw tooLarge(`${domains.length} domains were sent; the limit is ${MAX_DOMAINS}`);
  return domains;
}

// ---------- SPF

export interface Spf {
  includes: string[];
  redirect: string | null;
  /** Hosts named by a:, mx: and exists: terms. */
  hosts: { term: string; host: string }[];
  addresses: number;
  /** Names built per message; only their fixed ending can be read. */
  macros: { term: string; suffix: string }[];
}

export const isSpf = (txt: string) => /^v=spf1(\s|$)/i.test(txt);

/** Only terms that let a sender pass are read; a term marked "-", "~" or "?" permits nothing. */
export function parseSpf(txt: string): Spf {
  const out: Spf = { includes: [], redirect: null, hosts: [], addresses: 0, macros: [] };
  let hasAll = false;
  for (const term of txt.trim().split(/\s+/).slice(1)) {
    const lower = term.toLowerCase();
    if (/^[+\-~?]?all$/.test(lower)) hasAll = true;
    const m = lower.match(/^(\+?)(include|a|mx|exists|ptr):(.+)$/);
    const r = lower.match(/^redirect=(.+)$/);
    if (/^\+?ip[46]:/.test(lower)) out.addresses++;
    if (r) out.redirect = host(r[1]);
    if (!m) continue;
    const target = host(m[3].split("/")[0]);
    if (target.includes("%{")) {
      const suffix = target.slice(target.lastIndexOf("}") + 1).replace(/^\./, "");
      if (suffix.includes(".") && isDnsName(suffix)) out.macros.push({ term: `${m[2]}:${target}`, suffix });
    } else if (!isDnsName(target)) continue;
    else if (m[2] === "include") out.includes.push(target);
    else out.hosts.push({ term: `${m[2]}:${target}`, host: target });
  }
  if (hasAll || out.redirect?.includes("%{")) out.redirect = null;
  else if (out.redirect && !isDnsName(out.redirect)) out.redirect = null;
  return out;
}

// ---------- reading one request

type State = "found" | "none" | "lookup failed" | "not looked up";

export interface Organisation {
  domain: string;
  state: "read" | "no such domain" | "could not be read";
  lookups: Record<"NS" | "MX" | "TXT" | "CNAME" | "A", State>;
  /** The two web names read, and whether an address lookup of either failed. */
  web: { hostname: string; failed: boolean }[];
  /** When the domain's records were read. */
  read_at: string;
  records: Finding[];
  /** Each SPF record read, once. */
  spf_records: { name: string; record: string; ttl: number | null; read_at: string }[];
  /** TXT records that match nothing in the list, shortened. Who they belong to is unknown. */
  unrecognised_txt: string[];
  notes: string[];
}

const state = (l: Lookup, count = l.records.length): State => (l.state === "failed" ? "lookup failed" : count ? "found" : "none");

function finding(layer: Layer, type: Finding["record_type"], name: string, record: string, match: string, kind: Kind, value: string, strength: Strength, from: { ttl: number | null; read_at: string }, domain: string, via?: string[]): Finding {
  const p = matchRecord(kind, value);
  const own = !p && kind !== "txt" && (value === domain || value.endsWith(`.${domain}`));
  return {
    layer, record_type: type, name, hostname: domain, record: record.slice(0, 600), match: match.slice(0, 200),
    provider: p?.vendor ?? null, service: p?.service ?? null, strength, ttl: from.ttl, read_at: from.read_at,
    ...(via && { via }), ...(own && { note: "a name under the domain itself; DNS does not say who runs it" }),
  };
}

/** An address, and the published range it falls in. No match means the operator is unknown, not that there is none. */
function addressed(type: "A" | "AAAA", name: string, hostname: string, address: string, from: { ttl: number | null; read_at: string }, ranges: Ranges | null): Finding {
  const m = ranges ? findRange(ranges, address) : null;
  const service = m && (m.provider === "Cloudflare" ? "Cloudflare network" : m.listed_service.startsWith("CLOUDFRONT") ? "Amazon CloudFront" : "Amazon Web Services hosting");
  return {
    layer: "web delivery", record_type: type, name, hostname, record: address, match: m?.prefix ?? address,
    provider: m?.provider ?? null, service, strength: "in use now", ttl: from.ttl, read_at: from.read_at,
    ...(m ? { region: m.region, range: { prefix: m.prefix, service: m.listed_service, region: m.listed_region } }
      : { note: ranges ? "unknown: the address is in none of the range lists read" : "unknown: the range lists could not be loaded" }),
  };
}

/** Records that say the same thing are kept as one finding. Records with no known provider stay apart, since their targets differ. */
function grouped(records: Finding[]): Finding[] {
  const by = new Map<string, Finding>();
  const out: Finding[] = [];
  for (const f of records) {
    // Several addresses of one name from one place are one finding, whether or not the place is known.
    const address = f.record_type === "A" || f.record_type === "AAAA";
    const key = `${f.record_type} ${f.hostname} ${f.name} ${f.service} ${f.strength} ${f.region ?? ""}`;
    const first = f.provider || address ? by.get(key) : undefined;
    if (first) (first.also ??= []).push(f.record.slice(0, 120));
    else {
      out.push(f);
      if (f.provider || address) by.set(key, f);
    }
  }
  return out;
}

/** Longest the lookups of one question may take together: past it, what was read is answered and the rest is said to be unread. */
export const LOOKUP_BUDGET_MS = 8000;

async function readDomain(domain: string, ask: (name: string, type: RecordType) => Promise<Lookup>, follow: { left: number }, types: ("A" | "AAAA")[], ranges: Ranges | null, until: number): Promise<Organisation> {
  const webNames = [domain, `www.${domain}`];
  const [ns, mx, txt, ...web] = await Promise.all([ask(domain, "NS"), ask(domain, "MX"), ask(domain, "TXT"), ...webNames.flatMap((n) => types.map((t) => ask(n, t)))]);
  const records: Finding[] = [];
  const notes: string[] = [];

  for (const data of ns.records) {
    const target = host(data);
    records.push(finding("dns hosting", "NS", domain, data, target, "ns", target, "in use now", ns, domain));
  }
  for (const data of mx.records) {
    const target = host(data.trim().split(/\s+/)[1] ?? "");
    if (!target) notes.push("The MX record is null: the domain says it accepts no email.");
    else records.push(finding("incoming mail", "MX", domain, data, target, "mx", target, "in use now", mx, domain));
  }
  // The apex and the www name are read apart: they can sit with different providers.
  const seen = new Set<string>();
  const webRead = webNames.map((hostname, i) => {
    const answers = web.slice(i * types.length, (i + 1) * types.length);
    for (const l of answers) {
      for (const c of l.cnames) {
        if (seen.has(`${hostname} ${c.name} ${c.target}`)) continue;
        seen.add(`${hostname} ${c.name} ${c.target}`);
        records.push({ ...finding("web delivery", "CNAME", c.name, c.target, c.target, "cname", c.target, "in use now", { ttl: c.ttl, read_at: l.read_at }, domain), hostname });
      }
      const owner = l.cnames.at(-1)?.target ?? hostname;
      for (const address of l.records) records.push(addressed(l.type as "A" | "AAAA", owner, hostname, address, l, ranges));
    }
    const failed = answers.some((l) => l.state === "failed");
    if (failed) notes.push(`An address lookup of ${hostname} failed.`);
    return { hostname, failed };
  });

  // Every record is read: "No SPF record." is said only when all of them were.
  const texts = txt.records;
  const spfs = texts.filter(isSpf);
  if (spfs.length > 1) notes.push(`The domain has ${spfs.length} SPF records, which mail servers treat as an error; all were read.`);
  if (txt.state === "ok" && spfs.length === 0) notes.push("No SPF record.");
  const unrecognised: string[] = [];
  for (const record of texts) {
    if (isSpf(record)) continue;
    const p = matchRecord("txt", record);
    if (!p) unrecognised.push(record.length > 80 ? `${record.slice(0, 77)}...` : record);
    else records.push(finding("domain verification", "TXT", domain, record, p.txt!.find((t) => record.toLowerCase().includes(t)) ?? record.slice(0, 60), "txt", record, "verified at some point", txt, domain));
  }

  // SPF: each permitted sender, then the includes that name no known provider, a few levels down.
  let addresses = 0;
  let skipped = 0;
  const spfRead: Organisation["spf_records"] = [];
  const visited = new Set<string>([domain]);
  let level: { name: string; record: string; ttl: number | null; read_at: string; via: string[] }[] = spfs.map((record) => ({ name: domain, record, ttl: txt.ttl, read_at: txt.read_at, via: [domain] }));
  for (let depth = 0; level.length && depth <= MAX_DEPTH; depth++) {
    const next: { name: string; via: string[] }[] = [];
    for (const s of level) {
      const spf = parseSpf(s.record);
      spfRead.push({ name: s.name, record: s.record.slice(0, 1200), ttl: s.ttl, read_at: s.read_at });
      addresses += spf.addresses;
      const chain = depth ? s.via : undefined;
      for (const m of spf.macros) {
        records.push({ ...finding("email sending", "SPF", s.name, m.term, m.term, "spf", m.suffix, "authorised to send email", s, domain, chain), note: "the name is built per message; the provider is read from its fixed ending" });
      }
      for (const target of [...spf.includes, ...(spf.redirect ? [spf.redirect] : [])]) {
        const term = target === spf.redirect ? `redirect=${target}` : `include:${target}`;
        const f = finding("email sending", "SPF", s.name, term, term, "spf", target, "authorised to send email", s, domain, chain);
        records.push(f);
        if ((f.provider && !forwards(target)) || visited.has(target)) continue;
        visited.add(target);
        next.push({ name: target, via: [...s.via, target] });
      }
      for (const h of spf.hosts) {
        records.push(finding("email sending", "SPF", s.name, h.term, h.term, "spf", h.host, "authorised to send email", s, domain, chain));
      }
    }
    if (depth === MAX_DEPTH) {
      skipped += next.length;
      break;
    }
    const allowed = Date.now() < until ? next.slice(0, Math.max(0, follow.left)) : [];
    skipped += next.length - allowed.length;
    follow.left -= allowed.length;
    const answers = await Promise.all(allowed.map(async (n) => ({ ...n, l: await ask(n.name, "TXT") })));
    level = answers.flatMap(({ name, via, l }) => {
      if (l.state === "failed") notes.push(`The SPF include ${name} could not be read.`);
      const all = l.records.filter(isSpf);
      if (all.length > 1) notes.push(`${name} has ${all.length} SPF records, which mail servers treat as an error; all were read.`);
      return all.map((record) => ({ name, record, ttl: l.ttl, read_at: l.read_at, via }));
    });
  }
  if (skipped) notes.push(`${skipped} SPF include(s) were not followed (the limit on lookups, depth or time was reached).`);
  if (addresses) notes.push(`SPF also lists ${addresses} address range(s) directly; they are not traced to a provider.`);

  const all = [ns, mx, txt];
  const failed = all.every((l) => l.state === "failed");
  const gone = !failed && all.every((l) => l.state === "no such name" || l.state === "failed");
  if (gone) notes.push("This domain does not exist in DNS.");
  const lookups = {
    NS: state(ns), MX: state(mx), TXT: state(txt),
    CNAME: web.every((l) => l.state === "failed") ? "lookup failed" as State : seen.size ? "found" as State : "none" as State,
    A: webRead.some((w) => w.failed) ? "lookup failed" as State : web.some((l) => l.records.length) ? "found" as State : "none" as State,
  };
  if (ns.state === "ok" && ns.records.length === 0 && isSubdomain(domain)) notes.push("No NS records at this name: it sits inside a parent zone, so its DNS host is the parent's.");
  return { domain, state: failed ? "could not be read" : gone ? "no such domain" : "read", lookups, web: webRead, read_at: ns.read_at, records: grouped(records), spf_records: spfRead, unrecognised_txt: unrecognised, notes: [...new Set(notes)] };
}

export async function readDomains(domains: string[], fetcher?: Fetcher, ranges: Ranges | null = null, budgetMs = LOOKUP_BUDGET_MS): Promise<Organisation[]> {
  const until = Date.now() + budgetMs;
  const cache = new Map<string, Promise<Lookup>>();
  const ask = (name: string, type: RecordType) => {
    const key = `${type} ${name}`;
    let found = cache.get(key);
    // A lookup still waiting when the time is up fails, and the answer says which.
    if (!found) cache.set(key, (found = lookup(name, type, fetcher, Math.max(1, Math.min(3000, until - Date.now())))));
    return found;
  };
  // The include allowance is split between the domains, so the first cannot use it all.
  const types: ("A" | "AAAA")[] = domains.length <= AAAA_DOMAINS ? ["A", "AAAA"] : ["A"];
  const own = domains.length * (3 + 2 * types.length);
  const each = Math.min(MAX_FOLLOWED_EACH, Math.floor((MAX_CALLS - own) / domains.length));
  return Promise.all(domains.map((d) => readDomain(d, ask, { left: each }, types, ranges, until)));
}

// ---------- putting domains side by side

export const strongest = (findings: Finding[]): Strength => findings.reduce<Strength>((best, f) => (RANK[f.strength] > RANK[best] ? f.strength : best), "verified at some point");

export interface Provided {
  provider: string;
  services: string[];
  strength: Strength;
  records: Finding[];
}

/** One entry per provider of a domain, strongest first. */
export function providersOf(org: Organisation): Provided[] {
  const by = new Map<string, Finding[]>();
  for (const f of org.records) if (f.provider) by.set(f.provider, [...(by.get(f.provider) ?? []), f]);
  return [...by].map(([provider, records]) => ({
    provider,
    services: [...new Set(records.map((r) => r.service!))],
    strength: strongest(records),
    records,
  })).sort((a, b) => RANK[b.strength] - RANK[a.strength] || a.provider.localeCompare(b.provider));
}

export function sharedProviders(orgs: Organisation[]) {
  const by = new Map<string, { domain: string; strength: Strength }[]>();
  for (const org of orgs) {
    for (const p of providersOf(org)) by.set(p.provider, [...(by.get(p.provider) ?? []), { domain: org.domain, strength: p.strength }]);
  }
  return [...by]
    .filter(([, list]) => list.length > 1)
    .map(([provider, list]) => {
      const at = (s: Strength) => list.filter((l) => l.strength === s).map((l) => l.domain);
      const use = at("in use now");
      const may = at("authorised to send email");
      return {
        provider,
        domains: list.map((l) => l.domain),
        /** What at least two of the domains can be said to have in common. */
        strength: (use.length > 1 ? "in use now" : use.length + may.length > 1 ? "authorised to send email" : "verified at some point") as Strength,
        in_use_now: use,
        authorised_to_send_email: may,
        verification_record_only: at("verified at some point"),
      };
    })
    .sort((a, b) => RANK[b.strength] - RANK[a.strength] || b.in_use_now.length - a.in_use_now.length || b.domains.length - a.domains.length || a.provider.localeCompare(b.provider));
}

/** A record target that no provider pattern matches but that two domains both point at: the same name, whoever runs it. */
export function sharedTargets(orgs: Organisation[]) {
  const by = new Map<string, Set<string>>();
  for (const org of orgs) {
    for (const f of org.records) {
      if (f.provider || f.record_type === "TXT") continue;
      const target = f.match.replace(/^(include:|redirect=|a:|mx:|exists:)/, "");
      const key = `${f.record_type} ${target}`;
      by.set(key, (by.get(key) ?? new Set()).add(org.domain));
    }
  }
  return [...by].filter(([, domains]) => domains.size > 1).map(([key, domains]) => {
    const [record_type, target] = key.split(" ");
    return { record_type, target, provider: "unknown", domains: [...domains] };
  });
}

// ---------- the provider query

const AWS_CITIES: Record<string, string> = { sydney: "ap-southeast-2", melbourne: "ap-southeast-4", singapore: "ap-southeast-1", auckland: "ap-southeast-6" };

/** "AWS Sydney" or "AWS ap-southeast-2": one region of AWS, matched only on addresses AWS itself lists there. */
export function awsRegion(query: string): string | null {
  const m = /^(?:aws|amazon web services|amazon)[\s,:-]+([a-z0-9 -]+)$/i.exec(query.trim());
  if (!m) return null;
  const place = m[1].trim().toLowerCase();
  return AWS_CITIES[place] ?? (/^[a-z]{2}(-gov)?-[a-z]+-\d$/.test(place) ? place : null);
}

export const UNSEEN = (who: string) => `A site behind a CDN may still run on ${who} unseen, so "none found" is not "safe".`;

/** What a provider name stands for: the records that count as its, or nothing if the list does not know it. */
export function providerMatcher(query: string) {
  const region = awsRegion(query);
  if (region) {
    return {
      recognised: true,
      hint: UNSEEN(query.trim()),
      matched_as: [`addresses AWS lists in ${region}`],
      vendors: ["Amazon"],
      region: region as string | null,
      hit: (f: Finding) => f.provider === "Amazon" && f.region === region,
    };
  }
  const named = findProviders(query);
  const suffix = !named.length && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(query) ? host(query) : null;
  const vendors = new Set(named.map((p) => p.vendor));
  const services = new Set(named.map((p) => p.service));
  // A vendor's name covers all its services; a service's name only that service.
  const wholeVendor = named.length > 0 && [...vendors].some((v) => v.toLowerCase() === query.trim().toLowerCase());
  const hit = (f: Finding) =>
    suffix ? f.record_type !== "TXT" && (f.match.replace(/^.*[:=]/, "") === suffix || f.match.endsWith(`.${suffix}`))
      : wholeVendor ? f.provider !== null && vendors.has(f.provider)
        : f.service !== null && services.has(f.service);
  return {
    recognised: named.length > 0 || suffix !== null,
    hint: suffix && vendorNamed(suffix) ? `Only records pointing at ${suffix} are counted; ask for "${vendorNamed(suffix)}" to include all of its services.` : null,
    matched_as: suffix ? [`records pointing at ${suffix}`] : wholeVendor ? [...vendors] : [...services],
    vendors: [...vendors],
    region: null as string | null,
    hit,
  };
}

export const isWeb = (f: Finding) => f.record_type === "CNAME" || f.record_type === "A" || f.record_type === "AAAA";
/** Web names whose server cannot be told from public DNS: behind a CDN's edge, or at an address in no list. */
export const unseenBehind = (org: Organisation) => org.web.map((w) => w.hostname).filter((h) => org.records.some((r) => r.hostname === h && (r.record_type === "A" || r.record_type === "AAAA") && (!r.provider || r.region === "edge")));

export function askProvider(query: string, orgs: Organisation[]) {
  const { recognised, matched_as, hint, hit, region } = providerMatcher(query);
  const domains = orgs.map((org) => {
    const records = recognised ? org.records.filter(hit) : [];
    const partial = Object.values(org.lookups).includes("lookup failed");
    const answer: Strength | "no record found" | "not answered" =
      !recognised || org.state !== "read" ? "not answered" : records.length ? strongest(records) : partial ? "not answered" : "no record found";
    // The web names among the matches, and for a region the ones that could be running there without showing it.
    const hostnames = [...new Set(records.filter(isWeb).map((r) => r.hostname))];
    const unseen = region && org.state === "read" ? unseenBehind(org).filter((h) => !hostnames.includes(h)) : [];
    return { domain: org.domain, answer, records, hostnames, unseen };
  });
  const list = (a: string) => domains.filter((d) => d.answer === a).map((d) => d.domain);
  return {
    asked: query,
    recognised,
    matched_as,
    ...(hint && { hint }),
    in_use_now: list("in use now"),
    authorised_to_send_email_only: list("authorised to send email"),
    verification_record_only: list("verified at some point"),
    no_record_found: list("no record found"),
    not_answered: list("not answered"),
    domains,
  };
}

// ---------- words and map

const andList = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]);

export function summarise(orgs: Organisation[], shared: ReturnType<typeof sharedProviders>, asked: ReturnType<typeof askProvider> | null): string {
  const parts: string[] = [];
  const unread = orgs.filter((o) => o.state !== "read");
  if (asked) {
    if (!asked.recognised) parts.push(`"${asked.asked}" is not in the provider list, so no answer about it can be given. Ask with a name from the list, or with a host name such as pphosted.com.`);
    else {
      const who = asked.asked;
      const at = (d: string) => {
        const names = asked.domains.find((x) => x.domain === d)?.hostnames ?? [];
        return names.length ? `${d} (web address of ${andList(names)})` : d;
      };
      if (asked.in_use_now.length) parts.push(`${who}: in use now at ${andList(asked.in_use_now.map(at))}.`);
      if (asked.authorised_to_send_email_only.length) parts.push(`${who} is authorised to send email for ${andList(asked.authorised_to_send_email_only)}, with no record of use beyond that.`);
      if (asked.verification_record_only.length) parts.push(`${andList(asked.verification_record_only)}: only a verification record for ${who}, which does not show current use.`);
      if (asked.no_record_found.length) parts.push(`No public DNS record of ${who} at ${andList(asked.no_record_found)}, which does not show that it is not used.`);
    }
  } else if (orgs.length > 1) {
    const firm = shared.filter((x) => x.strength !== "verified at some point");
    const weak = shared.filter((x) => x.strength === "verified at some point");
    const words = (x: (typeof shared)[number]) =>
      [x.in_use_now.length && `in use now at ${andList(x.in_use_now)}`, x.authorised_to_send_email.length && `authorised to send email for ${andList(x.authorised_to_send_email)}`,
        x.verification_record_only.length && `only a verification record at ${andList(x.verification_record_only)}`].filter(Boolean).join(", ");
    if (firm.length) parts.push(`Shared by two or more domains: ${firm.map((x) => `${x.provider} (${words(x)})`).join("; ")}.`);
    else if (unread.length < orgs.length) parts.push("No provider was found in use or authorised at two of these domains.");
    if (weak.length) parts.push(`Seen at two or more domains only by verification record (${weak.map((x) => x.provider).join(", ")}), which does not show current use.`);
  } else if (!unread.length) {
    const found = providersOf(orgs[0]);
    const now = found.filter((p) => p.strength === "in use now").map((p) => p.provider);
    const may = found.filter((p) => p.strength === "authorised to send email").map((p) => p.provider);
    parts.push(now.length ? `${orgs[0].domain}: in use now, ${andList(now)}.` : `${orgs[0].domain}: no known provider was found in an NS, MX or CNAME record.`);
    if (may.length) parts.push(`Authorised to send email: ${andList(may)}.`);
  }
  // Which provider answers at each web name: the apex and www can differ.
  if (!asked && !unread.length && orgs.length <= 5) {
    const where = orgs.flatMap((o) => o.web.flatMap(({ hostname }) => {
      const found = o.records.filter((r) => r.hostname === hostname && (r.record_type === "A" || r.record_type === "AAAA"));
      const names = [...new Set(found.map((r) => (!r.provider ? `unknown (${r.record})` : `${r.provider} ${r.region === "edge" ? "edge" : r.region}`)))];
      return found.length ? [`${hostname} ${names.join(" and ")}`] : [];
    }));
    if (where.length) parts.push(`Web addresses: ${where.join("; ")}.`);
  }
  if (asked) {
    const unseen = asked.domains.flatMap((d) => d.unseen);
    if (unseen.length) parts.push(`Behind a CDN or at an address in no list, so where they run is not visible: ${andList(unseen)}.`);
  }
  if (asked?.hint) parts.push(asked.hint);
  if (asked && asked.not_answered.length && asked.recognised) parts.push(`Not answered for ${andList(asked.not_answered)}.`);
  for (const o of unread) parts.push(`${o.domain}: ${o.state}.`);
  return `${parts.join(" ")} ${EXPOSURE}`.trim();
}

/** Nodes and links a map can draw: organisations, the providers found for them, and how strong each link is. */
export function toMap(orgs: Organisation[]) {
  const nodes: { id: string; type: "organisation" | "provider"; name: string }[] = orgs.map((o) => ({ id: `org:${o.domain}`, type: "organisation", name: o.domain }));
  const links: { from: string; to: string; relation: string; strength: Strength; hostname: string }[] = [];
  const known = new Set<string>();
  for (const org of orgs) {
    for (const p of providersOf(org)) {
      const id = `provider:${p.provider.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      if (!known.has(id)) nodes.push({ id, type: "provider", name: p.provider });
      known.add(id);
      for (const hostname of [...new Set(p.records.map((r) => r.hostname))]) {
        const here = p.records.filter((r) => r.hostname === hostname);
        links.push({ from: `org:${org.domain}`, to: id, relation: [...new Set(here.map((r) => r.layer))].join(", "), strength: strongest(here), hostname });
      }
    }
  }
  return { nodes, links };
}
