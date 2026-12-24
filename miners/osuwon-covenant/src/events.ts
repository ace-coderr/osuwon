/**
 * One reported action at a time. A sentence of the record can hold several ("tuned the pianos and sent an invoice"), so it is
 * cut into actions, and each is read for who did it, what was done, to what, for how much and when.
 */
import { findMoney } from "../../../packages/core/src/text.ts";

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(?:January|February|March|April|May|June|July|August|September|October|November|December)";
export const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?(?!\\d)|\\d{4}-\\d{2}-\\d{2})`;
const ANY_DATE = new RegExp(`\\b${DATE}`, "gi");

const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth", "twenty-first", "twenty-second", "twenty-third", "twenty-fourth", "twenty-fifth", "twenty-sixth", "twenty-seventh", "twenty-eighth", "twenty-ninth", "thirtieth", "thirty-first"];
const SMALL = `(?:${UNITS.slice(1).join("|")})`;
const UNDER_100 = `(?:(?:${TENS.join("|")})(?:[- ](?:${UNITS.slice(1, 10).join("|")}))?|${UNITS.slice(2).join("|")})`;
const WORD_NUMBER = new RegExp(`\\b(?:(?:${SMALL})\\s+thousand(?:,?\\s+(?:and\\s+)?)?)?(?:(?:${SMALL})\\s+hundred(?:\\s+(?:and\\s+)?${UNDER_100}|\\s+and\\s+one)?|${UNDER_100})\\b|\\b(?:${SMALL})\\s+thousand\\b`, "gi");

function numberOf(words: string): number {
  let total = 0;
  let part = 0;
  for (const w of words.toLowerCase().split(/[\s,-]+/)) {
    if (w === "and") continue;
    if (w === "hundred") part *= 100;
    else if (w === "thousand") { total += part * 1000; part = 0; }
    else part += UNITS.indexOf(w) >= 0 ? UNITS.indexOf(w) : (TENS.indexOf(w) + 2) * 10;
  }
  return total + part;
}

const SHORT_MONTH: Record<string, string> = { jan: "January", feb: "February", mar: "March", apr: "April", jun: "June", jul: "July", aug: "August", sep: "September", sept: "September", oct: "October", nov: "November", dec: "December" };

/** The same words with dates and numbers written one way: "the third of May" is "the 3 May", "fourteen days" is "14 days". */
export function plain(text: string): string {
  const ord = new RegExp(`\\b(${[...ORDINALS].reverse().join("|").replace(/-/g, "[- ]")})\\s+(?:day\\s+)?of\\s+(${MONTH})`, "gi");
  return text
    .replace(ord, (_, o, m) => `${ORDINALS.indexOf(o.toLowerCase().replace(" ", "-")) + 1} ${m}`)
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+)?of\\s+(${MONTH})`, "gi"), "$1 $2")
    .replace(new RegExp(`\\b(${MONTH})\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)`, "gi"), "$2 $1")
    .replace(/\b(\d{1,2}(?:st|nd|rd|th)?)\s+(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?/g, (_, d, m) => `${d} ${SHORT_MONTH[m.toLowerCase()]}`)
    .replace(WORD_NUMBER, (w) => String(numberOf(w)));
}

const isoOf = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : null;
};
/** "2 November" takes the year the text uses elsewhere. */
export function isoDate(text: string, year: number): string | null {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (iso) return isoOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const name = /(?:january|february|march|april|may|june|july|august|september|october|november|december)/i.exec(text)?.[0].toLowerCase();
  const day = /\b\d{1,2}(?=(?:st|nd|rd|th)?\b)/.exec(text)?.[0];
  const full = /\b\d{4}\b/.exec(text)?.[0];
  return name && day ? isoOf(full ? Number(full) : year, MONTHS.indexOf(name) + 1, Number(day)) : null;
}
export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Which kind of doing a verb is. */
const FAMILIES: [string, RegExp][] = [
  ["pay", /^(?:pay|pays|paid|paying|settle[sd]?|settling|remit\w*|transferr?(?:ed|s|ing)?)\b/],
  ["deliver", /^(?:deliver\w*|arriv\w+|reach(?:es|ed)|ship(?:s|ped|ping)?|dispatch\w*|suppl(?:y|ies|ied)|dropped off|brought|brings?|drops? off)\b/],
  ["submit", /^(?:submi\w+|send|sends|sent|files?|filed|lodg\w+|provid\w+|issu(?:e|es|ed)|hand(?:s|ed)? (?:over|in)|publish\w*|email\w*|post(?:s|ed)?)\b/],
  ["complete", /^(?:complet\w+|finish\w*|build\w*|built|install\w*|paint\w*|fit(?:s|ted)?|put(?:s)? up|erect\w*)\b/],
  ["repair", /^(?:repair\w*|fix(?:es|ed)?|mend\w*)\b/],
  ["upkeep", /^(?:clean\w*|inspect\w*|servic(?:e|es|ed|ing)|maintain\w*|tests?|tested|mow\w*|backed up|backs? up)\b/],
  ["tell", /^(?:notif\w+|told|tells?|inform\w*|respond\w*|repl(?:y|ies|ied)|answer\w*|warn\w*)\b/],
  ["return", /^(?:return\w*|refund\w*|repay\w*|repaid|hand(?:s|ed)? back|gave back|gives? back)\b/],
  ["collect", /^(?:collect\w*|pick(?:s|ed)? up)\b/],
  ["train", /^(?:train\w*|teach\w*|taught)\b/],
];
export const familiesOfVerb = (verb: string) => FAMILIES.filter(([, re]) => re.test(verb.toLowerCase())).map(([name]) => name);

/** Nouns that name an action by themselves: "payment arrived", "the delivery was late". */
export const NOUN_FAMILY: Record<string, string> = {
  payment: "pay", instalment: "pay", installment: "pay", deposit: "pay", balance: "pay", rent: "pay", fee: "pay", remittance: "pay", transfer: "pay", money: "pay", sum: "pay", amount: "pay", salary: "pay", wage: "pay", commission: "pay", charge: "pay", retainer: "pay", remainder: "pay",
  delivery: "deliver", shipment: "deliver", consignment: "deliver", load: "deliver",
  inspection: "upkeep", service: "upkeep", servicing: "upkeep", cleaning: "upkeep", maintenance: "upkeep", backup: "upkeep", mowing: "upkeep",
  repair: "repair",
  installation: "complete", completion: "complete", work: "complete", job: "complete", painting: "complete",
  report: "submit", return: "submit", statement: "submit", form: "submit", certificate: "submit", account: "submit", submission: "submit", filing: "submit",
  notice: "tell", notification: "tell", reply: "tell", response: "tell",
  refund: "return", repayment: "return",
  collection: "collect", training: "train", lesson: "train", workshop: "train",
  invoice: "invoice",
};
export const singular = (w: string) => w.toLowerCase().replace(/ies$/, "y").replace(/(ss|ch|sh|x)es$/, "$1").replace(/([^s])s$/, "$1");
export const nounFamily = (w: string) => NOUN_FAMILY[singular(w)];

const STOP = new Set("visit visits session sessions round rounds occasion occasions further nothing neither nor the and for its their his her was were has have had with that this these those from into onto over under than then also not but all both each every any some one per them they he she it will shall must may day days week weeks month months year years time date same full other whole part now yet still only just goods item items thing things everything order amount sum money january february march april june july august september october november december monday tuesday wednesday thursday friday saturday sunday first second third fourth last next final agreed said today".split(" "));
/** A word cut to its root, so "tuning" meets "tune" and "cleaned" meets "cleaning". */
export const root = (w: string) => singular(w).replace(/(?<=\p{L}{3})(?:ing|ed)$/u, "").replace(/e$/, "").slice(0, 5);
export const roots = (text: string, skip: Set<string> = new Set()) =>
  new Set((text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !STOP.has(w) && !STOP.has(singular(w)) && !skip.has(w) && !/[a-z]{3}ly$/.test(w) && !/^(?:usd|eur|gbp|ngn|cad|aud|chf|jpy|pounds?|euros?|dollars?|naira)$/.test(w)).map(root).filter((r) => r.length >= 3));

/** The verbs a noun could be made from: "placement" from "place", "vaccination" from "vaccinate", "delivery" from "deliver". */
export function verbsBehind(noun: string): string[] {
  const w = singular(noun);
  const out = [w, ...(w.endsWith("ification") ? [`${w.slice(0, -"ication".length)}y`] : [])];
  for (const end of ["ment", "ation", "ion", "ing", "al", "y", "ance", "ence"]) {
    if (w.length - end.length < 3 || !w.endsWith(end)) continue;
    const stem = w.slice(0, -end.length);
    out.push(stem, `${stem}e`, ...(/([b-df-hj-np-tv-z])\1$/.test(stem) ? [stem.slice(0, -1)] : []));
  }
  return out;
}

const IRREGULAR: Record<string, string> = { paid: "pay", repaid: "repay", sent: "send", built: "build", gave: "give", given: "give", took: "take", taken: "take", brought: "bring", sold: "sell", taught: "teach", held: "hold", made: "make", kept: "keep", left: "leave", did: "do", done: "do", ran: "run", followed: "follow", led: "lead", shod: "shoe", worn: "wear", found: "find", got: "get", swept: "sweep", fed: "feed", grown: "grow", drew: "draw", drawn: "draw", wrote: "write", written: "write", drove: "drive", driven: "drive", flew: "fly", flown: "fly", mown: "mow", sewn: "sew", sown: "sow", shown: "show", bought: "buy", caught: "catch", laid: "lay", met: "meet", lent: "lend", spent: "spend", told: "tell", sang: "sing", sung: "sing", bound: "bind", ground: "grind", dug: "dig", hung: "hang", chose: "choose", chosen: "choose", began: "begin", begun: "begin", came: "come", went: "go" };
/** The forms a past or present verb could come from. */
export function baseForms(word: string): string[] {
  const w = word.toLowerCase();
  if (IRREGULAR[w]) return [IRREGULAR[w]];
  const out = [w];
  if (w.endsWith("ied")) out.push(`${w.slice(0, -3)}y`);
  if (w.endsWith("ed")) out.push(w.slice(0, -2), w.slice(0, -1), ...(/([b-df-hj-np-tv-z])\1ed$/.test(w) ? [w.slice(0, -3)] : []));
  if (w.endsWith("ies")) out.push(`${w.slice(0, -3)}y`);
  if (w.endsWith("es")) out.push(w.slice(0, -2));
  if (w.endsWith("s")) out.push(w.slice(0, -1));
  return out;
}

const NOT_A_VERB = new Set(["need", "needed", "seed", "shed", "bed", "red", "speed", "deed", "proceed", "exceed", "indeed", "hundred", "agreed", "dated", "named", "called", "related", "based", "required", "expected", "limited", "united", "said", "stated", "attached", "enclosed", "promised"]);
const DETERMINER = /^(?:a|an|the|its|their|his|her|our|each|every|any|no)$/i;
const CLAIM_PREFIX = /^.*?\b(?:says?|said|states?|stated|claims?|claimed|alleges?|alleged|maintains?|insists?|contends?|disputes?|confirms?|confirmed)\b(?:\s+that)?\s+/i;
export const CLAIM = /\b(?:says?|states?|claims?|alleges?|according to|maintains?|disputes?|insists?|contends?)\b/i;
/** How something stands: "was on time", "remains unpaid". */
const STATE = /\b(?:was|were|is|are|remains?|stays?|has been|have been)\s+(?:(?:still|all|both|also|not|fully|now)\s+)*(?:late|early|short|on time|in time|in full|unpaid|outstanding|overdue|undelivered|incomplete|unfinished|in arrears|behind|complete)\b|\bremains? outstanding\b/i;
const BEEN = "(?:was|were|is|are|got|being|remains?|stays?|(?:has|have|had)(?:\\s+(?:not|never|yet|still|all|both|also|now))*\\s+been)";
const PASSIVE = new RegExp(`\\b${BEEN}\\s+(?:(?:\\w+ly|not|never|all|both|also|only|then|duly)\\s+){0,3}(\\w+ed|paid|repaid|sent|made|built|done|given|taken|brought|met|held|swept|shown|mown|laid|bought|drawn|written|put|shod|sewn|sown|flown|driven|fed|hung|dug|caught|cut)\\b`, "i");
const NEGATED_BASE = /\b(?:did not|didn't|has not|hasn't|have not|haven't|never|failed to|refused to|yet to|could not|couldn't|would not|wouldn't)\s+(?:(?:\w+ly|yet|been)\s+)?([a-z]{2,})/i;

interface VerbAt { verb: string; index: number; end: number; passive: boolean; state: boolean }

/** The main verb of one action, or null when it is only named ("Payment: 9 May"). */
export function mainVerb(text: string, duties: Set<string> = new Set()): VerbAt | null {
  const passive = PASSIVE.exec(text);
  if (passive && !NOT_A_VERB.has(passive[1].toLowerCase())) return { verb: passive[1].toLowerCase(), index: passive.index, end: passive.index + passive[0].length, passive: true, state: false };
  const state = STATE.exec(text);
  if (state) return { verb: "", index: state.index, end: state.index + state[0].length, passive: true, state: true };
  const negated = NEGATED_BASE.exec(text);
  if (negated && !/^(?:been|be|the|a|an|any|one)$/i.test(negated[1])) return { verb: negated[1].toLowerCase(), index: negated.index, end: negated.index + negated[0].length, passive: false, state: false };
  const words = [...text.matchAll(/[A-Za-z][A-Za-z'-]*/g)];
  for (let i = 0; i < words.length; i++) {
    const w = words[i][0].toLowerCase();
    const before = i ? words[i - 1][0] : "";
    if (NOT_A_VERB.has(w) || (DETERMINER.test(before) && !IRREGULAR[w])) continue;
    const past = IRREGULAR[w] !== undefined || (w.length > 3 && w.endsWith("ed"));
    // A present form counts only for a verb some duty uses, and only with a subject in front: "Delivery ..." is a noun.
    const present = i > 0 && !DETERMINER.test(before) && /s$/.test(w) && !nounFamily(w) && baseForms(w).some((b) => duties.has(b));
    if (past || present) return { verb: w, index: words[i].index, end: words[i].index + w.length, passive: false, state: false };
  }
  return null;
}

export interface Act {
  /** The words of this action alone. */
  text: string;
  sentence: string;
  /** Forms the verb could be, empty when the action is only named. */
  bases: string[];
  families: string[];
  /** Which party did it (or, for "received", took it); -1 for someone who is no party; null when not said. */
  actor: number | null;
  receives: boolean;
  /** Roots of the words naming what was acted on. */
  object: Set<string>;
  /** The noun that names the action or the thing, when there is one. */
  head: string | null;
  amounts: number[];
  /** When it was done. */
  on: string | null;
  /** Set when two different dates stand in one action. */
  twoDates: boolean;
  /** Dates that say which document or delivery is meant: "the 2 November invoice". */
  about: { noun: string; iso: string }[];
  claim: boolean;
}

const LIGHT = /^(?:run|make|do|carry|perform|receive|arrive|take|happen|come|follow|give|hold|complete|finish|effect|reach|go|land|get|have|clear|record)$/;
const INTRANSITIVE = /^(?:arrive|come|follow|happen|land|go|start|begin|finish|end)$/;
const ACTION_NOUN = new RegExp(`\\b(?:${Object.keys(NOUN_FAMILY).map((n) => (n.endsWith("y") ? `${n.slice(0, -1)}(?:y|ies)` : `${n}(?:e?s)?`)).join("|")})\\b`, "i");
const ABOUT = new RegExp(`\\b(invoice|bill|order|report|notice|delivery|instalment|visit|statement)s?\\b(?:\\s+(?:no\\.?\\s*)?#?[\\w-]*\\d[\\w-]*,?)?\\s+(?:of|dated|from)\\s+(${DATE})|\\b(${DATE})\\s+(invoice|bill|order|report|delivery|instalment|visit|statement)\\b`, "gi");
/** Nouns that name the doing and not a thing: they say nothing about which thing it was done to. */
const ACTION_ONLY = /^(?:payment|delivery|shipment|consignment|load|invoice|inspection|service|servicing|cleaning|maintenance|backup|mowing|repair|installation|completion|painting|collection|training|refund|repayment|work|job)$/;
/** Beside a payment, "the delivery on 3 May" says which delivery, not when it was paid. */
const ABOUT_WHEN_PAYING = new RegExp(`\\b(?:for|of|against)\\s+(?:the\\s+)?(?:[\\w-]+\\s+){0,3}?(invoice|bill|delivery|visit|order|report)\\b\\s+on\\s+(${DATE})`, "gi");

export const money = (text: string): number[] =>
  findMoney(text).map((m) => Number(m.replace(/[^\d.]/g, "")) * (/million/i.test(m) ? 1_000_000 : /billion/i.test(m) ? 1e9 : /thousand|\dk\b/i.test(m) ? 1000 : 1));

/** Each party's words that no other party shares, to tell who a sentence is about. */
export function partyWords(parties: string[]): string[][] {
  const all = parties.map((p) => [...new Set((p.toLowerCase().match(/\p{L}{2,}/gu) ?? []).filter((w) => !/^(?:the|and|of|ltd|pty|co|inc|llc|plc|limited|company|mr|mrs|ms|dr)$/.test(w)))]);
  return all.map((words, i) => words.filter((w) => !all.some((o, j) => j !== i && o.includes(w))));
}
/** "Muddy Paws Grooming" is not named by "the grooming" when grooming is a duty. */
const withoutDoings = (parties: string[][], verbs: Set<string>) => parties.map((words) => words.filter((w) => !verbsBehind(w).some((v) => verbs.has(v))));
const namedIn = (text: string, parties: string[][]) => {
  const found = parties.map((words, i) => ({ i, hit: words.some((w) => new RegExp(`\\b${w}(?:'s)?\\b`, "i").test(text)) })).filter((x) => x.hit);
  return found.length === 1 ? found[0].i : null;
};

/** Whether a subject or a "by ..." is the party itself: any other word in it means someone else. */
function only(text: string, words: string[]): boolean {
  const left = (text.toLowerCase().replace(/'s\b/g, " ").match(/\p{L}{2,}/gu) ?? []).filter((w) => !words.includes(w) && !/^(?:the|and|of|ltd|pty|co|inc|llc|plc|limited|company|mr|mrs|ms|dr|both|itself|himself|herself|themselves|already|finally|so|but|which|who|that)$|ly$/.test(w));
  return left.length === 0;
}
/** Words that say when, not who: "six days later the studio", "as of 20 April the firm". */
const WHEN = new RegExp(`\\b(?:(?:as of|as at|by|on|since)\\s+)?${DATE}|\\b(?:\\d+|a|one)\\s+(?:days?|weeks?|months?)\\s+(?:later|after(?:wards)?)\\b|\\b(?:the (?:next|following) day|that day|the same day|today|to date|so far)\\b|\\b(?:each|every|on)\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month|day)\\b`, "gi");
const doer = (said: string, parties: string[][], names: string[][]) => {
  const text = said.replace(WHEN, " ");
  const i = namedIn(text, parties);
  return i === null ? null : only(text, names[i]) ? i : -1;
};

const hasAction = (text: string, duties: Set<string>) => mainVerb(text, duties) !== null || (ACTION_NOUN.test(text) && (new RegExp(DATE, "i").test(text) || findMoney(text).length > 0));
const BOUNDARY = /\s*;\s*|,?\s+(?:but|whereas|while|although|then|and then|and)\s+|,\s+(?=[A-Za-z])|\s+(?=(?:after|before|once|when|which)\s)/gi;

/** A sentence cut into actions: only where both sides hold one. */
export function cut(sentence: string, duties: Set<string>): string[] {
  const out: string[] = [];
  let from = 0;
  const marks = [...sentence.matchAll(BOUNDARY)];
  for (let i = 0; i < marks.length; i++) {
    const at = marks[i].index;
    const after = at + marks[i][0].length;
    const left = sentence.slice(from, at);
    const right = sentence.slice(after, marks[i + 1]?.index ?? sentence.length);
    // "... on 1 May and GBP 190 on 9 May": the second part leaves its verb out.
    const elided = findMoney(right)[0] !== undefined && right.trim().startsWith(findMoney(right)[0]) && new RegExp(DATE, "i").test(right);
    if (hasAction(left, duties) && (hasAction(right, duties) || elided)) {
      out.push(left);
      from = after;
    }
  }
  out.push(sentence.slice(from));
  return out.map((s) => s.replace(/^\s*(?:after|before|once|when|which|and|but|then)\s+/i, (m) => (/which/i.test(m) ? "which " : "")).trim()).filter(Boolean);
}

export interface Told {
  parties: string[][];
  /** Base verbs that the contract's duties use. */
  verbs: Set<string>;
  year: number;
}

/** Every action of the record, in order. */
export function actions(record: string[], given: Told): Act[] {
  const told = { ...given, parties: withoutDoings(given.parties, given.verbs) };
  const out: Act[] = [];
  let lastThing = "";
  let lastOn: string | null = null;
  for (const raw of record) {
    let sentence = plain(raw)
      // "Neither the X nor the Y has been done" is two reports.
      .replace(/\b(has|have|had)\s+neither\s+([^.;]+?)\s+nor\s+/i, "$1 not $2 and $1 not ")
      .replace(/^\W*neither\s+(.+?)\s+nor\s+(.+?)\s+(have|has|was|were)\s+([^.;]+)/i, "$1 $3 not $4 and $2 $3 not $4")
      .replace(/^\W*(?:[\w ]{0,28}(?:record|history|notes?|log|report|facts|status|update|to date|so far|happened|diary))(?:\s+of\s+[\w ]{1,20})?\s*[:—–]\s*/i, "")
      .replace(/^\W*[A-Za-z][A-Za-z ]{0,30}:\s+/, "")
      .replace(new RegExp(`\\b(?:as of|as at|today is|dated)\\s+${DATE}\\s*,?\\s*`, "gi"), "");
    // A date that opens the sentence speaks for every action in it that has none of its own.
    const opening = new RegExp(`^\\W*(?:(?:on|by)\\s+)?(?:(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday),?\\s+)?(${DATE})\\s*(?:[,:—–-]\\s*|\\s+(?=(?:[Tt]he\\s|[A-Z])))`, "i").exec(sentence);
    const leading = opening ? isoDate(opening[1], told.year) : null;
    if (opening) sentence = sentence.slice(opening[0].length);
    let actor: number | null = null;
    let verbBefore: VerbAt | null = null;
    for (const piece of cut(sentence, told.verbs)) {
      const claim = CLAIM.test(piece) || CLAIM.test(raw);
      const text = piece.replace(CLAIM_PREFIX, "").replace(/^which\s+/i, "");
      let verb = mainVerb(text, told.verbs);
      const elided = !verb && findMoney(text)[0] !== undefined && text.startsWith(findMoney(text)[0]) && verbBefore !== null;
      if (elided) verb = { ...verbBefore!, index: 0, end: 0 };
      verbBefore = verb ?? verbBefore;
      const subject = (verb ? text.slice(0, verb.index) : text)
        .replace(/^(?:(?:in|on|after|before|following|during|at|upon|by)\b[^,]*,\s*)/i, "")
        .replace(/\b(?:has|have|had|did|also|then|still|later|eventually|duly|already|only|never|not)\b/gi, " ")
        .trim();
      let rest = verb ? text.slice(verb.end) : "";
      const particle = /^\s+(over|in|up|out|off|back)\b/i.exec(rest)?.[1] ?? "";
      if (verb && particle) rest = rest.replace(/^\s+\w+/, "");
      const bases = verb && !verb.state ? baseForms(verb.verb) : [];
      const phrase = verb?.verb ? `${verb.verb}${particle ? ` ${particle.toLowerCase()}` : ""}` : "";
      const direct = rest.split(/\b(?:on|by|in|at|to|from|within|after|before|upon|until|since|late|early|and)\b|[;:]|[.,](?!\d)/i)[0].replace(ANY_DATE, "").trim();
      const byWhom = /\bby\s+(?!\d)([^.,;]+?)(?=\s+(?:on|in|at|before|after)\b|[.,;]|$)/i.exec(rest)?.[1] ?? "";

      let thing: string;
      let who: number | null;
      const named = doer(subject, told.parties, given.parties);
      const receives = bases.some((b) => b === "receive" || b === "get") || /\breceived?\b/i.test(phrase);
      const thingSubject = named === null && (ACTION_NOUN.test(subject) || findMoney(subject).length > 0 || (bases.some((b) => INTRANSITIVE.test(b) || b === "reach" || b === "arrive")));
      if (!verb) {
        thing = text;
        who = namedIn(text, told.parties);
      } else if (verb.passive || thingSubject || (named === null && subject && !direct && !/^(?:he|she|they|it|we|i|and|then)$/i.test(subject) && /(?:ed|wn|en|shod|paid|sent|made|built)$/.test(verb.verb))) {
        thing = subject;
        who = byWhom ? (doer(byWhom, told.parties, given.parties) ?? -1) : null;
        // "The payment reached Quillon": the one named after the verb takes it, and did not do it.
        if (bases.includes("reach")) who = null;
      } else {
        thing = direct;
        const bare = subject.replace(WHEN, " ").trim();
        who = !bare ? actor : /^(?:he|she|they|it|we|i|both|all|nobody|no one|nothing|none)$/i.test(bare) ? null : named ?? (/^(?:and|then)?$/i.test(bare) ? actor : -1);
      }
      if (verb && !verb.passive && !thingSubject && who !== null) actor = who;
      // "it", "them", "this" and "which" stand for what was spoken of just before.
      if (/^(?:it|them|this|these|those|that|the same)?$/i.test(thing.trim()) && lastThing && (verb?.passive || thing.trim())) thing = lastThing;
      else if (thing.trim()) lastThing = thing.trim();

      // "The walks took place", "no backup ran": the noun names the duty's own verb.
      const nominal: string[] = [];
      const soft = !phrase || bases.some((b) => LIGHT.test(b));
      const handsOver = bases.some((b) => /^(?:deliver|submit|send|provide|hand)$/.test(b));
      if (soft || handsOver) {
        for (const w of thing.toLowerCase().match(/\p{L}{3,}/gu) ?? []) {
          const verbs = verbsBehind(w).filter((v) => told.verbs.has(v));
          // Handing over "the paint" is not painting; handing over "the design" or "the translation" is the work itself.
          if (!verbs.length || (!soft && !/^(?:design|survey|audit|repair)s?$|(?:ation|ment)s?$/.test(w))) continue;
          nominal.push(w);
          bases.push(...verbs);
        }
      } else {
        // "The rewiring was completed": what was completed is the duty's verb, not a thing.
        for (const w of thing.toLowerCase().match(/\p{L}{3,}ing\b/gu) ?? []) {
          const verbs = verbsBehind(w).filter((v) => told.verbs.has(v));
          if (!verbs.length || !bases.some((b) => /^(?:complete|finish|start|begin)$/.test(b))) continue;
          nominal.push(w);
          bases.push(...verbs);
        }
      }
      const headWord = ACTION_NOUN.exec(thing)?.[0] ?? null;
      const head = headWord ? singular(headWord) : null;
      const verbFamilies = phrase ? familiesOfVerb(phrase) : [];
      const named_ = head ? NOUN_FAMILY[head] : undefined;
      const sum = money(text);
      const families =
        head === "invoice" && !verbFamilies.includes("pay") ? ["invoice"]
        : named_ === "pay" && !verbFamilies.includes("collect") ? ["pay"]
        // "No refund had been issued": the noun says what was not done.
        : named_ && head && ACTION_ONLY.test(head) && bases.some((b) => /^(?:issue|send|make|provide|give)$/.test(b)) ? [named_]
        : sum.length && (verbFamilies.includes("submit") || receives) && /^\s*(?:[A-Z]{3}\s?\d|[$€£₦]|\d[\d,.]*\s?(?:pounds|euros|dollars|naira))/.test(thing) ? ["pay"]
        : !verb || verb.state || !verbFamilies.length || bases.some((b) => LIGHT.test(b)) ? (named_ ? [named_] : receives && thing ? ["deliver"] : [...verbFamilies, ...nominal.flatMap((w) => verbsBehind(w).filter((v) => told.verbs.has(v)).flatMap(familiesOfVerb))])
        : verbFamilies;

      const about: Act["about"] = [];
      let dated = text;
      for (const m of dated.matchAll(ABOUT)) {
        const iso = isoDate(m[2] ?? m[3], told.year);
        if (iso) about.push({ noun: singular(m[1] ?? m[4]), iso });
      }
      dated = dated.replace(ABOUT, " ");
      if (families.includes("pay")) {
        for (const m of dated.matchAll(ABOUT_WHEN_PAYING)) {
          const iso = isoDate(m[2], told.year);
          if (iso) about.push({ noun: singular(m[1]), iso });
        }
        dated = dated.replace(ABOUT_WHEN_PAYING, " ");
      }
      // A date a thing was due by is not the day it was done.
      dated = dated.replace(new RegExp(`\\b(?:due|owed|expected)\\s+(?:(?:on|by)\\s+)?${DATE}`, "gi"), " ");
      const dates = [...new Set([...dated.matchAll(ANY_DATE)].map((m) => isoDate(m[0], told.year)).filter((d): d is string => Boolean(d)))];
      let on: string | null = dates[0] ?? null;
      if (!on) {
        const later = /\b(\d{1,3}|a|one)\s+days?\s+(?:later|afterwards)\b/i.exec(text);
        if (lastOn && /\b(?:(?:the )?same|that) day\b/i.test(text)) on = lastOn;
        else if (lastOn && /\bthe (?:next|following) day\b/i.test(text)) on = addDays(lastOn, 1);
        else if (lastOn && later) on = addDays(lastOn, Number(later[1]) || 1);
        else if (!/\b(?:later|afterwards|the day after|the week after)\b/i.test(text)) on = leading;
      }
      if (on) lastOn = on;
      // The word that names the action says nothing about which thing: "the delivery", "payment".
      const generic = new Set([...(head && ACTION_ONLY.test(head) ? [head, `${head}s`, `${head}es`, head.replace(/y$/, "ies")] : []), ...nominal, ...told.parties.flat()]);
      out.push({ text: piece, sentence: raw, bases, families, actor: who, receives, object: roots(thing.replace(ANY_DATE, " "), generic), head, amounts: sum, on, twoDates: dates.length > 1, about, claim });
    }
  }
  return out;
}
