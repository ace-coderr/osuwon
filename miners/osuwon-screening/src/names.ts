// How a name is read, the same when the lists are indexed and when a name is asked.
const LETTERS: Record<string, string> = { "ø": "o", "ł": "l", "đ": "d", "ð": "d", "ß": "ss", "æ": "ae", "œ": "oe", "ı": "i", "þ": "th" };

/** Accents, case, punctuation and apostrophes removed: the words of a name. */
export function words(name: string): string[] {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[øłđðßæœıþ]/g, (c) => LETTERS[c]!).replace(/['’‘`ʼʿʾ´]/g, "").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** Particles that say nothing about who is meant. */
export const PARTICLES = new Set(["al", "el", "bin", "bint", "ben", "ibn", "de", "del", "la", "le", "da", "van", "von", "der", "the", "of", "and", "y", "for"]);
/** Legal forms, which a company is as often named without. */
export const LEGAL = new Set(["ltd", "limited", "llc", "inc", "incorporated", "co", "company", "corp", "corporation", "sa", "ag", "gmbh", "plc", "jsc", "pjsc", "ooo", "oao", "zao", "pao", "ojsc", "cjsc", "bv", "srl", "sarl", "pte", "fze", "nv", "llp", "lp", "joint", "stock", "public", "open", "closed"]);

const SPELLINGS = [
  "muhammad mohammed mohamed mohammad muhammed mohamad muhamad mohamud", "ahmad ahmed", "hussein husayn hussain husain hussayn", "yusuf youssef yousef yusef",
  "abdul abd abdal", "sergey sergei serguei", "aleksandr alexander aleksander alexandr", "aleksey alexei alexey aleksei", "dmitry dmitriy dmitri dimitri",
  "yuriy yury yuri iurii", "andrey andrei", "nikolay nikolai", "mikhail michail", "yevgeny evgeny yevgeniy evgeniy", "qasim kassem qassem kasim", "hassan hasan", "said saeed sayyid sayed",
];
const spelling = new Map<string, string>();
for (const group of SPELLINGS) for (const [first, ...rest] = [group.split(" ")[0]!, ...group.split(" ")]; rest.length; ) spelling.set(rest.pop()!, first!);

/** Every spelling that is read as the word given. */
export const spellingsOf = (word: string) => [word, ...[...spelling].filter(([other, first]) => first === word && other !== word).map(([other]) => other)];

/** One spelling for the common transliterations of one name. Used to find possible matches, never exact ones. */
export const canon = (word: string) => spelling.get(word) ?? word;

/** The words that identify: particles and legal forms left out, unless nothing else is there. */
export function core(all: readonly string[]): string[] {
  const kept = all.filter((w) => !PARTICLES.has(w) && !LEGAL.has(w));
  return kept.length ? kept : [...all];
}

export const SHARDS = 128;

export function shardOf(word: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) h = Math.imul(h ^ word.charCodeAt(i), 0x01000193) >>> 0;
  return h % SHARDS;
}
