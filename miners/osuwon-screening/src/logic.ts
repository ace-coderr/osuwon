// Matching a name against the indexed lists. Exact and possible are kept apart, and only exact counts as matched.
import { canon, core, LEGAL, spellingsOf, words } from "./names.ts";

export type ListCode = "O" | "C" | "U";
export const LIST_NAMES: Record<ListCode, string> = { O: "OFAC SDN", C: "OFAC Consolidated (non-SDN)", U: "UK Sanctions List" };
export const TYPES = { i: "individual", e: "entity", v: "vessel", a: "aircraft" } as const;

export interface Line {
  words: string[];
  name: string;
  /** "p" the listed name, "a" an alias, "w" an alias the list itself calls weak. */
  kind: "p" | "a" | "w";
  list: ListCode;
  entry: string;
  type: keyof typeof TYPES;
  programme: string;
  designated: string;
}

export function parseLine(line: string): Line {
  const [norm, name, kind, list, entry, type, programme, designated] = line.split("\t");
  return { words: norm!.trim().split(" "), name: name!, kind: kind as Line["kind"], list: list as ListCode, entry: entry!, type: type as Line["type"], programme: programme ?? "", designated: designated ?? "" };
}

/** The name in a question such as "Is X on a sanctions list?" */
export function nameFromText(text: string): string {
  let t = text.replace(/\s+/g, " ").trim().replace(/[?.!]+$/, "");
  t = t.replace(/^(?:please )?(?:can you )?(?:(?:check|screen|search|verify|look up)(?: (?:whether|if|for))?|(?:is|are) there (?:any )?sanctions (?:on|against)|is|are|does|do|has|have|sanctions? (?:check|screening|status) (?:for|of|on))\s+/i, "");
  t = t.replace(/\s+(?:(?:is|are|been|currently|listed|appear(?:s|ed)?|named)\s+)*(?:(?:on|in|against)\s+(?:a |any |the )?(?:[\w'-]+ ){0,3}?(?:sanctions?|sdn|ofac|watch)(?:[\w'-]*\s?){0,3}|(?:sanctioned|blacklisted|designated|under sanctions)(?:\s+by\s+[\w .]+)?)$/i, "");
  return t.replace(/^(?:the (?:name|person|company|entity) )/i, "").replace(/^["'“]+|["'”]+$/g, "").trim();
}

const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join(" ") === [...b].sort().join(" ");

/** True when one word can be turned into the other by one change. */
export function oneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, n: number) => x.slice(n);
  return a.length === b.length ? rest(a, i + 1) === rest(b, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2)) : a.length > b.length ? rest(a, i + 1) === rest(b, i) : rest(a, i) === rest(b, i + 1);
}

export interface Hit {
  line: Line;
  match: "exact" | "possible";
  score: number;
  why: string;
}

/** How one listed name compares with the name asked, or null when they are not alike. */
export function compare(asked: readonly string[], line: Line): Hit | null {
  const hit = (match: Hit["match"], score: number, why: string): Hit => ({ line, match, score, why });
  const company = line.type !== "i";
  const bare = (w: readonly string[]) => w.filter((x) => !LEGAL.has(x));
  const exact = same(asked, line.words) || (company && bare(asked).length > 0 && same(bare(asked), bare(line.words)));
  if (exact) {
    if (line.kind === "w") return hit("possible", 0.7, "a weak alias, not enough to identify on its own");
    if (line.type === "i" && core(asked).length < 2) return hit("possible", 0.5, "one word, not enough to identify a person");
    return hit("exact", 1, line.kind === "p" ? "the listed name" : "a listed alias");
  }
  const q = core(asked).map(canon), l = core(line.words).map(canon);
  const missing = q.filter((w) => !l.includes(w)), extra = l.filter((w) => !q.includes(w));
  if (q.length >= 2 && !missing.length && !extra.length) return hit("possible", 0.9, "the same words in another spelling or form");
  if (q.length >= 2 && !missing.length) return hit("possible", Math.max(0.5, Math.round((q.length / l.length) * 90) / 100), "the listed name has more words");
  if (l.length >= 2 && !extra.length) return hit("possible", Math.max(0.4, Math.round((l.length / q.length) * 80) / 100), "the name asked has more words");
  if (q.length >= 2 && q.length === l.length && missing.length === 1 && extra.length === 1 && oneEdit(missing[0]!, extra[0]!)) return hit("possible", 0.8, "one word differs by a letter");
  // One word alone: a surname or a company's short name. A full company name ("Apple Inc") is not matched on one word of it.
  if (q.length === 1 && !asked.some((w) => LEGAL.has(w)) && l.length <= (company ? 5 : 3) && l.includes(q[0]!)) return hit("possible", Math.round((1 / l.length) * 80) / 100 || 0.2, "one word of the listed name");
  return null;
}

/** The keys a name is looked up under: its identifying words, each in one spelling. */
export const keysOf = (name: string) => [...new Set(core(words(name)).map(canon))].slice(0, 8);

/**
 * The lines that share enough words with the name to be compared at all. Taking every line of a shard apart would cost more
 * than the 10 ms of CPU a request has, so one pattern per shard picks them out. A line begins with the words of the name,
 * each with a space either side, then a tab. `shards` are those of `keys`, in that order.
 */
function candidates(keys: readonly string[], shards: readonly string[]): Set<string> {
  const found = new Set<string>();
  const any = (words: readonly string[]) => `(?:${words.flatMap(spellingsOf).map((s) => s.replace(/[^\p{L}\p{N}]/gu, "")).join("|")})`;
  const has = (words: readonly string[]) => `[^\\t\\n]* ${any(words)} `;
  // With three words or more a line must share two, so the commonest word (the longest shard) need not be searched:
  // a line with it and another is also in the other word's shard.
  const skip = keys.length >= 3 ? shards.reduce((big, s, i) => (s.length > shards[big]!.length ? i : big), 0) : -1;
  for (const [i, key] of keys.entries()) {
    if (i === skip) continue;
    const others = keys.filter((k) => k !== key);
    // One word: the lines that hold it. Two: both, or one of them in a short name, which may differ by a letter.
    // More: two of them at least.
    const also = !others.length ? "" : keys.length === 2 ? `(?=${has(others)}|(?: [^ \\t\\n]+){1,4} \\t)` : `(?=${has(others)})`;
    for (const line of shards[i]!.match(new RegExp(`^(?=${has([key])})${also}.*$`, "gm")) ?? []) found.add(line);
  }
  return found;
}

/** The hits for a name, one for each entry, exact first. `shards` are those of `keysOf(name)`, in that order. */
export function screen(name: string, shards: readonly string[]): Hit[] {
  const asked = words(name);
  const best = new Map<string, Hit>();
  for (const line of candidates(keysOf(name), shards)) {
    const hit = compare(asked, parseLine(line));
    if (!hit) continue;
    const key = `${hit.line.list}|${hit.line.entry}`, had = best.get(key);
    if (!had || hit.score > had.score || (hit.score === had.score && hit.line.kind === "p")) best.set(key, hit);
  }
  return [...best.values()].sort((a, b) => (a.match === b.match ? b.score - a.score || a.line.list.localeCompare(b.line.list) : a.match === "exact" ? -1 : 1));
}
