import { providerMatcher, type Finding, type Organisation } from "./logic.ts";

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
  relies: Relies;
  exposure: "full" | "reduced" | "none found" | "unknown";
  simulated: true;
  effect: string;
  basis: Basis[];
  records: { record_type: string; name: string; record: string; ttl: number | null; read_at: string }[];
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
  records.slice(0, 3).map((r) => ({ record_type: r.record_type, name: r.name, record: r.record, ttl: r.ttl, read_at: r.read_at }));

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

function services(org: Organisation, hit: (f: Finding) => boolean, provider: string, duration: Duration): Effect[] {
  const of = (type: Finding["record_type"]) => org.records.filter((r) => r.record_type === type);
  const ns = of("NS");
  const cname = of("CNAME");
  const mx = of("MX");
  const nsHit = ns.filter(hit);
  const cnameHit = cname.filter(hit);
  const mxHit = mx.filter(hit);
  const dnsAll = ns.length > 0 && nsHit.length === ns.length;
  const out: Effect[] = [];
  const add = (service: Service, relies: Relies, exposure: Effect["exposure"], text: string, basis: Basis[], records: Finding[]) =>
    out.push({ service, relies, exposure, simulated: true, effect: `Simulated: ${text}`, basis, records: evidence(records) });

  // Name lookup: the NS records.
  if (org.lookups.NS === "lookup failed") add("name lookup", "could not be read", "unknown", "the NS lookup failed, so nothing is said about it.", [], []);
  else if (ns.length === 0) add("name lookup", "could not be read", "unknown", `there are no NS records at this name; the provider running its parent zone was not read.`, [], []);
  else if (dnsAll) {
    const e = nameLookup(org.domain, [...mx, ...cname.filter((c) => c.name === `www.${org.domain}` || c.name === org.domain), ...ns], duration);
    add("name lookup", "wholly", "full", e.effect, e.basis, nsHit);
  } else if (nsHit.length) {
    add("name lookup", "partly", "reduced", `resolvers move to the name servers that are not ${provider}'s, so names still resolve, some more slowly. This assumes those servers hold the same records.`, ["rfc1034-5.3.3"], nsHit);
  } else add("name lookup", "no record of reliance", "none found", `no NS record points at ${provider}.`, [], ns);

  // Website: the CNAME chain of the www name, or the name itself failing.
  const head = cnameHit.length ? headOf(cnameHit[0], cname) : null;
  if (head) {
    add("website", "wholly", "full",
      `${head.name} points through ${provider}, so it cannot be reached for the ${DURATIONS[duration]}. A browser may show a saved copy of some pages. If the organisation points the name elsewhere, resolvers follow once their cached copy of its own first record, ${head.name} to ${head.record}, expires (TTL: ${seen([head])}).`,
      ["rfc1035-3.2.1", "rfc9111-4.2.4"], [head, ...cnameHit.filter((r) => r !== head)]);
  } else if (dnsAll) {
    const e = nameLookup(org.domain, cname.length ? [cname[0]] : ns, duration);
    add("website", "through name lookup", "full", `the site may be running elsewhere, but its name depends on ${provider}. ${e.effect}`, e.basis, nsHit);
  } else if (org.lookups.CNAME === "lookup failed" || org.lookups.NS === "lookup failed") add("website", "could not be read", "unknown", "a lookup needed to say so failed.", [], []);
  else add("website", "no record of reliance", "none found", cname.length ? `the www name's CNAME records do not point at ${provider}.` : `the www name has no CNAME record; an address record does not say who hosts the site.`, [], cname);

  // Incoming email: the MX records.
  if (org.lookups.MX === "lookup failed") add("incoming email", "could not be read", "unknown", "the MX lookup failed.", [], []);
  else if (mx.length === 0) add("incoming email", "no record of reliance", "none found", "the domain publishes no MX host.", [], []);
  else if (mxHit.length === mx.length) add("incoming email", "wholly", "full", `mail to ${org.domain} is not accepted. ${mailWaits(duration)}`, ["rfc5321-4.5.4.1"], mxHit);
  else if (dnsAll) add("incoming email", "through name lookup", "full", `once cached records expire, senders cannot look up where to deliver mail for ${org.domain}. ${mailWaits(duration)}`, ["rfc5321-5.1", "rfc5321-4.5.4.1"], nsHit);
  else if (mxHit.length) add("incoming email", "partly", "reduced", `senders try the MX hosts that are not ${provider}'s, so mail can still arrive there. DNS does not show whether that route holds the same mailboxes.`, ["rfc5321-5.1"], mx);
  else if (org.lookups.NS === "lookup failed") add("incoming email", "could not be read", "unknown", "the NS lookup failed, so it is not known whether the address could still be looked up.", [], mx);
  else add("incoming email", "no record of reliance", "none found", `no MX record points at ${provider}.`, [], mx);

  return out;
}

const andList = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0]);
const RELIES: Relies[] = ["wholly", "partly", "through name lookup"];

export function simulate(query: string, duration: Duration, orgs: Organisation[]) {
  const { recognised, matched_as, hint, hit } = providerMatcher(query);
  const organisations = orgs.map((org) => {
    if (!recognised || org.state !== "read") return { domain: org.domain, affected: "unknown" as const, services: [] as Effect[], open_questions: [org.state !== "read" ? `The records of ${org.domain}: ${org.state}.` : `Which records would be ${query}'s?`] };
    const list = services(org, hit, query, duration);
    const open: string[] = [];
    const relies = list.some((s) => RELIES.includes(s.relies));
    const sends = org.records.filter((r) => r.record_type === "SPF" && hit(r));
    const verified = org.records.filter((r) => r.record_type === "TXT" && hit(r));
    if (sends.length) open.push(`SPF permits ${query} to send email for ${org.domain}. Does it send that way? If so, that outgoing mail would not be sent during the outage.`);
    if (verified.length) open.push(`A verification record for ${query} is present at ${org.domain}. Is the service still used, and for what?`);
    const affected = relies ? ("yes" as const) : open.length || list.some((s) => s.relies === "could not be read") ? ("unknown" as const) : ("no record found" as const);
    return { domain: org.domain, affected, services: list, open_questions: open };
  });

  const where = (service: Service, test: (e: Effect) => boolean) => organisations.filter((o) => o.services.some((s) => s.service === service && test(s))).map((o) => o.domain);
  const full = (s: Effect) => s.exposure === "full";
  const lost = { names: where("name lookup", full), web: where("website", full), mail: where("incoming email", full) };
  const reduced = organisations.filter((o) => o.services.some((s) => s.exposure === "reduced")).map((o) => o.domain);
  const unknown = organisations.filter((o) => o.affected === "unknown").map((o) => o.domain);
  const parts: string[] = [];
  if (!recognised) parts.push(`"${query}" is not in the provider list, so no outage can be simulated for it. Use a name from the list or a host name such as pphosted.com.`);
  else {
    parts.push(`Simulated outage of ${query} lasting ${DURATIONS[duration]}, on the stated assumptions.`);
    if (lost.names.length) parts.push(`In the simulation, name lookup would fail for ${andList(lost.names)}.`);
    if (lost.web.length) parts.push(`The website would be unreachable for ${andList(lost.web)}.`);
    if (lost.mail.length) parts.push(`Incoming email would not be delivered for ${andList(lost.mail)}${duration === "24h" ? " until the provider returns" : ""}.`);
    if (reduced.length) parts.push(`Another provider appears in DNS, so exposure is reduced, for ${andList(reduced)}.`);
    if (!lost.names.length && !lost.web.length && !lost.mail.length && !reduced.length) parts.push("No name lookup, website or incoming email of these domains was found to rely on it in DNS.");
    if (unknown.length) parts.push(`Unknown: ${andList(unknown)}.`);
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
      `Every system of ${matched_as.length ? andList(matched_as) : query} is unavailable for the whole ${DURATIONS[duration]}.`,
      "Nobody changes a record or switches provider during that time.",
      "The records stay as they were when read.",
      "Resolvers, mail senders and browsers behave as the cited standards describe.",
      "Only reliance visible in public DNS is counted.",
    ],
    what_would_change_it: [
      "A standby provider or failover that DNS does not show.",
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
  const links: { from: string; to: string; relation: string }[] = [];
  for (const o of result.organisations) {
    nodes.push({ id: `org:${o.domain}`, type: "organisation", name: o.domain });
    for (const s of o.services) {
      if (!RELIES.includes(s.relies)) continue;
      const node = `service:${o.domain}:${s.service.replace(/ /g, "-")}`;
      nodes.push({ id: node, type: "service", name: s.service });
      links.push({ from: id, to: node, relation: `relies ${s.relies} (simulated)` }, { from: node, to: `org:${o.domain}`, relation: "service of" });
    }
  }
  return { nodes, links };
}
