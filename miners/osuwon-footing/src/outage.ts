import { providerMatcher, UNSEEN, type Finding, type Organisation } from "./logic.ts";

export const DURATIONS = { "24h": "24 hours", "7d": "7 days", "30d": "30 days" } as const;
export type Duration = keyof typeof DURATIONS;

/** The published standards the effects rest on. Each was read for this miner; the words are our summary, not quotations. */
export const STANDARDS = {
  "rfc1035-3.2.1": { standard: "RFC 1035", section: "3.2.1", url: "https://www.rfc-editor.org/rfc/rfc1035#section-3.2.1", says: "A record may be cached for its TTL before the source is asked again." },
  "rfc8767-5": { standard: "RFC 8767", section: "4 and 5", url: "https://www.rfc-editor.org/rfc/rfc8767#section-5", says: "A resolver may go on using an expired record when the name server cannot be reached; the suggested limit is 1 to 3 days." },
  "rfc9520-3.2": { standard: "RFC 9520", section: "3.2", url: "https://www.rfc-editor.org/rfc/rfc9520#section-3.2", says: "A failed lookup is remembered, for no longer than 5 minutes." },
  "rfc1034-5.3.3": { standard: "RFC 1034", section: "5.3.3", url: "https://www.rfc-editor.org/rfc/rfc1034#section-5.3.3", says: "A resolver whose name server fails drops it and asks another." },
  "rfc5321-4.5.4.1": { standard: "RFC 5321", section: "4.5.4.1", url: "https://www.rfc-editor.org/rfc/rfc5321#section-4.5.4.1", says: "Undelivered mail is queued and retried, at intervals of at least 30 minutes; a sender should keep trying for at least 4 to 5 days before giving up." },
  "rfc5321-5.1": { standard: "RFC 5321", section: "5.1", url: "https://www.rfc-editor.org/rfc/rfc5321#section-5.1", says: "A temporary DNS error means mail is queued and retried; a sender tries the MX hosts in order of preference." },
  "rfc9111-4.2.4": { standard: "RFC 9111", section: "4.2.4", url: "https://www.rfc-editor.org/rfc/rfc9111#section-4.2.4", says: "A cache that is cut off from a site may show a saved, out-of-date copy, unless the site forbade it." },
} as const;
type Basis = keyof typeof STANDARDS;

export type Service = "name lookup" | "website" | "incoming email";
export type Relies = "wholly" | "partly" | "through name lookup" | "no record of reliance" | "could not be read";

export interface Effect {
  service: Service;
  /** The web name or domain the effect is about. */
  hostname: string;
  relies: Relies;
  exposure: "full" | "reduced" | "none found" | "unknown";
  simulated: true;
  effect: string;
  basis: Basis[];
  records: { record_type: string; hostname: string; name: string; record: string; also?: string[]; ttl: number | null; read_at: string }[];
  /** Said when "records" holds only the first few. */
  records_shown?: string;
}

const seen = (records: Finding[]) => {
  const ttls = records.map((r) => r.ttl).filter((t): t is number => t !== null);
  return ttls.length ? `${Math.max(...ttls)} seconds left in the resolver's cache when read` : "not reported";
};
/** The first CNAME of the chain that reaches this record: the organisation's own. Repointing it moves the site, so only its TTL matters. */
function headOf(record: Finding, chain: Finding[]): Finding {
  let head = record;
  for (let i = 0; i < chain.length; i++) {
    const before = chain.find((r) => r.record === head.name && r !== head);
    if (!before) break;
    head = before;
  }
  return head;
}
const evidence = (records: Finding[]) =>
  records.slice(0, 3).map((r) => ({ record_type: r.record_type, hostname: r.hostname, name: r.name, record: r.record, ...(r.also && { also: r.also }), ttl: r.ttl, read_at: r.read_at }));

function nameLookup(domain: string, records: Finding[], duration: Duration): Pick<Effect, "effect" | "basis"> {
  if (duration === "24h") {
    return {
      effect: `New lookups of names under ${domain} fail once cached copies of its records expire (TTL: ${seen(records)}). A resolver that keeps using expired records may still answer for a while.`,
      basis: ["rfc1035-3.2.1", "rfc8767-5", "rfc9520-3.2"],
    };
  }
  return {
    effect: `Lookups of names under ${domain} fail for the rest of the ${DURATIONS[duration]}, past the 1 to 3 days suggested for using expired records, unless its name servers are moved to another provider.`,
    basis: ["rfc1035-3.2.1", "rfc8767-5"],
  };
}

function mailWaits(duration: Duration): string {
  if (duration === "24h") return "Sending servers keep the mail queued and retry, so a sender that follows the standard has not yet given up: mail is delayed, not returned.";
  const tail = duration === "7d"
    ? "Mail sent early in the outage can be returned undelivered; mail sent in the last few days can still be queued and arrive afterwards."
    : "Mail waiting longer than the sender's give-up time is returned undelivered.";
  return `This is longer than the 4 to 5 days a sender is expected to keep trying. ${tail}`;
}

/** Providers whose published address ranges are read, so an address outside them is not theirs. */
const LISTED = new Set(["Amazon", "Cloudflare"]);
/** Mail providers that run on their own networks, so an outage of one AWS region does not reach them. */
const OWN_MAIL = new Set(["Microsoft", "Google"]);

interface Asked { hit: (f: Finding) => boolean; provider: string; vendors: string[]; region: string | null }

function services(org: Organisation, asked: Asked, duration: Duration): Effect[] {
  const { hit, provider, vendors, region } = asked;
  const of = (type: Finding["record_type"]) => org.records.filter((r) => r.record_type === type);
  const ns = of("NS");
  const mx = of("MX");
  const nsHit = ns.filter(hit);
  const mxHit = mx.filter(hit);
  const dnsAll = ns.length > 0 && nsHit.length === ns.length;
  const out: Effect[] = [];
  const add = (service: Service, relies: Relies, exposure: Effect["exposure"], text: string, basis: Basis[], records: Finding[], hostname = org.domain) =>
    out.push({ service, hostname, relies, exposure, simulated: true, effect: `Simulated: ${text}`, basis, records: evidence(records), ...(records.length > 3 && { records_shown: `Showing 3 of ${records.length}.` }) });

  // Name lookup: the NS records.
  if (org.lookups.NS === "lookup failed") add("name lookup", "could not be read", "unknown", "the NS lookup failed, so nothing is said about it.", [], []);
  else if (ns.length === 0) add("name lookup", "could not be read", "unknown", `there are no NS records at this name; the provider running its parent zone was not read.`, [], []);
  else if (dnsAll) {
    const e = nameLookup(org.domain, [...mx, ...of("CNAME").filter((c) => c.hostname === c.name), ...ns], duration);
    add("name lookup", "wholly", "full", e.effect, e.basis, nsHit);
  } else if (nsHit.length) {
    add("name lookup", "partly", "reduced", `resolvers move to the name servers that are not ${provider}'s, so names still resolve, some more slowly. This assumes those servers hold the same records.`, ["rfc1034-5.3.3"], nsHit);
  } else add("name lookup", "no record of reliance", "none found", `no NS record points at ${provider}.`, [], ns);

  // Website, at each web name apart: the CNAME chain, the ranges its addresses fall in, or the name itself failing.
  const served = org.web.map(({ hostname, failed }) => {
    const of_ = org.records.filter((r) => r.hostname === hostname);
    return { hostname, failed, chain: of_.filter((r) => r.record_type === "CNAME"), addresses: of_.filter((r) => r.record_type === "A" || r.record_type === "AAAA") };
  });
  const any = served.some((w) => w.chain.length || w.addresses.length);
  for (const { hostname, failed, chain, addresses } of served) {
    // A name with no record of its own is left out when the other one has a site.
    if (any && !failed && !chain.length && !addresses.length) continue;
    const web = (relies: Relies, exposure: Effect["exposure"], text: string, basis: Basis[], records: Finding[]) => add("website", relies, exposure, text, basis, records, hostname);
    const cnameHit = chain.filter(hit);
    const addressHit = addresses.filter(hit);
    const unlisted = addresses.filter((r) => !r.provider);
    const edge = addresses.filter((r) => r.region === "edge");
    // Records of one kind are held as one finding, so the others under it are counted too.
    const shown = (list: Finding[]) => {
      const all = list.flatMap((r) => [r.record, ...(r.also ?? [])]);
      return `${all.slice(0, 3).join(", ")}${all.length > 3 ? `; showing 3 of ${all.length}` : ""}`;
    };
    if (cnameHit.length) {
      const head = headOf(cnameHit[0], chain);
      web("wholly", "full",
        `${head.name} points through ${provider}, so it cannot be reached for the ${DURATIONS[duration]}. A browser may show a saved copy of some pages. If the organisation points the name elsewhere, resolvers follow once their cached copy of its own first record, ${head.name} to ${head.record}, expires (TTL: ${seen([head])}).`,
        ["rfc1035-3.2.1", "rfc9111-4.2.4"], [head, ...cnameHit.filter((r) => r !== head)]);
    } else if (addresses.length && addressHit.length === addresses.length) {
      web("wholly", "full",
        `the addresses of ${hostname} (${shown(addressHit)}) are in ranges ${vendors[0]} lists${region ? ` for ${region}` : ""}, so it cannot be reached for the ${DURATIONS[duration]}. If the organisation points the name elsewhere, resolvers follow once their cached copy of the address expires (TTL: ${seen(addressHit)}).`,
        ["rfc1035-3.2.1", "rfc9111-4.2.4"], addressHit);
    } else if (addressHit.length) {
      web("partly", "reduced", `some addresses of ${hostname} are ${provider}'s (${shown(addressHit)}) and some are not; a visitor's software may reach the others.`, [], addressHit);
    } else if (dnsAll) {
      const e = nameLookup(org.domain, chain.length ? [chain[0]] : ns, duration);
      web("through name lookup", "full", `the site may be running elsewhere, but its name depends on ${provider}. ${e.effect}`, e.basis, nsHit);
    } else if (failed || org.lookups.NS === "lookup failed") web("could not be read", "unknown", `a lookup needed to say so about ${hostname} failed.`, [], []);
    else if (!chain.length && !addresses.length) web("no record of reliance", "none found", `${hostname} publishes no address.`, [], []);
    else if (region && (unlisted.length || edge.length)) {
      web("no record of reliance", "unknown", `${hostname} answers ${edge.length ? "from a CDN or global edge" : "at an address in no list read"} (${shown(edge.length ? edge : unlisted)}). The server behind it may run in ${provider} unseen, so this is not "safe".`, [], edge.length ? edge : unlisted);
    } else if (unlisted.length && !vendors.some((v) => LISTED.has(v))) {
      web("no record of reliance", "unknown", `no CNAME of ${hostname} points at ${provider}, and ${shown(unlisted)} is in none of the range lists read (AWS and Cloudflare), so whose it is cannot be told.`, [], unlisted);
    } else {
      web("no record of reliance", "none found", `no address or CNAME of ${hostname} is ${provider}'s.${edge.length ? " It answers from a CDN, and what stands behind that does not show." : ""}`, [], [...chain, ...addresses]);
    }
  }

  // Incoming email: the MX records.
  if (org.lookups.MX === "lookup failed") add("incoming email", "could not be read", "unknown", "the MX lookup failed.", [], []);
  else if (mx.length === 0) add("incoming email", "no record of reliance", "none found", "the domain publishes no MX host.", [], []);
  else if (mxHit.length === mx.length) add("incoming email", "wholly", "full", `mail to ${org.domain} is not accepted. ${mailWaits(duration)}`, ["rfc5321-4.5.4.1"], mxHit);
  else if (dnsAll) add("incoming email", "through name lookup", "full", `once cached records expire, senders cannot look up where to deliver mail for ${org.domain}. ${mailWaits(duration)}`, ["rfc5321-5.1", "rfc5321-4.5.4.1"], nsHit);
  else if (mxHit.length) add("incoming email", "partly", "reduced", `senders try the MX hosts that are not ${provider}'s, so mail can still arrive there. DNS does not show whether that route holds the same mailboxes.`, ["rfc5321-5.1"], mx);
  else if (org.lookups.NS === "lookup failed") add("incoming email", "could not be read", "unknown", "the NS lookup failed, so it is not known whether the address could still be looked up.", [], mx);
  else if (region && mx.some((r) => !r.provider || !OWN_MAIL.has(r.provider))) add("incoming email", "no record of reliance", "unknown", `the region of the mail hosts is not read (their addresses are not looked up), so whether they run in ${provider} is unknown.`, [], mx);
  else add("incoming email", "no record of reliance", "none found", `no MX record points at ${provider}.`, [], mx);

  return out;
}

const andList = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]);
const RELIES: Relies[] = ["wholly", "partly", "through name lookup"];

export function simulate(query: string, duration: Duration, orgs: Organisation[]) {
  const { recognised, matched_as, hint, hit, vendors, region } = providerMatcher(query);
  const organisations = orgs.map((org) => {
    if (!recognised || org.state !== "read") return { domain: org.domain, affected: "unknown" as const, services: [] as Effect[], open_questions: [org.state !== "read" ? `The records of ${org.domain}: ${org.state}.` : `Which records would be ${query}'s?`] };
    const list = services(org, { hit, provider: query, vendors, region }, duration);
    const open: string[] = [];
    const relies = list.some((s) => RELIES.includes(s.relies));
    const sends = org.records.filter((r) => r.record_type === "SPF" && hit(r));
    const verified = org.records.filter((r) => r.record_type === "TXT" && hit(r));
    if (sends.length) open.push(`SPF permits ${query} to send email for ${org.domain}. Does it send that way? If so, that outgoing mail would not be sent during the outage.`);
    if (verified.length) open.push(`A verification record for ${query} is present at ${org.domain}. Is the service still used, and for what?`);
    // A host name that carries the region's code says where it is, but regions are taken only from the provider's lists.
    for (const r of region ? org.records.filter((r) => (r.record_type === "MX" || r.record_type === "NS") && r.record.includes(region)) : []) {
      open.push(`${r.record} has ${region} in its name. Regions are taken only from AWS's address lists, so it is not counted: does it run there?`);
    }
    const affected = relies ? ("yes" as const) : open.length || list.some((s) => s.exposure === "unknown") ? ("unknown" as const) : ("no record found" as const);
    return { domain: org.domain, affected, services: list, open_questions: open };
  });

  const where = (service: Service, test: (e: Effect) => boolean) => organisations.flatMap((o) => o.services.filter((s) => s.service === service && test(s)).map((s) => s.hostname));
  const full = (s: Effect) => s.exposure === "full";
  const lost = { names: where("name lookup", full), web: where("website", full), mail: where("incoming email", full) };
  const reduced = organisations.filter((o) => o.services.some((s) => s.exposure === "reduced")).map((o) => o.domain);
  const unknown = organisations.filter((o) => o.affected === "unknown").map((o) => o.domain);
  const parts: string[] = [];
  if (!recognised) parts.push(`"${query}" is not in the provider list, so no outage can be simulated for it. Use a name from the list or a host name such as pphosted.com.`);
  else {
    parts.push(`Simulated outage of ${query} lasting ${DURATIONS[duration]}, on the stated assumptions.`);
    if (lost.names.length) parts.push(`In the simulation, name lookup would fail for ${andList(lost.names)}.`);
    if (lost.web.length) parts.push(`The website would be unreachable at ${andList(lost.web)}.`);
    if (lost.mail.length) parts.push(`Incoming email would not be delivered for ${andList(lost.mail)}${duration === "24h" ? " until the provider returns" : ""}.`);
    if (reduced.length) parts.push(`Another provider appears in DNS, so exposure is reduced, for ${andList(reduced)}.`);
    if (!lost.names.length && !lost.web.length && !lost.mail.length && !reduced.length) parts.push("No name lookup, website or incoming email of these domains was found to rely on it in DNS.");
    const webReduced = where("website", (s) => s.exposure === "reduced");
    if (webReduced.length) parts.push(`Some addresses, not all, would fail at ${andList(webReduced)}.`);
    const unseen = region ? where("website", (s) => s.exposure === "unknown") : [];
    if (unseen.length) parts.push(`Where these run is not visible: ${andList(unseen)}.`);
    // A domain already named by one of its web addresses above is not named again.
    const others = unknown.filter((d) => !unseen.includes(d) && !unseen.includes(`www.${d}`));
    if (others.length) parts.push(`Unknown: ${andList(others)}.`);
    if (hint) parts.push(hint);
  }

  return {
    label: "simulated" as const,
    provider: query,
    duration,
    recognised,
    matched_as,
    summary: parts.join(" "),
    assumptions: [
      region ? `Everything in AWS's ${region} region is unavailable for the whole ${DURATIONS[duration]}; its global services and edge network keep working.`
        : `Every system of ${matched_as.length ? andList(matched_as) : query} is unavailable for the whole ${DURATIONS[duration]}.`,
      "Nobody changes a record or switches provider during that time.",
      "The records stay as they were when read.",
      "Resolvers, mail senders and browsers behave as the cited standards describe.",
      "Only reliance visible in public DNS is counted.",
    ],
    what_would_change_it: [
      "A standby provider or failover that DNS does not show.",
      UNSEEN(query),
      "The organisation pointing its names elsewhere, which needs its own name servers to be up.",
      "An outage of one region or one product only.",
      "Resolvers that keep expired records longer or shorter, or mail senders that queue longer or shorter, than the standards suggest.",
    ],
    open_questions: [`Do payment, booking or internal systems of these organisations run on ${query}? Public DNS cannot show it.`],
    organisations,
    standards: Object.fromEntries(Object.entries(STANDARDS).filter(([id]) => organisations.some((o) => o.services.some((s) => (s.basis as string[]).includes(id))))),
  };
}

/** Provider, the services that rest on it, and whose they are: the way a fault would spread. */
export function outageMap(result: ReturnType<typeof simulate>) {
  const id = `provider:${result.provider.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const nodes: { id: string; type: "provider" | "service" | "organisation"; name: string }[] = [{ id, type: "provider", name: result.provider }];
  const links: { from: string; to: string; relation: string; hostname: string }[] = [];
  for (const o of result.organisations) {
    nodes.push({ id: `org:${o.domain}`, type: "organisation", name: o.domain });
    for (const s of o.services) {
      if (!RELIES.includes(s.relies)) continue;
      const node = `service:${o.domain}:${s.service.replace(/ /g, "-")}:${s.hostname}`;
      nodes.push({ id: node, type: "service", name: s.service === "website" ? `website (${s.hostname})` : s.service });
      links.push({ from: id, to: node, relation: `relies ${s.relies} (simulated)`, hostname: s.hostname }, { from: node, to: `org:${o.domain}`, relation: "service of", hostname: s.hostname });
    }
  }
  return { nodes, links };
}
