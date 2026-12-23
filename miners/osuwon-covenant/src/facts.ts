/**
 * What happened, kept apart from what is owed. A contract text often carries both: the terms ("shall pay within 14 days of each
 * invoice") and a record ("paid the 2 November invoice on 25 November"). The record is never a duty. Here each sentence of it is
 * matched to the duty it reports on, deadlines that count from an event are worked out, and the duty's status follows from both.
 */
import { findDates, findMoney } from "../../../packages/core/src/text.ts";

export interface Sentence {
  start: number;
  end: number;
  text: string;
}

/** Sentences with their positions. A clause number, "No." or "Ltd." does not end one. */
export function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let at = 0;
  const cuts = [...text.matchAll(/(?<=[.!?;]["'”’)]?)(?<!(?:^|\s)\d{1,2}\.)(?<!\b(?:No|Ltd|Pty|Co|Inc|Mr|Ms|Mrs|Dr|St|approx|e\.g|i\.e)\.)\s+|\n+/g), null];
  for (const cut of cuts) {
    const end = cut ? cut.index : text.length;
    if (text.slice(at, end).trim()) out.push({ start: at, end, text: text.slice(at, end) });
    at = cut ? cut.index + cut[0].length : end;
  }
  return out;
}

const HEADING = /^\W*(?:performance(?:\s+(?:record|history|notes?|log|report|to date))?|records?|facts?|status(?:\s+(?:update|report))?|delivery\s+(?:log|record|history)|payment\s+(?:history|record|log)|history|log|update|to date|so far|what happened|site\s+(?:diary|log))\s*[:—–]/i;
/** "May 2026" and "2 May" are dates, not the word "may". */
const MONTH_MAY = /\b\d{1,2}(?:st|nd|rd|th)?\s+May\b|\bMay,?\s+\d{1,4}\b|\b(?:in|of|by|until|during|since)\s+May\b/g;
const DUTY_MODAL = /\b(?:shall|must|will|should|may|might|can(?:not)?|agrees? to|undertakes? to|is to|are to|(?:is|are) (?:required|obliged) to)\b/i;
const CONDITIONAL = /^\W*(?:\d{1,2}[.)]\s*)?(?:if|where|unless|once|when|whenever|in the event|provided that)\b/i;
/** Words that state how things stand under the deal: "is payable", "are non-refundable". */
const TERM_PRESENT = /\b(?:is|are)\s+(?:not\s+|only\s+)?(?:non-?refundable|refundable|due (?:on|within|at|by|in)|payable|required|deemed|entitled|liable|responsible|subject to|included|excluded|governed|limited|capped|binding|licensed|owned)\b/i;
const PASSIVE = /\b(?:was|were|has been|have been|had been|has not been|have not been|had not been|has never been|have never been|is yet to be|are yet to be|wasn't|weren't|hasn't been|haven't been)\s+(?:\w+ly\s+|not\s+|never\s+|only\s+|all\s+|also\s+|both\s+)?(?:\w{2,}ed|paid|made|sent|built|done|given|held|met|shown|taken|begun|found|late|early|short|on time|in full)\b/i;
const STATE = /\b(?:is|are|remains?|still)\s+(?:\w+\s+){0,3}?(?:behind|in arrears|outstanding|unpaid|overdue|incomplete|undelivered|unfinished)\b/i;
const GENERAL_STATE = /\b(?:any|sums?|amounts?|balances?)\b[^.]{0,30}\b(?:that|which)?\s*(?:is|are|remains?)\s+(?:outstanding|unpaid|overdue)/i;
const NEGATIVE_PAST = /\b(?:did not|didn't|has not|have not|hasn't|haven't|never|failed to|has failed|refused to)\b/i;
const PAST_VERB = /\b(?:paid|delivered|arrived|completed|submitted|sent|filed|lodged|received|installed|repaired|fixed|missed|failed|refused|stopped|signed|issued|raised|handed|shipped|supplied|provided|cleaned|inspected|serviced|notified|replied|responded|finished|returned|refunded|collected|attended|reported|invoiced|dispatched|settled|remitted|built|made|did|came|left|started|began|brought|took|gave|ran|held|met|answered|tested|trained|taught|mowed|painted|published|transferred|reached|put|settled|locked|handed|shipped)\b/i;
const WHEN_OR_HOW = /\b(?:january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d|\b(?:on time|late|early|in full|only|nothing|all|every|already|yesterday|last (?:week|month|year)|so far|to date|twice|once|never)\b/i;
const PRESENT_VERB = /\b(?:passes|applies|bears|accrues|belongs|expires|ends|starts|renews|continues|includes|covers|costs|means|pays|delivers|provides|supplies|owes|grants|keeps|charges)\b/i;

function reportsWhatHappened(sentence: string): boolean {
  const s = sentence.replace(MONTH_MAY, " ");
  if (DUTY_MODAL.test(s) || CONDITIONAL.test(s) || TERM_PRESENT.test(s)) return false;
  if (PASSIVE.test(s)) return true;
  if (STATE.test(s) && !GENERAL_STATE.test(s)) return true;
  if (NEGATIVE_PAST.test(s) && PAST_VERB.test(s)) return true;
  // "A fixed term" and "the agreed fee" describe a thing; "is" and "has no" state how matters stand.
  const acted = s.replace(/\b(?:a|an|the|its|their|each|any|this|that|such)\s+\w+ed\b/gi, " ");
  if (/\b(?:is|are|has no|have no)\b/i.test(s)) return false;
  if (PAST_VERB.test(acted) && WHEN_OR_HOW.test(sentence) && !PRESENT_VERB.test(s)) return true;
  // Any other past verb beside a date, in a sentence that states nothing in the present.
  return /\b\w{3,}ed\b/i.test(acted) && findDates(sentence).length > 0 && !PRESENT_VERB.test(s);
}

/** The sentences that are a record of what happened, not terms. */
export function factSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let underHeading = false;
  for (const s of splitSentences(text)) {
    const body = s.text.replace(MONTH_MAY, " ");
    if (HEADING.test(s.text)) underHeading = true;
    else if (underHeading && DUTY_MODAL.test(body)) underHeading = false;
    if ((underHeading && !DUTY_MODAL.test(body)) || reportsWhatHappened(s.text)) out.push(s);
  }
  return out;
}

export interface Duty {
  party: string | null;
  action: string;
  /** The words of the clause part that sets this duty. */
  wording: string;
  deadline: string | null;
  relative: string | null;
  payment: string | null;
}

export type Outcome = "met" | "late" | "missed" | "short" | "timing";

export interface Finding {
  outcomes: { outcome: Outcome; on: string | null; key: string; claim: boolean }[];
  /** A deadline worked out from an event the record dates. */
  deadline: string | null;
  doneOn: string | null;
  /** The event whose date would be needed to say whether it was on time. */
  needs: string | null;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(January|February|March|April|May|June|July|August|September|October|November|December)";
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:,?\\s+\\d{4})?|${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?(?!\\d)|\\d{4}-\\d{2}-\\d{2})`;
const ANY_DATE = new RegExp(`\\b${DATE}`, "gi");
const KEY = new RegExp(`${DATE}|\\b(?:january|february|march|april|june|july|august|september|october|november|december|first|second|third|fourth)\\b|\\b\\d+\\b`, "gi");
const isoOf = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : null;
};

/** Dates in a sentence of the record. "2 November" takes the year the text uses elsewhere. */
export function datesIn(text: string, year: number): { iso: string; index: number; end: number }[] {
  const out: { iso: string; index: number; end: number }[] = [];
  for (const m of text.matchAll(ANY_DATE)) {
    const full = findDates(m[0])[0]?.iso;
    const name = /[a-z]{3,}/i.exec(m[0].replace(/\d(?:st|nd|rd|th)/gi, "0"))?.[0].toLowerCase();
    const day = /\d{1,2}/.exec(m[0])?.[0];
    const iso = full ?? (name && day ? isoOf(year, MONTHS.indexOf(name) + 1, Number(day)) : null);
    if (iso) out.push({ iso, index: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** Which kind of doing a sentence or a duty is about. */
const FAMILIES: [string, RegExp][] = [
  ["pay", /\b(?:pay|pays|paid|paying|payments?|settle[sd]?|remit\w*|transferr?(?:ed|s)?|unpaid|arrears|rent|fees?|salary|wages?)\b/i],
  ["deliver", /\b(?:deliver\w*|arriv\w+|reach(?:es|ed)|ship(?:s|ped|ping|ment)?|dispatch\w*|suppl(?:y|ies|ied)|dropped off|brought)\b/i],
  ["submit", /\b(?:submi\w+|send|sends|sent|files?|filed|lodg\w+|provid\w+|issu(?:e|es|ed)\b|hand(?:s|ed)? (?:over|in)|publish\w*)\b/i],
  ["complete", /\b(?:complet\w+|finish\w*|build\w*|built|install\w*|paint\w*|fit(?:s|ted)?|put (?:\w+ ){0,3}up)\b/i],
  ["repair", /\b(?:repair\w*|fix(?:es|ed)?|mend\w*)\b/i],
  ["upkeep", /\b(?:clean\w*|inspect\w*|servic(?:es|ed|ing)|service the|maintain\w*|maintenance|tests?|tested|mow\w*|back(?:s|ed)? up)\b/i],
  ["tell", /\b(?:notif\w+|told|tell\w*|inform\w*|respond\w*|repl(?:y|ies|ied)|answer\w*)\b/i],
  ["return", /\b(?:return\w*|refund\w*|repay\w*|hand(?:s|ed)? back)\b/i],
  ["collect", /\b(?:collect\w*|pick(?:s|ed)? up)\b/i],
  ["train", /\b(?:train\w*|attend\w*|teach\w*|taught)\b/i],
];
const familiesOf = (text: string) => FAMILIES.filter(([, re]) => re.test(text)).map(([name]) => name);
const GENERIC = new Set("shall must will days weeks months each every within after before from following later than that this with their them they have been were into under over time date same agreement contract monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december".split(" ").map((w) => w.slice(0, 5)));
const stems = (text: string) => new Set((text.toLowerCase().match(/\p{L}{4,}/gu) ?? []).map((w) => w.slice(0, 5)).filter((w) => !GENERIC.has(w)));
const PART_NAMES = /\b(?:deposit|holding|balance|remain\w*|advance|retainer|first|second|third|final)\b/g;
const partsNamed = (s: string) => (s.toLowerCase().match(PART_NAMES) ?? []).map((w) => w.slice(0, 5));
/** "invoice 318", "report no. 7": the number says which one. */
const numbered = (s: string) => new Map([...s.matchAll(/\b([a-z]{3,})\s+(?:no\.?\s*|#)?(\d{1,6})\b(?!\s*(?:days?|weeks?|months?|%|january|february|march|april|may|june|july|august|september|october|november|december))/gi)].filter((m) => !/^(?:january|february|march|april|june|july|august|september|october|november|december|within|than|the|and|for|usd|eur|gbp|aud|ngn|cad|sgd|kes|zar)$/i.test(m[1])).map((m) => [m[1].toLowerCase().slice(0, 5), m[2]]));
const partyWord = (party: string | null) => party?.replace(/^(?:the|a|an)\s+/i, "").split(/\s+/)[0]?.toLowerCase() ?? null;

/** What matching needs from a duty and from a sentence of the record, worked out once for each. */
function ofDuty(duty: Duty) {
  const head = duty.action.replace(/^(?:\w+ly\s+)?/i, "").split(/\s+/).slice(0, 4).join(" ");
  const families = familiesOf(head);
  if (duty.payment && /\bpay/i.test(duty.wording)) families.push("pay");
  const verb = head.split(/\s+/)[0].toLowerCase().replace(/(?:es|s)$/, "").replace(/[^a-z]/g, "");
  const skip = stems(duty.party ?? "");
  return {
    families,
    verb: verb.length >= 4 ? new RegExp(`\\b${verb}`, "i") : null,
    // What the duty is about: its words without the party and without the verb itself.
    want: [...stems(duty.action.replace(/^(?:\w+ly\s+)?\S+\s*/i, ""))].filter((w) => !skip.has(w)),
    parts: partsNamed(duty.wording),
    numbers: numbered(duty.action),
    money: duty.payment?.replace(/[\s,]/g, "") ?? null,
    me: partyWord(duty.party),
  };
}
const ofFact = (fact: string) => ({
  families: familiesOf(fact),
  stems: stems(fact),
  parts: partsNamed(fact),
  numbers: numbered(fact),
  money: findMoney(fact).map((m) => m.replace(/[\s,]/g, "")),
  subject: fact.slice(0, PAST_VERB.exec(fact)?.index ?? 0).toLowerCase(),
});

/** How well a sentence of the record fits a duty; 0 when it does not. */
function fit(fact: string, told: ReturnType<typeof ofFact>, duty: ReturnType<typeof ofDuty>, others: string[]): number {
  const sameKind = duty.families.some((f) => told.families.includes(f)) || Boolean(duty.verb?.test(fact));
  const shared = duty.want.length ? duty.want.filter((w) => told.stems.has(w)).length / duty.want.length : 0;
  if (!sameKind && shared < 0.5) return 0;
  // A holding fee is not the balance, and the second instalment is not the first.
  if (told.parts.length && duty.parts.length && !told.parts.some((w) => duty.parts.includes(w))) return 0;
  let score = (sameKind ? 2 : 0) + shared;
  for (const [noun, n] of told.numbers) {
    const mine = duty.numbers.get(noun);
    if (mine !== undefined) {
      if (mine !== n) return 0;
      score += 1;
    }
  }
  if (duty.money && told.money.includes(duty.money)) score += 1;
  if (duty.me && told.subject.includes(duty.me)) score += 0.5;
  else if (sameKind && others.some((o) => o !== duty.me && told.subject.includes(o))) score -= 2.5;
  return score;
}

const NEVER_BAD = /\b(?:no|none|never|not once|without|nothing)\b[^.]{0,40}?\b(?:late|missed|delay(?:s|ed)?|short|overdue)\b/i;
const NOT_DONE = /\b(?:not|never|neither|nor|nothing|failed|failure|missed|refused|unpaid|outstanding|undelivered|incomplete|unfinished|in arrears|behind|yet to be)\b|n't\b|\bno (?:payment|deliver|report|work|notice|invoice|inspection|training|refund|backup)|\bno\s+\w+(?:\s+\w+)?\s+(?:has|have|was|were)\b/i;
const NUMBER = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const value = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBER.indexOf(w.toLowerCase()));

/** "only 150 of the 200", "two of the five were late", "part of the order". */
function onlyPart(fact: string): boolean {
  if (/\b(?:partly|partially|in part|half of|some of|all but|except|short(?:fall)? (?:of|by))\b/i.test(fact)) return true;
  if (/\bonly (?!on\b|after\b|in (?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/i.test(fact)) return true;
  const of = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:out )?of\s+(?:the |its |these |those )?(\d+|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/i.exec(fact);
  return Boolean(of && value(of[1]) < value(of[2]));
}

function saidOutcome(fact: string, duty: Duty): "onTime" | "done" | "late" | "notDone" | "short" {
  if (NEVER_BAD.test(fact)) return "onTime";
  if (/\bnot\b[^.]{0,30}?\b(?:on time|in time|by the (?:deadline|due date))\b/i.test(fact)) return "late";
  if (/\b(?:not|never)\b[^.]{0,40}?\buntil\b/i.test(fact)) return "done";
  if (onlyPart(fact)) return "short";
  // Fewer units or less money than the duty asks.
  const noDates = (t: string) => t.replace(ANY_DATE, " ");
  for (const [, n, unit] of noDates(duty.action).matchAll(/\b(\d[\d,]{0,8})\s+([a-z]{3,})/gi)) {
    if (/^(?:day|week|month|year|hour)/i.test(unit)) continue;
    const got = new RegExp(`\\b(\\d[\\d,]{0,8})\\s+${unit}`, "i").exec(noDates(fact));
    if (got && Number(got[1].replace(/,/g, "")) < Number(n.replace(/,/g, ""))) return "short";
  }
  if (duty.payment) {
    const money = (s: string) => Number(s.replace(/[^\d.]/g, ""));
    const paid = findMoney(fact)[0];
    if (paid && money(paid) < money(duty.payment) && !NOT_DONE.test(fact)) return "short";
  }
  if (/\b(?:late|delayed|behind schedule|after (?:the )?(?:deadline|due date))\b/i.test(fact)) return "late";
  if (NOT_DONE.test(fact)) return "notDone";
  if (/\b(?:on time|in time|on schedule|punctually|by the (?:deadline|due date))\b/i.test(fact)) return "onTime";
  return "done";
}

const EVENT = /(?:\b(?:of|after|from|following)\s+)(?:(?:each|every|the|an?|its|such|that)\s+)?(?:date of (?:the |each )?|receipt of (?:the |an |a |each )?)?([a-z]+(?:\s+[a-z]+){0,2})/i;
/** "a written report", "each monthly statement": the event is the noun at the end. */
const eventWord = (phrase: string | undefined) => phrase?.replace(/\s+(?:of|to|and|the|a|an|in|on|by|for|is|are|shall|will|must|being)\b.*$/i, "").trim().split(/\s+/).at(-1);
const PERIOD = /\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*(?:\(\d+\)\s*)?(business |working |calendar )?(day|week|month)s?\b/i;

function addPeriod(iso: string, n: number, unit: string, working: boolean): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (unit === "month") d.setUTCMonth(d.getUTCMonth() + n);
  else if (working && unit === "day") for (let left = n; left > 0; ) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6) left--; }
  else d.setUTCDate(d.getUTCDate() + n * (unit === "week" ? 7 : 1));
  return d.toISOString().slice(0, 10);
}

/** The date of the event a period counts from: beside the event word in this sentence, or in another sentence about it. */
function eventDate(word: string, fact: string, record: string[], year: number): { iso: string; index: number } | null {
  // The event can be told in other words: goods that "arrived" were delivered.
  const key = word.slice(0, 4).toLowerCase();
  const stem = key === "deli" ? "(?:deliver|arriv)" : key === "sign" ? "sign" : key === "comp" ? "(?:complet|finish)" : key === "invo" ? "invoic" : key;
  for (const s of [fact, ...record.filter((r) => r !== fact)]) {
    // "the 2 November invoice": a date standing right before the word is the event's own.
    const before = new RegExp(`\\b(${DATE})\\s+(?:(?!(?:for|of|on|after|before|from|and|the|with|per|in)\\b)\\w+\\s+)?${stem}\\w*`, "i").exec(s);
    let after = new RegExp(`\\b${stem}\\w*(?:\\s+(?:no\\.?\\s*)?[\\w-]*\\d[\\w-]*)??${s === fact ? "" : "(?:\\s+[a-z]+){0,4}?"}\\s+(?:(?:was|were)\\s+)?(?:(?:of|dated|from|on|issued|sent|received|made|took place|signed)\\s+){1,2}(${DATE})`, "i").exec(s);
    // In "paid the invoice on 25 November" the date is the payment's, not the invoice's.
    if (after && s === fact && /\b(?:paid|settled|returned|refunded|sent|filed|delivered|completed)\b[^,;]{0,30}$/i.test(s.slice(0, after.index)) && !/\b(?:of|dated|from|issued|sent|received|made|took place|signed)\s+\d/i.test(after[0])) after = null;
    const hit = before ?? after;
    if (!hit) continue;
    const index = s.indexOf(hit[1], hit.index);
    const iso = datesIn(hit[1], year)[0]?.iso;
    if (iso) return { iso, index: s === fact ? index : -1 };
  }
  return null;
}

const clock = (h: string, m: string | undefined, half: string | undefined) => ((Number(h) % (half ? 12 : 24)) + (half?.toLowerCase().startsWith("p") ? 12 : 0)) * 60 + Number(m ?? 0);
const TIME = "(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)";

/** A time of day or a day of the month that the duty sets, against what the sentence says. */
function againstRoutine(duty: Duty, fact: string, on: string | null): "late" | null {
  const limit = new RegExp(`\\b(?:by|before|no later than)\\s+${TIME}`, "i").exec(duty.wording);
  if (limit) {
    const max = clock(limit[1], limit[2], limit[3]);
    const after = new RegExp(`\\bafter\\s+${TIME}`, "i").exec(fact);
    const at = new RegExp(`\\bat\\s+${TIME}`, "i").exec(fact);
    if ((after && clock(after[1], after[2], after[3]) >= max) || (at && clock(at[1], at[2], at[3]) > max)) return "late";
  }
  const day = /\bby the (\d{1,2})(?:st|nd|rd|th)(?: day)? of (?:each|every|the) month\b/i.exec(duty.wording);
  if (day && on && Number(on.slice(8)) > Number(day[1])) return "late";
  return null;
}

const CLAIM = /\b(?:says?|states?|claims?|alleges?|according to|maintains?|disputes?|insists?|contends?)\b/i;
const EVERYTHING = /\b(?:all|every|both) (?:of )?(?:the |its |their )?(?:obligations|duties|terms)\b[^.]{0,30}\b(?:met|performed|fulfilled|complied|done)\b|\beverything (?:was|has been) done\b/i;

/** For each duty, what the record says about it. */
export function weigh(duties: Duty[], record: string[], year: number): Finding[] {
  const findings: Finding[] = duties.map(() => ({ outcomes: [], deadline: null, doneOn: null, needs: null }));
  const parties = [...new Set(duties.map((d) => partyWord(d.party)).filter((p): p is string => Boolean(p)))];
  const parts = record.flatMap((s) => s.split(/,?\s+(?:but|whereas|while|although)\s+|,\s+and\s+(?=(?:[Tt]he\s|[A-Z]))|\s+and\s+(?=(?:(?:the|its|their|a|an)\s+)?(?:[\w-]+\s+){0,2}[\w-]+\s+(?:was|were|has been|have been)\b)/)).slice(0, 60);
  let previous: number[] = [];
  const known = duties.map(ofDuty);
  const triggers = duties.map((d) => {
    const period = d.relative ? PERIOD.exec(d.relative) : null;
    return (period && eventWord(EVENT.exec(d.relative!.slice(period.index + period[0].length))?.[1])) || null;
  });
  for (const fact of parts) {
    const all = EVERYTHING.test(fact);
    const told = ofFact(fact);
    // A sentence that only says when a period started to run, such as that a fault was reported, is not performance.
    const onlyTrigger = (i: number) => triggers[i] !== null && !told.families.some((f) => known[i].families.includes(f)) && eventDate(triggers[i]!, "", [fact], year) !== null;
    const scores = duties.map((_, i) => (all ? 1 : onlyTrigger(i) ? 0 : fit(fact, told, known[i], parties)));
    // "The Owner disputes this and says nothing was done" is about what the sentence before was about.
    if (Math.max(0, ...scores) <= 0 && /\b(?:this|that|it|nothing)\b/i.test(fact) && NOT_DONE.test(fact)) previous.forEach((i) => (scores[i] = 1));
    const best = Math.max(0, ...scores);
    if (best <= 0) continue;
    previous = scores.flatMap((x, i) => (x === best ? [i] : []));
    const every = all || /\b(?:all|every|each)\b/i.test(fact);
    duties.forEach((duty, i) => {
      // "All payments were made on time" speaks of every payment duty; otherwise the closest duty takes the sentence.
      if (!all && !(scores[i] === best || (every && scores[i] >= 2))) return;
      const said = saidOutcome(fact, duty);
      const dates = datesIn(fact.replace(/\b(?:as of|as at|today is|dated)\b(?=\s+\d{1,2}\s+\w+\s+\d{4}\s*,)[^,.;]{3,40}/gi, " "), year);
      let deadline = duty.deadline;
      let needs: string | null = null;
      let eventAt = -1;
      const period = duty.relative ? PERIOD.exec(duty.relative) : null;
      const net = duty.relative ? /\bnet\s+(\d{1,3})\b/i.exec(duty.relative) : null;
      if (!deadline && (period || net)) {
        const word = net ? "invoice" : eventWord(EVENT.exec(duty.relative!.slice(period!.index + period![0].length))?.[1]);
        const event = word ? eventDate(word, fact, parts, year) : null;
        if (event) {
          eventAt = event.index;
          deadline = net ? addPeriod(event.iso, Number(net[1]), "day", false) : addPeriod(event.iso, value(period![1]), period![3].toLowerCase(), /business|working/i.test(period![2] ?? ""));
        } else needs = word ?? "event";
      }
      const on = dates.filter((d) => d.index !== eventAt).at(-1)?.iso ?? null;
      let outcome: Outcome =
        said === "short" ? "short" : said === "late" ? "late" : said === "notDone" ? "missed" : "met";
      if (outcome === "met") {
        if (againstRoutine(duty, fact, on)) outcome = "late";
        else if (on && deadline && on > deadline) outcome = "late";
        else if (on && needs && said !== "onTime") outcome = "timing";
      }
      const found = findings[i];
      if (deadline && !duty.deadline) found.deadline = deadline;
      if (outcome === "timing") found.needs = needs;
      if (on && outcome !== "missed" && (!found.doneOn || outcome === "late")) found.doneOn = on;
      const key = (fact.match(KEY) ?? []).join(" ").toLowerCase();
      found.outcomes.push({ outcome, on, key, claim: CLAIM.test(fact) });
    });
  }
  // A period counted from an event the record dates gives a deadline even when nothing says the duty was done.
  duties.forEach((duty, i) => {
    if (duty.deadline || findings[i].deadline || findings[i].outcomes.length || !duty.relative) return;
    const period = PERIOD.exec(duty.relative);
    const word = period && eventWord(EVENT.exec(duty.relative.slice(period.index + period[0].length))?.[1]);
    const event = word ? eventDate(word, "", parts, year) : null;
    if (event) findings[i].deadline = addPeriod(event.iso, value(period![1]), period![3].toLowerCase(), /business|working/i.test(period![2] ?? ""));
  });
  return findings;
}

/** One status from everything the record says about a duty; null when it says nothing. */
export function settle(found: Finding, deadline: string | null, asOf: string): "met" | "met late" | "overdue" | "partly met" | "disputed" | "not yet due" | "done, timing not stated" | null {
  const all = found.outcomes;
  if (!all.length) return null;
  const has = (o: Outcome) => all.some((x) => x.outcome === o);
  const good = all.filter((x) => x.outcome === "met" || x.outcome === "timing");
  const none = all.filter((x) => x.outcome === "missed");
  // One says it was done and another that it was not: two different occasions make it partly met, the same one a dispute.
  if (good.length && none.length) {
    const apart = good.every((g) => none.every((n) => g.key && n.key && g.key !== n.key));
    return apart && !all.some((x) => x.claim) ? "partly met" : "disputed";
  }
  if (all.some((x) => x.claim) && good.length && has("late")) return "disputed";
  if (has("short")) return "partly met";
  if (good.length && has("late")) return "partly met";
  if (none.length) return deadline && deadline >= asOf && !has("late") ? "not yet due" : "overdue";
  if (has("late")) return "met late";
  return has("timing") ? "done, timing not stated" : "met";
}
