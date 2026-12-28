import { invalidInput, unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { isDnsName } from "../../../packages/feeds/src/doh.ts";
import { parseIpv4 } from "../../../packages/feeds/src/ipv4.ts";
import { host, lookup, RESOLVER, TYPES, type RecordType } from "./dns.ts";
import { CHAIN_NOTE, DATASET, impact, MAX_DEPTH } from "./impact.ts";
import { OPERATES_CREDIT, OPERATES_SOURCE } from "./operates.ts";
import { AAAA_DOMAINS, askProvider, EXPOSURE, parseDomains, readDomains, sharedProviders, sharedTargets, summarise, toMap } from "./logic.ts";
import { DURATIONS, outageMap, simulate, type Duration } from "./outage.ts";
import { LIST_VERSION } from "./providers.ts";
import { parseIpv6, RANGE_KEY, readRanges, type Ranges } from "./ranges.ts";
import { CASES, findCase, findIncident, linkCase, RELEASE_NOTE, rewind, SAVED, WIDGET_NOTE } from "./rewind.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** The published address ranges, written by the scheduled job. */
  RANGES?: { get(key: string, options: { type: "arrayBuffer"; cacheTtl: number }): Promise<ArrayBuffer | null> };
}

let held: { from: object; at: number; ranges: Ranges } | null = null;
const RANGES_WAIT_MS = 1500;
/**
 * Read once and kept for ten minutes. Without them the miner still answers, and says the operator of an address is
 * unknown. A first read that is slow is not waited for past a second and a half.
 */
async function loadRanges(env: Env): Promise<Ranges | null> {
  if (!env.RANGES) return null;
  if (held && held.from === env.RANGES && Date.now() - held.at < 600_000) return held.ranges;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bytes = await Promise.race([env.RANGES.get(RANGE_KEY, { type: "arrayBuffer", cacheTtl: 3600 }), new Promise<null>((give) => (timer = setTimeout(give, RANGES_WAIT_MS, null)))]).finally(() => clearTimeout(timer));
    const ranges = bytes && readRanges(bytes);
    if (ranges) held = { from: env.RANGES, at: Date.now(), ranges };
    return ranges || null;
  } catch {
    return null;
  }
}

const REPO = "https://github.com/ace-coderr/osuwon";
const DNS_SOURCE: Source = {
  name: "Public DNS, read through Cloudflare's 1.1.1.1 resolver over HTTPS",
  url: "https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/",
  licence: "DNS records as their owners publish them; no data licence published by the resolver; Cloudflare website and online services terms",
};
const LIST_SOURCE: Source = {
  name: "Osuwon provider list",
  url: `${REPO}/blob/main/miners/osuwon-footing/src/providers.json`,
  version: LIST_VERSION,
  licence: "MIT",
};

const RECORD_TYPES = Object.keys(TYPES) as RecordType[];
/** A key or a set of address hints is long, and cut short it would be wrong. */
const LONG: Partial<Record<RecordType, number>> = { DNSKEY: 2000, HTTPS: 2000, SVCB: 2000 };

/** 2001:db8::1 is asked as its 32 hex digits, last first, under ip6.arpa. */
const reverse6 = (words: number[]) => `${words.map((w) => w.toString(16).padStart(8, "0")).join("").split("").reverse().join(".")}.ip6.arpa`;

const CACHE_NOTE = "A TTL here is the time left in the resolver's cache, which may answer from it: the published TTL is that or higher.";

/** A record value often ends in its own full stop. */
const sentence = (text: string) => (text.endsWith(".") ? text : `${text}.`);

/** The network's DNS record question: does this name have a record of this type? */
async function recordAnswer(params: Record<string, string>, env: Env) {
  const type = requireText(params, "record_type", 10).toUpperCase() as RecordType;
  if (!RECORD_TYPES.includes(type)) throw invalidInput(`record_type must be one of ${RECORD_TYPES.join(", ")}`);
  let name = host(requireText(params, "name", 300).replace(/^[a-z]+:\/\//i, "").split("/")[0]);
  if (type === "PTR" && parseIpv4(name) !== null) name = `${name.split(".").reverse().join(".")}.in-addr.arpa`;
  const v6 = type === "PTR" ? parseIpv6(name.replace(/^\[|\]$/g, "")) : null;
  if (v6) name = reverse6(v6);
  if (!isDnsName(name)) throw invalidInput("name must be a domain name such as example.org");
  // One lookup is the whole answer, so a failed one is tried once more.
  let found = await lookup(name, type, env.FETCHER);
  if (found.state === "failed") found = await lookup(name, type, env.FETCHER);
  if (found.state === "failed") throw unavailable("the DNS resolver did not answer this lookup; try again shortly");
  const records = found.records.slice(0, 20).map((r) => r.slice(0, LONG[type] ?? 600));
  const listed = records.slice(0, 3).join(", ");
  const cut = found.records.length > records.length ? `Showing ${records.length} of ${found.records.length} ${type} records${type === "TXT" ? ", SPF first" : ""}.` : null;
  const has = records.length > 0;
  return {
    inputs: { name, record_type: type },
    sources: [DNS_SOURCE],
    method: "One public DNS lookup. No language model.",
    result: {
      query: "record",
      has_record: has,
      name,
      record_type: type,
      records,
      ttl: found.ttl,
      resolver: RESOLVER,
      read_at: found.read_at,
      reason: has
        ? `Yes. ${name} has ${found.records.length} ${type} record(s): ${sentence(listed.length > 300 ? `${listed.slice(0, 299)}…` : listed)}${cut ? ` ${cut}` : ""}`
        : found.state === "no such name" ? `No. ${name} does not exist in DNS, so it has no ${type} record.` : `No. ${name} exists but has no ${type} record.`,
    },
    limits: [CACHE_NOTE, "Records are shown as published; they are not checked for correctness.", ...(cut ? [cut] : []), EXPOSURE],
    steadyHash: true,
  };
}

/** What the domains share, who depends on a named provider, and what its outage would do. */
async function footingAnswer(params: Record<string, string>, env: Env) {
  const domains = parseDomains(requireText(params, "domains", 600));
  const query = params.provider?.trim() ? requireText(params, "provider", 100) : null;
  const duration = params.duration?.trim() ? (requireText(params, "duration", 10).toLowerCase() as Duration) : null;
  if (duration !== null && !(duration in DURATIONS)) throw invalidInput(`duration must be one of ${Object.keys(DURATIONS).join(", ")}`);
  if (duration !== null && query === null) throw invalidInput("an outage needs a provider as well as a duration");

  const ranges = await loadRanges(env);
  const orgs = await readDomains(domains, env.FETCHER, ranges);
  if (orgs.every((o) => o.state === "could not be read")) throw unavailable("the DNS resolver did not answer; try again shortly");
  const inputs = { domains: domains.join(", "), ...(query !== null && { provider: query }), ...(duration !== null && { duration }) };
  const common = {
    steadyHash: true,
    inputs,
    sources: [DNS_SOURCE, LIST_SOURCE, ...(ranges?.header.sources.map((r) => ({ ...r, licence: "published by the provider for identifying its addresses; only a compact copy is kept" })) ?? [])],
    method: `Reads each domain's NS, MX and TXT records, and the CNAME chain and ${domains.length <= AAAA_DOMAINS ? "A and AAAA addresses" : "A addresses"} of the domain and of its www name, from public DNS (no other name is guessed). Follows SPF includes that name no known provider, matches host names against a versioned list, and matches addresses against the ranges AWS and Cloudflare publish. Nothing is scanned or probed, and no language model is used.`,
  };
  const limits = [
    EXPOSURE,
    "Only public DNS is read. A provider that leaves no trace there (a payment processor, a database, a warehouse system) does not appear, so an empty result does not mean there is no dependency.",
    "\"Verified at some point\" means a verification record is present; it does not show the service is still used.",
    "\"Authorised to send email\" means SPF permits the sender, not that it sends.",
    "NS, MX, CNAME and address records show where a name points when read; a company behind that provider is not visible.",
    "A region is given only where the provider's own list gives one. CDN and global ranges are \"edge\": the server behind them can be anywhere, so \"none found\" is not \"safe\".",
    "An address in no list read is \"unknown\". Azure's and Google's lists are not used: their publishers' terms do not clearly allow it.",
    ...(domains.length > AAAA_DOMAINS ? [`IPv6 addresses are read for up to ${AAAA_DOMAINS} domains, not ${domains.length}.`] : []),
    ...(ranges ? [] : ["The address range lists could not be loaded, so no address is attributed."]),
    "Each domain is read on its own; an organisation may use other domains with other providers.",
    CACHE_NOTE,
  ];

  if (duration !== null) {
    const outage = simulate(query!, duration, orgs);
    return {
      ...common,
      method: `${common.method} The outage is a simulation: fixed rules apply the cited standards to those records.`,
      result: { query: "outage", reason: `${outage.summary} ${EXPOSURE}`, outage, map: outageMap(outage), exposure: EXPOSURE },
      limits: ["Simulated: what follows from the records and the standards under the stated assumptions, not a report of an outage or a forecast.", ...limits],
    };
  }

  const shared = sharedProviders(orgs);
  const asked = query === null ? null : askProvider(query, orgs);
  const summary = summarise(orgs, shared, asked);
  return {
    ...common,
    result: {
      query: asked ? "provider" : "footing",
      reason: summary,
      // The records behind these two are listed once, under each domain in "organisations".
      ...(asked && { provider_query: { ...asked, domains: asked.domains.map(({ domain, answer, hostnames, unseen }) => ({ domain, answer, ...(hostnames.length && { web_addresses: hostnames }), ...(unseen.length && { not_visible: unseen }) })) } }),
      shared,
      shared_unrecognised: sharedTargets(orgs),
      organisations: orgs.map((o) => ({
        domain: o.domain,
        state: o.state,
        lookups: o.lookups,
        read_at: o.read_at,
        unrecognised_records: o.records.filter((r) => !r.provider).length + o.unrecognised_txt.length,
        // The layer follows from the record type and the matched part is inside the record, so neither is repeated.
        records: o.records.map(({ layer, match, read_at, ...record }) => record),
        spf_records: o.spf_records.map(({ read_at, ...record }) => record),
        unrecognised_txt: o.unrecognised_txt,
        notes: o.notes,
      })),
      map: toMap(orgs),
      exposure: EXPOSURE,
    },
    limits,
  };
}

/** The as_of date of a question, or null when none is given. */
function asOfGiven(params: Record<string, string>): string | null {
  const asOf = params.as_of?.trim() || null;
  if (asOf !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0, 10) !== asOf)) throw invalidInput("as_of must be a date written YYYY-MM-DD");
  return asOf;
}

/** Who is recorded as depending on an organisation or service, from public documents only. */
function impactAnswer(params: Record<string, string>) {
  if (params.provider?.trim() || params.duration?.trim()) throw invalidInput("provider and duration belong to questions about domains, not about an organisation");
  const organisation = requireText(params, "organisation", 120);
  const raw = params.depth?.trim();
  const depth = raw ? Number(raw) : MAX_DEPTH;
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_DEPTH) throw invalidInput(`depth must be a whole number from 1 to ${MAX_DEPTH}`);
  const asOf = asOfGiven(params);
  const result = impact(organisation, depth, DATASET, asOf);
  const used = [...result.relies_on_it.flatMap((d) => d.path), ...result.sells_to_it.flatMap((d) => d.path), ...result.ended_links_not_followed];
  const sources: Source[] = [...new Map(used.map((l) => [l.source_url, l])).values()].slice(0, 40).map((l) => ({
    name: l.source_type,
    url: l.source_url,
    date: l.document_date ?? undefined,
    licence: l.source_type === "government contract notice" ? "CC BY 3.0 AU (AusTender, Department of Finance)" : "a short quotation, credited by its link; the page stays its publisher's",
  }));
  const leis = result.map.nodes.flatMap((n) => (n.lei ? [DATASET.lei![n.name]] : []));
  // The day we checked a record is no publication date, so under as_of it is given as the day read.
  sources.push(...leis.map((l) => ({ name: `GLEIF LEI record: ${l.legal_name}`, url: `https://api.gleif.org/api/v1/lei-records/${l.code}`, ...(asOf ? { read: l.checked } : { date: l.checked }), licence: "CC0 1.0", note: `registration ${l.registration.toLowerCase()}; identifier suggested by Anthony (Countersign)` })));
  if (result.operates_at.length)
    sources.push({ name: OPERATES_SOURCE.title, url: OPERATES_SOURCE.url, date: OPERATES_SOURCE.dated, licence: "CC BY 4.0", note: `${OPERATES_SOURCE.attribution} PDF page ${OPERATES_SOURCE.pdf_page}; released ${OPERATES_SOURCE.released}. Collected by ${OPERATES_CREDIT}; each sentence checked against the report on ${OPERATES_SOURCE.checked}.` });
  const lapsed = leis.filter((l) => l.registration !== "ISSUED").map((l) => `GLEIF lists the LEI registration of ${l.legal_name} as ${l.registration.toLowerCase()}, so its record may be out of date.`);
  return {
    inputs: { organisation, depth: String(depth), ...(asOf !== null && { as_of: asOf }) },
    sources: [{ name: "Osuwon supplier and customer link list", url: `${REPO}/blob/main/miners/osuwon-footing/src/links.json`, version: DATASET.version, licence: "MIT for the list; quoted words belong to their publishers" }, ...sources],
    method: "Follows recorded links in two directions, kept apart: down to who relies on the organisation, and up to who sells to it. A path never turns round. No name is matched loosely and no effect is inferred. No language model.",
    result: { ...result, exposure: EXPOSURE },
    limits: [result.coverage.note, CHAIN_NOTE, "An effect is stated only where a source states it; otherwise it is unknown.", asOf === null ? "Status is as of the date each source was checked." : `Only documents published by ${asOf} are used. Apart from a contract still running on that date, a link's status is today's judgement.`, ...lapsed, ...(result.operates_at.length ? [`operates_at is as of ${result.operates_at[0]!.as_of}: operators, owners and terminals may have changed since. It is not a supplier or customer link.`] : []), EXPOSURE],
  };
}

/** Saved results only: nothing is looked up. */
function rewindAnswer(params: Record<string, string>) {
  const asked = requireText(params, "incident", 80);
  const asOf = asOfGiven(params);
  const found = findIncident(asked);
  const linked = found ? null : findCase(asked);
  const inputs = { incident: asked, ...(asOf !== null && { as_of: asOf }) };
  const method = "Returns a result saved from one run under rules published beforehand. Nothing is looked up now, and no language model is used.";
  if (linked) {
    const [id, links] = linked;
    const result = linkCase(id, links, asOf);
    const rows = [...result.rewind.relies_on_it, ...result.rewind.sells_to_it];
    const later = rows.flatMap((r) => (r.reported_later === "unknown" ? [] : [r.reported_later]));
    const notice = result.rewind.disrupted_company_reported;
    return {
      inputs,
      sources: [
        ...rows.map((r) => ({ name: `Link: ${r.reads}`, url: r.source_url, date: r.document_date ?? undefined, licence: "a short quotation, credited by its link; the page stays its publisher's" })),
        // Only what the answer itself shows: a source dated after as_of would give away what the answer holds back.
        ...[...later, ...(notice ? [notice] : [])].map((r) => ({ name: `Later report: ${r.by}`, url: r.url, date: r.date, licence: "a short quotation from a company announcement, credited by its link" })),
        ...(result.rewind.disrupted_company_updates ?? []).map((u) => ({ name: `Later notice: ${u.by}`, url: u.url, date: u.date, licence: "a short quotation from a company announcement, credited by its link" })),
        ...(notice?.also_listed ? [{ name: `Title and date of ${notice.by}'s notice, as listed by ${notice.also_listed.by}`, url: "https://github.com/ace-coderr/osuwon/blob/main/evidence/truvian-filings-6479.md", ...(asOf ? { read: notice.also_listed.read } : { date: notice.also_listed.read }), licence: "facts only: a title and a date" }] : []),
      ],
      method: "Lists recorded links whose documents were published by the date and before the cut-off, then what each company reported afterwards. Saved data only, and no language model.",
      result,
      limits: [links.label, "No accuracy score is given for this case.", "Sales and earnings figures are different measures and are not added or compared.", DATASET.links.length + " links are held: a missing link does not mean there is no dependency.", EXPOSURE],
    };
  }
  if (!found) {
    const known = [...Object.keys(SAVED.incidents), ...Object.keys(CASES)];
    const reason = `Not available: there is no saved Rewind result for "${asked}".${known.length ? ` Available: ${known.join(", ")}.` : " None has been saved yet."}`;
    return { inputs, sources: [], method, result: { query: "rewind", reason, rewind: { incident: asked, available: false, incidents: known } }, limits: ["Only incidents that have been run are answered."] };
  }
  const [id, incident] = found;
  const result = rewind(id, incident, asOf);
  return {
    inputs,
    sources: [
      { name: "Common Crawl", url: "https://commoncrawl.org/terms-of-use", licence: "Common Crawl terms of use; only facts about each capture are kept, never a page" },
      { name: "Rewind rules", url: incident.rules, licence: "MIT" },
      ...result.rewind.confirmed_shops.map(({ confirmed_later: c }) => ({ name: `Confirmation: ${c.by}`, url: c.url, ...(c.date ? { date: c.date } : { read: c.read }), licence: "Linked, not copied" })),
    ],
    method,
    result,
    limits: [WIDGET_NOTE, RELEASE_NOTE, "Only shops confirmed by a public source are named; the rest are counted.", "Unknown shops are not counted as right or wrong.", "A shop that loads the supplier without naming it in the page, for example through a tag manager, is missed.", EXPOSURE],
  };
}

const miner = createMiner<Env>({
  miner: "osuwon-footing",
  version: "1.0.0",
  intent: "DNS_RECORD_LOOKUP_GENERAL",
  path: "/footing",
  maxBodyBytes: 4_000,
  perMinute: 30,
  deadlineMs: 12_000,
  browser: true,
  health: () => ({ provider_list: LIST_VERSION }),
  async answer(params, env) {
    const asks = [params.name?.trim() || params.record_type?.trim() ? "record" : null, params.domains?.trim() ? "domains" : null, params.organisation?.trim() ? "organisation" : null, params.incident?.trim() || (params.as_of?.trim() && !params.organisation?.trim()) ? "incident" : null].filter(Boolean);
    if (asks.length > 1) throw invalidInput("send one kind of question: name and record_type, or domains, or organisation, or incident");
    if (asks[0] === "incident") return rewindAnswer(params);
    if (asks[0] === "organisation") return impactAnswer(params);
    if (asks[0] === "record") return recordAnswer(params, env);
    if (asks[0] === "domains") return footingAnswer(params, env);
    throw invalidInput("send name and record_type for a record question, or domains, organisation or incident for a dependency question");
  },
});

const PREFLIGHT = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type, x-reviewer-key", "access-control-max-age": "86400" };

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: PREFLIGHT });
    return miner.fetch(request, env, ctx);
  },
};
