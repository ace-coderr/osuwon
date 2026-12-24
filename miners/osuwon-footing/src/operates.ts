// Who ran a terminal at which port, as one government report described it. Looked up by exact name and kept
// apart from the supplier and customer links: nothing here is walked, so it can never become part of a chain.
import data from "./operates.json" with { type: "json" };

export interface Operates {
  operator: string;
  port: string;
  city: string;
  terminal?: string;
  as_of: string;
  quote: string;
  source_url: string;
}
export const OPERATES_SOURCE = data.source;
export const OPERATES_CREDIT = data.collected_by;
export const OPERATES_NAMES = Object.keys(data.aliases);

export function operatesAt(key: (s: string) => string, asked: string): { name: string | null; entries: Operates[] } {
  const k = key(asked);
  const found = Object.entries(data.aliases).find(([, aliases]) => (aliases as string[]).some((a) => key(a) === k));
  const name = found?.[0] ?? null;
  const entries = data.records
    .filter((r) => r.operator === name || r.port === name)
    .map((r) => ({ ...r, as_of: data.as_of, source_url: data.source.url }));
  return { name, entries };
}

const list = (all: string[]) => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}`);

export function operatesWords({ name, entries }: { name: string | null; entries: Operates[] }): string {
  if (!entries.length) return "";
  const operator = entries[0]!.operator === name;
  const what = operator
    ? `${name} as running a container terminal at ${list(entries.map((e) => e.port))}`
    : `${list(entries.map((e) => e.operator))} as running a container terminal at ${name}`;
  return `Listed apart, as of ${entries[0]!.as_of}: the Productivity Commission described ${what}. That is not a supplier or customer link, and no effect follows from it.`;
}
