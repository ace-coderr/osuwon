// Who depends on an organisation or service, following recorded public links only. No name is guessed and no effect is inferred.
import dataset from "./links.json" with { type: "json" };
import { OPERATES_NAMES, OPERATES_SOURCE, operatesAt, operatesWords } from "./operates.ts";

export interface Link {
  id: string;
  supplier: string;
  customer: string;
  supplies: string;
  service: string | null;
  quote: string;
  url: string;
  source_type: string;
  document_date: string | null;
  checked: string;
  status: string;
  status_reason: string;
  /** The end of a contract period, where the notice states one. */
  end_date?: string;
  /** What the loss of the supplier does, only where a source says so. */
  effect?: { quote: string; url: string };
  /** What a disruption of the customer does to the supplier, only where a source says so. */
  lost_orders?: { quote: string; url: string };
}
export interface Dataset {
  version: string;
  checked?: string;
  entities?: Record<string, string[]>;
  /** Short names that could mean another organisation: offered back with the names held, never matched. */
  suggest?: Record<string, string[]>;
  /** Stock exchange codes of companies held. */
  tickers?: Ticker[];
  /** Legal Entity Identifiers, by organisation name, each checked at GLEIF's API on the date given. */
  lei?: Record<string, Lei>;
  links: Link[];
}
export interface Ticker {
  code: string;
  exchange: string;
  name: string;
  /** False where the bare code also means something else: then it is only offered, unless the exchange is written. */
  alone?: false;
}
export interface Lei {
  code: string;
  legal_name: string;
  /** GLEIF's registration status. "LAPSED" means the record has not been renewed, so its details may be out of date. */
  registration: string;
  checked: string;
}
export const DATASET = dataset as unknown as Dataset;

export const MAX_DEPTH = 3;
export const CHAIN_NOTE = "Each link says only what its source says. A chain of links does not show that a problem passes along it.";

// Apostrophes and accents are dropped first, so "Domino's" and "Nestlé" are read as they are usually typed.
const key = (s: string) => s.normalize("NFKD").replace(/[\u0300-\u036f'\u2019]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9@]+/g, " ").replace(/\b(pty|ltd|limited)\b/g, "").replace(/^ *the /, "").replace(/\s+/g, " ").trim();

function names(data: Dataset): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of data.links) for (const n of [l.supplier, l.customer]) out.set(key(n), n);
  for (const [name, aliases] of Object.entries(data.entities ?? {})) for (const a of aliases) out.set(key(a), name);
  return out;
}

/** A question written as an exchange code: "WOW", "ASX:WOW" or "WOW.AX". */
function codes(asked: string, data: Dataset): { sure: Ticker | null; unsure: string[] } {
  const m = asked.trim().toUpperCase().match(/^(?:(ASX|NYSE|NASDAQ|LSE) ?: ?)?([A-Z]{2,5})(?:\.(AX|L))?$/);
  if (!m) return { sure: null, unsure: [] };
  const exchange = m[1] ?? (m[3] === "AX" ? "ASX" : m[3] === "L" ? "LSE" : null);
  const found = (data.tickers ?? []).filter((t) => t.code === m[2] && (!exchange || t.exchange === exchange));
  const sure = found.find((t) => exchange || t.alone !== false) ?? null;
  return { sure, unsure: sure ? [] : found.map((t) => t.name) };
}

export function coverage(data: Dataset) {
  const count = (status: string) => data.links.filter((l) => l.status === status).length;
  return {
    links_held: data.links.length,
    organisations: new Set(data.links.flatMap((l) => [l.supplier, l.customer])).size,
    current: count("current"),
    unclear: count("unclear"),
    historical: count("historical"),
    sources_checked: data.checked ?? null,
    dataset_version: data.version,
    note: `${data.links.length} links from public documents are held. A missing link does not mean there is no dependency.`,
  };
}

const step = (l: Link) => ({
  supplier: l.supplier,
  customer: l.customer,
  supplies: l.supplies,
  service: l.service,
  quote: l.quote,
  source_url: l.url,
  source_type: l.source_type,
  document_date: l.document_date,
  checked: l.checked,
  status: l.status,
});
export type Step = ReturnType<typeof step>;

/** Which way a list runs: down to those who buy from the disrupted organisation, or up to those who sell to it. */
type Side = "relies on it" | "sells to it";

export interface Exposed {
  order: number;
  organisation: string;
  lei?: string;
  /** For each step, how it reads: "A relies on B" down one side, "A sells to B" up the other. A path never turns round. */
  path: (Step & { reads: string })[];
  supplies: string;
  effect: string;
  question: string | null;
}

export function impact(asked: string, depth: number = MAX_DEPTH, full: Dataset = DATASET, asOf: string | null = null) {
  // With as_of, only links whose documents had been published by then are walked, listed or counted; a contract still
  // running on that date was current on it. Names are recognised from the whole list.
  const data: Dataset = asOf === null ? full : { ...full, links: full.links.filter((l) => l.document_date !== null && l.document_date <= asOf).map((l) => (l.status === "historical" && l.end_date && l.end_date > asOf ? { ...l, status: "current" } : l)) };
  const known = names(full);
  const k = key(asked);
  // A name held comes first; then an exchange code, which the answer says it has read as one.
  const code = codes(asked, data);
  const ticker = known.has(k) ? null : code.sure;
  const organisation = known.get(k) ?? ticker?.name ?? null;
  // A service is matched by its words in a link, for example Bank@Post or gift card.
  // A named service belongs to one supplier. Words that fit several suppliers' links (software, cloud) name no service.
  // A word out of an organisation's name ("Uber", "Treasury") is someone trying to name it, not a service: offer, do not pick.
  const partOfName = !organisation && (data.suggest?.[k] !== undefined || code.unsure.length > 0 || [...known.keys()].some((n) => ` ${n} `.includes(` ${k} `)));
  const fitting = organisation || partOfName || k.length < 4 ? [] : data.links.filter((l) => ` ${key(`${l.supplies} ${l.service ?? ""}`)} `.includes(` ${k} `));
  const providers = [...new Set(fitting.map((l) => l.supplier))];
  const serving = providers.length === 1 ? fitting : [];
  const matched_as = organisation ? "organisation" : serving.length ? "service" : null;
  const name = organisation ?? (serving.length ? asked.trim() : null);

  let loops = 0;
  const walk = (side: Side): Exposed[] => {
    const down = side === "relies on it";
    const near = (l: Link) => (down ? l.supplier : l.customer);
    const far = (l: Link) => (down ? l.customer : l.supplier);
    const out: Exposed[] = [];
    const seen = new Set<string>(organisation ? [organisation] : []);
    let frontier: { name: string; path: Link[] }[] = organisation ? [{ name: organisation, path: [] }] : [];
    const follow = (l: Link, path: Link[], next: typeof frontier) => {
      if (l.status === "historical") return;
      const to = far(l);
      if (seen.has(to)) {
        if (path.some((p) => near(p) === to)) loops++;
        return;
      }
      seen.add(to);
      const full = [...path, l];
      const stated = down ? l.effect : l.lost_orders;
      out.push({
        order: full.length,
        organisation: to,
        ...(data.lei?.[to] && { lei: data.lei[to].code }),
        path: full.map((p) => ({ ...step(p), reads: down ? `${p.customer} relies on ${p.supplier}` : `${p.supplier} sells to ${p.customer}` })),
        supplies: l.supplies,
        effect: stated?.quote ?? "unknown",
        question: stated ? null : down
          ? `If ${l.supplier} stops supplying ${l.supplies}, what does ${l.customer} lose, and does it have another supplier for it?`
          : `While ${l.customer} is disrupted, is what ${l.supplier} supplies (${l.supplies}) still ordered or paid for, and how much of its business is that?`,
      });
      next.push({ name: to, path: full });
    };
    for (let order = 1; order <= depth && name; order++) {
      const next: typeof frontier = [];
      // A named service has customers; nobody is recorded as selling to a service.
      if (order === 1 && matched_as === "service") { if (down) for (const l of serving) follow(l, [], next); }
      else for (const at of frontier) for (const l of data.links) if (near(l) === at.name) follow(l, at.path, next);
      frontier = next;
    }
    return out;
  };
  const relies = walk("relies on it");
  const sells = walk("sells to it");

  const ended = data.links.filter((l) => l.status === "historical" && (l.supplier === organisation || l.customer === organisation || serving.includes(l))).map(step);
  // Read from its own list, after both walks, and never fed back into them.
  const held = operatesAt(key, asked);
  const operates = asOf !== null && asOf < OPERATES_SOURCE.released ? { name: null, entries: [] as typeof held.entries } : held;
  const candidates = [...known, ...OPERATES_NAMES.map((n) => [key(n), n] as const)];
  const offered = [...(data.suggest?.[k] ?? []), ...(organisation ? [] : code.unsure)];
  const similar = k.length < 3 ? [] : candidates.filter(([other]) => ` ${other}`.includes(` ${k}`) || (other.length > 3 && ` ${k} `.includes(` ${other} `))).map(([, n]) => n);
  // A name held in full can still have a namesake beside it (Asahi, Asahi Beverages): said, and not merged.
  const namesakes = !organisation ? [] : [...new Set(known.values())].filter((n) => n !== organisation && (key(n).startsWith(`${key(organisation)} `) || key(organisation).startsWith(`${key(n)} `)));
  const close = matched_as ? namesakes : operates.name ? [] : [...new Set([...offered, ...similar])].slice(0, 5);
  const listed = (list: Exposed[]) => {
    const names = list.slice(0, 8).map((d) => `${d.organisation} (${d.supplies.length > 60 ? `${d.supplies.slice(0, 57)}...` : d.supplies})`);
    return `${names.join(", ")}${list.length > 8 ? ` and ${list.length - 8} more` : ""}`;
  };
  const words = (side: string, list: Exposed[]) => {
    const direct = list.filter((d) => d.order === 1);
    const further = list.filter((d) => d.order > 1);
    return !list.length ? `${side}: none recorded.` : `${side}: ${listed(direct)}.${further.length ? ` Further along the same direction: ${further.slice(0, 8).map((d) => `${d.organisation} (${d.order} steps, through ${d.path.slice(0, -1).map((p) => (side === "Relies on it" ? p.customer : p.supplier)).join(", then ")})`).join(", ")}${further.length > 8 ? ` and ${further.length - 8} more` : ""}.` : ""}`;
  };
  const linked = !name
    ? operates.name
      ? `No supplier or customer link is recorded for ${operates.name}.`
      : `"${asked.trim()}" is not in the dataset, so nothing can be said about who depends on it.${providers.length > 1 ? ` The words appear in links from several suppliers (${providers.slice(0, 5).join(", ")}): name the supplier.` : ""}${close.length ? ` Names held that look similar, not assumed to be the same: ${close.join(", ")}.` : ""}`
    : !relies.length && !sells.length
      ? `No organisation is recorded as relying on or selling to ${name} ${asOf === null ? "now" : `in a document published by ${asOf}`}.${ended.length ? ` ${ended.length} ended link(s) are listed separately.` : ""} That is not evidence that none does.`
      : `${name}. ${words("Relies on it", relies)}${matched_as === "service" ? "" : ` ${words("Sells to it", sells)}`} A link does not show that a disruption reaches either side; its effect is unknown where no source says.`;

  const beside = namesakes.length ? `Also held under its own name, and not assumed to be the same: ${namesakes.join(", ")}.` : "";
  const readAs = ticker ? `"${asked.trim()}" is read as the ${ticker.exchange} code for ${ticker.name}.` : "";
  const dated = asOf === null ? "" : `As of ${asOf}, from documents published by then only.`;
  const reason = [dated, readAs, linked, beside, operatesWords(operates)].filter(Boolean).join(" ");

  const ids = new Set<string>();
  const nodes: { id: string; type: "organisation" | "service"; name: string; lei?: string }[] = [];
  const links: { from: string; to: string; relation: string; strength: string; group: Side }[] = [];
  const node = (n: string, type: "organisation" | "service") => {
    const id = `${type === "service" ? "service" : "org"}:${key(n)}`;
    const lei = type === "organisation" ? data.lei?.[n]?.code : undefined;
    if (!ids.has(id)) nodes.push({ id, type, name: n, ...(lei && { lei }) }), ids.add(id);
    return id;
  };
  if (name) node(name, matched_as === "service" ? "service" : "organisation");
  for (const [group, list] of [["relies on it", relies], ["sells to it", sells]] as const) {
    for (const d of list) {
      const last = d.path[d.path.length - 1];
      // The arrow always points the way the supply goes.
      links.push({ from: node(last.supplier, "organisation"), to: node(last.customer, "organisation"), relation: `supplies ${last.supplies}`, strength: last.status, group });
    }
  }

  return {
    query: "impact" as const,
    asked: asked.trim(),
    ...(asOf !== null && { as_of: asOf }),
    recognised: matched_as !== null,
    matched_as,
    ...(ticker && { read_as: { exchange: ticker.exchange, code: ticker.code } }),
    name,
    ...(organisation && data.lei?.[organisation] && { lei: data.lei[organisation].code, lei_record: data.lei[organisation] }),
    depth,
    reason,
    relies_on_it: relies,
    sells_to_it: sells,
    operates_at: operates.entries,
    ended_links_not_followed: ended,
    similar_names: close,
    loops_met: loops,
    note: CHAIN_NOTE,
    coverage: coverage(data),
    map: { nodes, links },
  };
}
