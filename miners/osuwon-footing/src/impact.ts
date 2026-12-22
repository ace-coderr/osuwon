// Who depends on an organisation or service, following recorded public links only. No name is guessed and no effect is inferred.
import dataset from "./links.json" with { type: "json" };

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
  /** What the loss of the supplier does, only where a source says so. */
  effect?: { quote: string; url: string };
}
export interface Dataset {
  version: string;
  checked?: string;
  entities?: Record<string, string[]>;
  links: Link[];
}
export const DATASET = dataset as unknown as Dataset;

export const MAX_DEPTH = 3;
export const CHAIN_NOTE = "Each link says only what its source says. A chain of links does not show that a problem passes along it.";

const key = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9@]+/g, " ").replace(/\b(pty|ltd|limited)\b/g, "").replace(/^ *the /, "").replace(/\s+/g, " ").trim();

function names(data: Dataset): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of data.links) for (const n of [l.supplier, l.customer]) out.set(key(n), n);
  for (const [name, aliases] of Object.entries(data.entities ?? {})) for (const a of aliases) out.set(key(a), name);
  return out;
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

const question = (l: Link) => `If ${l.supplier} stops supplying ${l.supplies}, what does ${l.customer} lose, and does it have another supplier for it?`;

export interface Dependent {
  order: number;
  organisation: string;
  depends_on: string;
  path: Step[];
  effect: string;
  question: string | null;
}

export function impact(asked: string, depth: number = MAX_DEPTH, data: Dataset = DATASET) {
  const known = names(data);
  const k = key(asked);
  const organisation = known.get(k) ?? null;
  // A service is matched by its words in a link, for example Bank@Post or gift card.
  // A named service belongs to one supplier. Words that fit several suppliers' links (software, cloud) name no service.
  const fitting = organisation || k.length < 4 ? [] : data.links.filter((l) => ` ${key(`${l.supplies} ${l.service ?? ""}`)} `.includes(` ${k} `));
  const providers = [...new Set(fitting.map((l) => l.supplier))];
  const serving = providers.length === 1 ? fitting : [];
  const matched_as = organisation ? "organisation" : serving.length ? "service" : null;
  const name = organisation ?? (serving.length ? asked.trim() : null);

  const dependents: Dependent[] = [];
  const seen = new Set<string>(organisation ? [organisation] : []);
  let frontier: { name: string; path: Link[] }[] = organisation ? [{ name: organisation, path: [] }] : [];
  let loops = 0;
  const follow = (from: string, l: Link, path: Link[], next: typeof frontier) => {
    if (l.status === "historical") return;
    if (seen.has(l.customer)) {
      if (path.some((p) => p.supplier === l.customer)) loops++;
      return;
    }
    seen.add(l.customer);
    const full = [...path, l];
    dependents.push({ order: full.length, organisation: l.customer, depends_on: from, path: full.map(step), effect: l.effect?.quote ?? "unknown", question: l.effect ? null : question(l) });
    next.push({ name: l.customer, path: full });
  };
  for (let order = 1; order <= depth && name; order++) {
    const next: typeof frontier = [];
    if (order === 1 && matched_as === "service") for (const l of serving) follow(name, l, [], next);
    else for (const at of frontier) for (const l of data.links) if (l.supplier === at.name) follow(at.name, l, at.path, next);
    frontier = next;
  }

  const ended = data.links.filter((l) => l.status === "historical" && (l.supplier === organisation || serving.includes(l))).map(step);
  const suppliers = organisation ? data.links.filter((l) => l.customer === organisation).map(step) : [];
  const close = matched_as || k.length < 3 ? [] : [...new Set([...known].filter(([other]) => other.includes(k) || (other.length > 3 && k.includes(other))).map(([, n]) => n))].slice(0, 5);
  const perOrder = [1, 2, 3].map((n) => dependents.filter((d) => d.order === n).map((d) => d.organisation));
  const reason = !name
    ? `"${asked.trim()}" is not in the dataset, so nothing can be said about who depends on it.${providers.length > 1 ? ` The words appear in links from several suppliers (${providers.slice(0, 5).join(", ")}): name the supplier.` : ""}${close.length ? ` Names held that look similar, not assumed to be the same: ${close.join(", ")}.` : ""}`
    : !dependents.length
      ? `No organisation is recorded as depending on ${name} now.${ended.length ? ` ${ended.length} ended link(s) are listed separately.` : ""} That is not evidence that none does.`
      : `Recorded as depending on ${name} directly: ${perOrder[0].join(", ")}.${perOrder[1].length + perOrder[2].length ? ` Further along the recorded links, which may concern unrelated services: ${perOrder[1].length ? `${perOrder[1].join(", ")} (two steps)` : ""}${perOrder[2].length ? `; ${perOrder[2].join(", ")} (three steps)` : ""}.` : ""} What a disruption would do is unknown where no source says.`;

  const ids = new Set<string>();
  const nodes: { id: string; type: "organisation" | "service"; name: string }[] = [];
  const links: { from: string; to: string; relation: string; strength: string }[] = [];
  const node = (n: string, type: "organisation" | "service") => {
    const id = `${type === "service" ? "service" : "org"}:${key(n)}`;
    if (!ids.has(id)) nodes.push({ id, type, name: n }), ids.add(id);
    return id;
  };
  if (name) node(name, matched_as === "service" ? "service" : "organisation");
  for (const d of dependents) {
    const last = d.path[d.path.length - 1];
    links.push({ from: node(last.supplier, "organisation"), to: node(last.customer, "organisation"), relation: `supplies ${last.supplies}`, strength: last.status });
  }

  return {
    query: "impact" as const,
    asked: asked.trim(),
    recognised: matched_as !== null,
    matched_as,
    name,
    depth,
    reason,
    summary: reason,
    dependents,
    ended_links_not_followed: ended,
    recorded_suppliers: suppliers,
    similar_names: close,
    loops_met: loops,
    note: CHAIN_NOTE,
    coverage: coverage(data),
    map: { nodes, links },
  };
}
