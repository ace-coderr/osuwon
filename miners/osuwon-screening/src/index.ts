import { invalidInput, unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import type { KvStore } from "../../../packages/feeds/src/kv.ts";
import { keysOf, LIST_NAMES, nameFromText, screen, TYPES, type Hit, type ListCode } from "./logic.ts";
import { shardOf, words } from "./names.ts";

export interface Env extends CoreEnv {
  LISTS?: KvStore;
}

export interface Meta {
  version: string;
  built_at: string;
  lists: { code: ListCode; date: string; names: number }[];
}

const SHOWN = 10;
const KEEP_MS = 10 * 60_000;
const LIMITS = [
  "Checks names only, against the OFAC SDN list, the OFAC Consolidated (non-SDN) list and the UK Sanctions List. The UN list itself is not read: its terms do not allow this use; UN designations the UK implements are on the UK list.",
  "A name match is not proof of identity. Confirm with the list's own identifiers (date of birth, address, document numbers) before acting.",
  "Accents, word order, legal forms of companies and a few common transliterations are handled; other spellings and names in other scripts may be missed. No match is not clearance.",
];

let meta: { at: number; value: Meta } | null = null;
const shards = new Map<number, { at: number; text: string }>();

async function readMeta(lists: KvStore): Promise<Meta> {
  if (meta && Date.now() - meta.at < KEEP_MS) return meta.value;
  const text = await lists.get("meta", "text");
  if (!text) throw unavailable("the sanctions lists are not loaded yet; try again later");
  const value = JSON.parse(text) as Meta;
  if (meta?.value.version !== value.version) shards.clear();
  meta = { at: Date.now(), value };
  return value;
}

async function readShard(lists: KvStore, n: number): Promise<string> {
  const hit = shards.get(n);
  if (hit && Date.now() - hit.at < KEEP_MS) return hit.text;
  const text = (await lists.get(`s:${n}`, "text")) ?? "";
  shards.set(n, { at: Date.now(), text });
  return text;
}

const entry = (h: Hit, dates: Meta["lists"]) => ({
  name: h.line.name,
  list: LIST_NAMES[h.line.list],
  entry: h.line.entry,
  list_date: dates.find((d) => d.code === h.line.list)?.date ?? "",
  match: h.match,
  score: h.score,
  why: h.why,
  type: TYPES[h.line.type],
  programme: h.line.programme,
  ...(h.line.designated && { date_designated: h.line.designated }),
});

const and = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

export function sentence(name: string, hits: readonly Hit[], lists: string[], dates: string): string {
  const exact = hits.filter((h) => h.match === "exact"), possible = hits.filter((h) => h.match === "possible");
  const show = (h: Hit) => `${h.line.name} (${LIST_NAMES[h.line.list]} entry ${h.line.entry}, ${h.line.programme || "no programme given"})`;
  if (exact.length) {
    return `Yes, the name "${name}" matches a sanctions list entry exactly: ${show(exact[0]!)}; it appears on ${and([...new Set(exact.map((h) => LIST_NAMES[h.line.list]))])}. A name match is not proof of the same person or company: check the entry's identifiers.`;
  }
  if (possible.length) {
    return `No exact match: "${name}" is not a listed name on the ${and(lists)} (${dates}). ${possible.length} ${possible.length === 1 ? "entry has a similar name" : "entries have similar names"}, such as ${show(possible[0]!)}; a similar name is not a match and says nothing about whether this person or company is under sanctions.`;
  }
  return `No match: "${name}" is not on the ${and(lists)} (${dates}).`;
}

export const miner = createMiner<Env>({
  miner: "osuwon-screening",
  version: "1.0.0",
  intent: "SANCTIONS_SCREENING_MATCH_GENERAL",
  path: "/screen",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: async (env) => ({ lists: env.LISTS ? await readMeta(env.LISTS).then((m) => ({ built_at: m.built_at, dates: Object.fromEntries(m.lists.map((l) => [LIST_NAMES[l.code], l.date])) }), () => null) : null }),
  async answer(params, env) {
    const text = requireText(params, "name", 256);
    const name = nameFromText(text) || text;
    const all = words(name);
    if (!all.length || !/\p{L}/u.test(name)) throw invalidInput("name must contain letters");
    if (all.length > 20) throw invalidInput("name is over 20 words; send the name alone");
    if (!env.LISTS) throw unavailable("the sanctions lists are not loaded yet; try again later");
    const about = await readMeta(env.LISTS);
    const texts = await Promise.all(keysOf(name).map((key) => readShard(env.LISTS!, shardOf(key))));
    const hits = screen(name, texts);
    const lists = about.lists.map((l) => LIST_NAMES[l.code]);
    const dates = and(about.lists.map((l) => `${LIST_NAMES[l.code]} dated ${l.date}`));
    const exact = hits.filter((h) => h.match === "exact");
    return {
      inputs: { name: text },
      method: "Compares the words of the name, without accents, case or order, with every name and alias on the lists. Matched means an exact name or alias; similar names are listed apart. No language model.",
      sources: [
        { name: "US Treasury OFAC, SDN and Consolidated Sanctions Lists", url: "https://ofac.treasury.gov/sanctions-list-service", date: about.lists.find((l) => l.code === "O")?.date, licence: "US government work" },
        { name: "UK Sanctions List, FCDO", url: "https://www.gov.uk/government/publications/the-uk-sanctions-list", date: about.lists.find((l) => l.code === "U")?.date, licence: "Contains public sector information licensed under the Open Government Licence v3.0." },
      ],
      limits: LIMITS,
      result: {
        answer: sentence(name, hits, lists, dates),
        name,
        matched: exact.length > 0,
        matches: hits.slice(0, SHOWN).map((h) => entry(h, about.lists)),
        lists,
        match_score: hits[0]?.score ?? 0,
        exact_entries: exact.length,
        possible_entries: hits.length - exact.length,
      },
    };
  },
});

export default { fetch: miner.fetch };
