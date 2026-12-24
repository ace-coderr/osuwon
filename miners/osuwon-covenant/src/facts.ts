/**
 * What happened, kept apart from what is owed. A contract text often carries both: the terms ("shall pay within 14 days of each
 * invoice") and a record ("paid the 2 November invoice on 25 November"). The record is never a duty. Here each sentence of it is
 * matched to the duty it reports on, deadlines that count from an event are worked out, and the duty's status follows from both.
 */
import { findDates } from "../../../packages/core/src/text.ts";
import { actions, addDays, baseForms, CLAIM, DATE, familiesOfVerb, money, NOUN_FAMILY, nounFamily, partyWords, plain, root, roots, singular, verbsBehind, type Act } from "./events.ts";

const ANY_DATE = new RegExp(`\\b${DATE}`, "gi");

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

const HEADING = /^\W*(?:performance(?:\s+(?:record|history|notes?|log|report|to date))?|records? of [\w ]{1,20}|records?|facts?|status(?:\s+(?:update|report))?|delivery\s+(?:log|record|history)|payment\s+(?:history|record|log)|history|log|update|to date|so far|what happened|site\s+(?:diary|log))\s*[:—–]/i;
/** "May 2026" and "2 May" are dates, not the word "may". */
const MONTH_MAY = /\b\d{1,2}(?:st|nd|rd|th)?\s+May\b|\bMay,?\s+\d{1,4}(?:st|nd|rd|th)?\b|\b(?:in|of|by|until|during|since)\s+May\b/g;
const DUTY_MODAL = /\b(?:shall|must|will|should|may|might|can(?:not)?|agrees? to|undertakes? to|is to|are to|(?:is|are) (?:required|obliged) to)\b/i;
const CONDITIONAL = /^\W*(?:\d{1,2}[.)]\s*)?(?:if|where|unless|once|when|whenever|in the event|provided that)\b/i;
/** Words that state how things stand under the deal: "is payable", "are non-refundable". */
const TERM_PRESENT = /\b(?:is|are)\s+(?:not\s+|only\s+)?(?:non-?refundable|refundable|due (?:on|within|at|by|in)|payable|required|deemed|entitled|liable|responsible|subject to|included|excluded|governed|limited|capped|binding|licensed|owned)\b/i;
const PASSIVE = /\b(?:was|were|has been|have been|had been|has not been|have not been|had not been|has never been|have never been|is yet to be|are yet to be|wasn't|weren't|hasn't been|haven't been)\s+(?:\w+ly\s+|not\s+|never\s+|only\s+|all\s+|also\s+|both\s+)?(?:\w{2,}ed|paid|made|sent|built|done|given|held|met|shown|taken|begun|found|late|early|short|on time|in full|shod|sewn|sown|flown|driven|fed|hung|dug|caught|cut|swept|mown|laid|drawn|written)\b/i;
const STATE = /\b(?:is|are|remains?|still)\s+(?:\w+\s+){0,3}?(?:behind|in arrears|outstanding|unpaid|overdue|incomplete|undelivered|unfinished)\b/i;
const GENERAL_STATE = /\b(?:any|sums?|amounts?|balances?)\b[^.]{0,30}\b(?:that|which)?\s*(?:is|are|remains?)\s+(?:outstanding|unpaid|overdue)/i;
const NEGATIVE_PAST = /\b(?:did not|didn't|has not|have not|hasn't|haven't|never|failed to|has failed|refused to)\b/i;
const PAST_VERB = /\b(?:paid|delivered|arrived|completed|submitted|sent|filed|lodged|received|installed|repaired|fixed|missed|failed|refused|stopped|signed|issued|raised|handed|shipped|supplied|provided|cleaned|inspected|serviced|notified|replied|responded|finished|returned|refunded|collected|attended|reported|invoiced|dispatched|settled|remitted|built|made|did|came|left|started|began|brought|took|gave|went|fell|sat|stood|ran|held|met|answered|tested|trained|taught|mowed|painted|published|transferred|reached|put|settled|locked|handed|shipped)\b/i;
const WHEN_OR_HOW = /\b(?:january|february|march|april|june|july|august|september|october|november|december|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d|\b(?:on time|late|early|in full|only|nothing|all|every|already|yesterday|last (?:week|month|year)|so far|to date|twice|once|never)\b/i;
const PRESENT_VERB = /\b(?:passes|applies|bears|accrues|belongs|expires|ends|starts|renews|continues|includes|covers|costs|means|pays|delivers|provides|supplies|owes|grants|keeps|charges)\b/i;

function reportsWhatHappened(sentence: string): boolean {
  const s = sentence.replace(MONTH_MAY, " ");
  if (DUTY_MODAL.test(s) || CONDITIONAL.test(s) || TERM_PRESENT.test(s)) return false;
  // A question or an order to the reader is not a report.
  if (/^\W*(?:please|list|flag|summari[sz]e|audit|identify|extract|review|tell me)\b|\?\s*$/i.test(s)) return false;
  if (PASSIVE.test(s)) return true;
  if (/\b(?:was|were|had|went)\b/i.test(s) && findDates(plain(sentence)).length > 0 && !PRESENT_VERB.test(s)) return true;
  if (/\b(?:at no (?:point|time)|on no occasion|not once)\b/i.test(s)) return true;
  if (/\b(?:has|have|had) (?:still )?yet to\b|\bstill (?:has|have) not\b/i.test(s)) return true;
  if (/\b(?:was|were)\s+(?:[\w-]+\s+){0,3}?(?:short|late|early)\b|\b(?:was|were)\s+(?:shod|sewn|sown|flown|driven|fed|hung|dug|caught|cut|swept|mown|laid|drawn|written)\b/i.test(s)) return true;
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
  /** Why the reports cannot be trusted to settle this duty: two dates, an amount that does not fit. */
  unsure: string | null;
  /** Reports that may or may not be about this duty. */
  maybe: { bad: boolean; why: string }[];
}

const LIGHT_VERB = /^(?:make|carry|provide|give|do|perform|arrange|complete|effect|send|issue|raise|submit)$/;
/** Words for the same part of a price. */
const PARTS: [string, RegExp][] = [
  ["deposit", /\b(?:deposit|advance|retainer|holding|down ?payment|booking fee)\b/i],
  ["balance", /\b(?:balance|remainder|remaining|final|rest)\b/i],
  ["first", /\bfirst (?:instalment|installment|payment|half|stage)\b/i],
  ["second", /\bsecond (?:instalment|installment|payment|half|stage)\b/i],
  ["third", /\bthird (?:instalment|installment|payment|stage)\b/i],
];
/** Verbs that end in "ly" and are not adverbs. */
const ADVERBS = /^(?:(?:also|then|promptly|(?!(?:supply|apply|reply|multiply|comply|rely|fly)\b)\w+ly)\s+)+/i;
const partsNamed = (s: string) => PARTS.filter(([, re]) => re.test(s)).map(([name]) => name);
const MONEY_NOUN = /\b(rent|refund|salary|wages?|commission)\b/i;
/** "invoice 318", "report no. 7": the number says which one. */
const numbered = (s: string) => new Map([...s.matchAll(/\b(invoice|order|report|notice|batch|lot|unit|phase|stage|room|flat|plot|milestone|item)\s+(?:no\.?\s*|number\s+|#)?(\d{1,6})\b/gi)].map((m) => [m[1].toLowerCase(), m[2]]));
const RECURS = /\b(?:each|every|monthly|weekly|daily|fortnightly|quarterly|yearly|annually|per (?:day|week|month|visit|delivery))\b/i;
const NO_TASK = /\b(?:shall|must|will|may|should) not\b|\bcannot\b|^\W*neither\b|\bno party\b/i;
/** A time limit in the words that is not a plain date: "by the end of May", "before the wedding", "within a fortnight". */
const LIMIT = /\b(?:by|before|no later than|not later than|within|on or before|until|in time for)\s+(?:(?:the|a|an)\s+)?(?:end\b|close\b|start\b|noon\b|midnight\b|fortnight\b|\d|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may\b|june|july|august|september|october|november|december|first|second|third|last\b|next\b|following\b|[\w-]+\s+(?:business |working |calendar )?(?:days?|weeks?|months?|hours?)\b)/i;

/** What matching needs from a duty. */
function ofDuty(duty: Duty, parties: string[]) {
  const action = plain(duty.action).replace(ADVERBS, "");
  const verb = (/^[A-Za-z-]+/.exec(action)?.[0] ?? "").toLowerCase();
  const particle = /^[A-Za-z-]+\s+(over|in|up|out|off|back)\b/i.exec(action)?.[1]?.toLowerCase() ?? "";
  const bases = [...baseForms(verb), ...(particle ? [`${verb}${particle}`] : [])];
  // The thing acted on, without the timing that follows it.
  const rest = action
    .slice(verb.length)
    .replace(/\b(?:within|no later than|not later than|on or before|upon|on receipt of|following)\b.*$/i, " ")
    .replace(/\b(?:by|before|after)\s+(?:the\s+)?(?:\d|end|delivery|signature|completion|noon)\b.*$/i, " ")
    .replace(/\b(?:on\s+)?(?:each|every|per)\b.*$/i, " ")
    .replace(/\bon\s+(?:the\s+)?(?:first|last|\d|monday|tuesday|wednesday|thursday|friday|saturday|sunday|delivery|signature|completion|collection|acceptance|arrival)\b.*$/i, " ");
  const nouns = (rest.match(/\p{L}{3,}/gu) ?? []).map(singular).filter((w) => NOUN_FAMILY[w]);
  const head = nouns[0];
  let families = familiesOfVerb(particle ? `${verb} ${particle}` : verb);
  if (head === "invoice" && LIGHT_VERB.test(verb)) families = ["invoice"];
  else if (head && NOUN_FAMILY[head] && (LIGHT_VERB.test(verb) || !families.length)) families = [...new Set([...(NOUN_FAMILY[head] === "pay" ? [] : families), NOUN_FAMILY[head]])];
  if (duty.payment && /\bpay/i.test(duty.wording) && !families.includes("pay")) families.push("pay");
  const skip = new Set(partyWords(parties).flat());
  const owed = duty.payment ? money(duty.payment)[0] : undefined;
  return {
    /** "install it": the thing is the one the duty before named. */
    pronoun: /^\s*(?:it|them)\b/i.test(rest),
    words: roots(plain(`${duty.action} ${duty.wording}`)),
    said: plain(duty.action),
    bases,
    families,
    object: roots(rest.replace(/\b(?:invoice|payment|delivery)s?\b/gi, " "), skip),
    parts: partsNamed(duty.wording),
    noun: MONEY_NOUN.exec(duty.wording)?.[1]?.toLowerCase().replace(/s$/, "") ?? null,
    numbers: numbered(duty.action),
    owed: owed ?? null,
    recurs: RECURS.test(duty.wording),
    takes: !NO_TASK.test(duty.wording) && !(/\bmay\b/i.test(duty.wording) && !/\b(?:shall|must|will)\b/i.test(duty.wording)),
  };
}
type Task = ReturnType<typeof ofDuty> & { party: number | null };

/** "Paid their florist GBP 3,600": the one named between the verb and the sum got it, and is no party. */
function paidElsewhere(said: string, parties: string[]): boolean {
  const to = /\b(?:paid|pays|sent|gave|transferred)\s+(?:their|his|her|its|the|a|an)\s+([a-z]+)\s+(?=(?:[A-Z]{3}\s?|[$€£₦])\d)/.exec(said)?.[1]?.toLowerCase();
  return Boolean(to && !NOUN_FAMILY[singular(to)] && !/^(?:full|sum|whole|same|rest|agreed|total|driver)$/.test(to) && !partyWords(parties).flat().includes(to));
}

/** How well an action of the record fits a duty; 0 unless the party, the action and the object all agree. */
function fit(act: Act, task: Task, vocabulary: Set<string>, parties: string[]): number {
  if (!task.takes || (task.families.includes("pay") && paidElsewhere(plain(act.text), parties))) return 0;
  const sameVerb = act.bases.some((b) => task.bases.includes(b) && !LIGHT_VERB.test(b) && b !== "receive");
  const sameKind = act.families.some((f) => task.families.includes(f));
  if (!sameKind && !sameVerb) return 0;
  // Party: whoever did it must be the one who owes it; whoever received it must not be.
  if (act.actor !== null && task.party !== null && (act.receives && !task.families.includes("collect") ? act.actor === task.party : act.actor !== task.party)) return 0;
  const said = plain(act.text);
  const parts = partsNamed(said);
  if (parts.length && task.parts.length && !parts.some((p) => task.parts.includes(p))) return 0;
  const noun = MONEY_NOUN.exec(said)?.[1]?.toLowerCase().replace(/s$/, "");
  if (noun && task.noun && noun !== task.noun) return 0;
  // "A two-tier cake" is not the three-tier one.
  for (const [, n, kind] of said.matchAll(/\b(\d+)-([a-z]{3,})/gi)) {
    if ([...task.said.matchAll(/\b(\d+)-([a-z]{3,})/gi)].some((m) => m[2].toLowerCase() === kind.toLowerCase() && m[1] !== n)) return 0;
  }
  let score = 2 + (sameVerb ? 1 : 0);
  for (const [name, n] of numbered(act.text)) {
    const mine = task.numbers.get(name);
    if (mine !== undefined && mine !== n) return 0;
    if (mine === n) score += 2;
  }
  const amount = task.owed !== null && act.amounts.includes(task.owed);
  // "The upper field" is not "the lower field": a word the duty never uses points to another thing.
  if ([...act.object].some((r) => !task.words.has(r) && !/^(?:depos|balan|remain|instal|retain|advanc|fee|rent|bill|invoi)$/.test(r)) && !task.families.includes("pay")) return 0;
  // Object: what was acted on must be what the duty names. A sum of money is its own object, and so is how it travelled.
  const money_ = task.families.includes("pay") && act.families.includes("pay");
  const object = [...act.object].filter((r) => !/^(?:depos|balan|remain|instal|retain|advanc|fee|rent)$/.test(r) && !(money_ && /^(?:bank|trans|money|fund|chequ|cash|card|onlin)$/.test(r)));
  const shared = object.filter((r) => task.object.has(r)).length;
  if (object.length && !shared) {
    const unnamed = task.families.includes("pay") && !task.object.size && (amount || object.some((r) => vocabulary.has(r)));
    if (!unnamed) return 0;
  }
  return score + shared + (amount ? 3 : 0) + (parts.some((p) => task.parts.includes(p)) ? 2 : 0) + (act.actor !== null && task.party !== null ? 1 : 0) + (noun && noun === task.noun ? 2 : 0);
}

/**
 * What a language model said: these words report on this duty. It names a pair and nothing else; dates, amounts, lateness
 * and status are still worked out here.
 */
export interface Seen {
  duty: number;
  report: string;
}

const wordsOf = (s: string) => plain(s).toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
/** Whether the quoted words are this action's. */
function quotes(report: string, act: Act): boolean {
  const q = wordsOf(report);
  const whole = ` ${wordsOf(act.sentence).join(" ")} `;
  const all = ` ${q.join(" ")} `;
  if (q.length < 3 || !(whole.includes(all) || all.includes(whole))) return false;
  const mine = wordsOf(act.text);
  const share = (a: string[], b: string[]) => a.filter((w) => b.includes(w)).length / (a.length || 1);
  return share(mine, q) >= 0.6 || share(q, mine) >= 0.8;
}

/** Words that tell one thing from another of its kind. */
const CONTRASTS = [["north", "south", "east", "west"], ["upper", "lower", "middle", "top", "bottom"], ["front", "back", "rear", "side"], ["first", "second", "third", "fourth", "final"], ["inner", "outer"], ["left", "right"]];

/** Whether the model's pair stands up: nothing in the words themselves may speak against it. */
function holds(act: Act, task: Task, rivals: Task[], parties: string[]): boolean {
  if (!task.takes) return false;
  const said = plain(act.text);
  // A plan is not a doing, and a thing still where it was has not been moved.
  if (/\b(?:would|will|shall|plans?|planned|intends?|expects?|hopes?|going to|next (?:week|month))\b/i.test(plain(act.sentence))) return false;
  if (/\b(?:still|remain\w*|stay\w*|sitting|waiting|awaiting|yet)\b/i.test(said) && !NOT_DONE.test(said)) return false;
  // Party: someone else did it, unless the words name the party that owes it ("a Vertex engineer").
  // Where no verb was read, a party named may only be the place or the owner ("was back at the hotel").
  // Someone who is no party did something, and the duty names nobody to compare with: nothing shows it was for the duty.
  if (act.bases.length && act.actor === -1 && task.party === null) return false;
  if (act.bases.length && act.actor !== null && task.party !== null) {
    const receiving = act.receives && !task.families.includes("collect");
    if (receiving ? act.actor === task.party : act.actor !== task.party && !(act.actor === -1 && partyWords(parties)[task.party].some((w) => new RegExp(`\\b${w}\\b`, "i").test(said)))) return false;
  }
  // Money answers a duty to pay, and only that; a bill being sent is not its payment.
  const paying = task.families.includes("pay");
  if (paying ? !(act.families.includes("pay") || act.amounts.length) : act.families.includes("pay")) return false;
  if (paying && act.head === "invoice" && act.bases.some((b) => /^(?:send|issue|raise|submit)$/.test(b))) return false;
  if (paying && paidElsewhere(said, parties)) return false;
  const parts = partsNamed(said);
  if (parts.length && task.parts.length && !parts.some((p) => task.parts.includes(p))) return false;
  const noun = MONEY_NOUN.exec(said)?.[1]?.toLowerCase().replace(/s$/, "");
  if (noun && task.noun && noun !== task.noun) return false;
  for (const [name, n] of numbered(act.text)) if (task.numbers.has(name) && task.numbers.get(name) !== n) return false;
  const has = (text: string, w: string) => new RegExp(`\\b${w}\\b`, "i").test(text);
  if (CONTRASTS.some((set) => set.some((w) => has(said, w) && !has(task.said, w) && set.some((o) => o !== w && has(task.said, o) && !has(said, o))))) return false;
  // The same verb done to another thing is another doing.
  const things = [...act.object].filter((r) => !/^(?:depos|balan|remain|instal|retain|advanc|fee|rent|bank|trans|money|fund|chequ|cash|card)$/.test(r));
  if (!paying && task.object.size && things.length && act.bases.some((b) => task.bases.includes(b) && !LIGHT_VERB.test(b)) && !things.some((r) => task.words.has(r))) return false;
  // Between duties that fit alike, the words must say which.
  const others = rivals.filter((t) => t !== task);
  if (others.length && ![...roots(said)].some((r) => task.words.has(r) && !others.every((t) => t.words.has(r)))) return false;
  return true;
}

/** "all payments", "both instalments", "each delivery": the sentence speaks of every duty of the kind it names. */
function speaksOfAll(act: Act, tasks: Task[], fits: number[]): number[] | null {
  const many = /\b(all|both|each|every)\b(?:\s+of)?(?:\s+(?:the|its|their|these|those|our))?((?:\s+[\w-]+){0,3})/i.exec(act.text);
  if (!many) return null;
  const words = (many[2].toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((w) => !/^(?:were|was|are|have|has|been|made|paid|sent|done|delivered|completed|late|early|time|full)$/.test(w));
  const covered = fits.filter((i) => !words.length || words.some((w) => tasks[i].object.has(root(w)) || tasks[i].families.includes(nounFamily(w) ?? "") || (nounFamily(w) === "invoice" && tasks[i].families.includes("pay"))));
  if (many[1].toLowerCase() === "both") return covered.length === 2 ? covered : null;
  return covered.length ? covered : null;
}

const NEVER_BAD = /\b(?:no|none|never|not once|without|nothing)\b[^.]{0,40}?\b(?:late|missed|delay(?:s|ed)?|short|overdue)\b/i;
const NOT_DONE = /\b(?:not|never|neither|nor|nothing|failed|failure|missed|refused|unpaid|outstanding|undelivered|incomplete|unfinished|in arrears|behind|yet to)\b|n't\b|\bno (?:payment|deliver|report|work|notice|invoice|inspection|training|refund|backup)|\bno\s+\w+(?:\s+\w+)?\s+(?:has|have|was|were)\b|\b(?:nobody|no[- ]one|none)\b|^\W*no\s+(?!later|more|less|longer)\w+(?:\s+\w+){0,2}?\s+(?:\w+ed|came|ran|took|went)\b/i;
const NUMBER = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const value = (w: string) => (/^\d+$/.test(w) ? Number(w) : NUMBER.indexOf(w.toLowerCase()));

/** "only 150 of the 200", "two of the five were late", "part of the order". */
function onlyPart(fact: string): boolean {
  if (/\b\d+\s+(?:[\w-]+\s+)?short\b/i.test(fact)) return true;
  if (/\b(?:partly|partially|in part|part[- ](?:paid|payment|delivery)|part of|half of|some of|all but|except|short(?:fall)? (?:of|by))\b/i.test(fact)) return true;
  if (/\bonly (?!on\b|after\b|in (?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/i.test(fact)) return true;
  if (/\d\s+of\s+(?:the\s+)?(?:[A-Z]{3}\s?|[$€£₦])\d/.test(fact)) return true;
  const of = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:out )?of\s+(?:the |its |these |those )?(\d+|two|three|four|five|six|seven|eight|nine|ten|twelve)\b/i.exec(fact);
  return Boolean(of && value(of[1]) < value(of[2]));
}

function saidOutcome(fact: string, duty: Duty): "onTime" | "done" | "late" | "notDone" | "short" {
  if (NEVER_BAD.test(fact)) return "onTime";
  if (/\bnot\b[^.]{0,30}?\b(?:on time|in time|by the (?:deadline|due date))\b/i.test(fact)) return "late";
  if (/\b(?:not|never)\b[^.]{0,40}?\buntil\b/i.test(fact)) return "done";
  if (onlyPart(fact)) return "short";
  // Fewer units than the duty asks.
  const noDates = (t: string) => plain(t).replace(ANY_DATE, " ");
  for (const [, n, unit] of noDates(duty.action).matchAll(/\b(\d[\d,]{0,8})\s+([a-z]{3,})/gi)) {
    if (/^(?:day|week|month|year|hour|business|working|calendar|pounds|euros|dollars|naira)/i.test(unit)) continue;
    const got = new RegExp(`\\b(\\d[\\d,]{0,8})\\s+${unit}`, "i").exec(noDates(fact));
    if (got && Number(got[1].replace(/,/g, "")) < Number(n.replace(/,/g, ""))) return "short";
  }
  if (/\b(?:late|delayed|behind schedule|after (?:the )?(?:deadline|due date))\b/i.test(fact)) return "late";
  if (NOT_DONE.test(fact)) return "notDone";
  if (/\b(?:on time|in time|on schedule|as (?:scheduled|agreed|planned)|throughout|punctually|by the (?:deadline|due date))\b/i.test(fact)) return "onTime";
  return "done";
}

const EVENT = /(?:\b(?:of|after|from|following)\s+)(?:(?:each|every|the|an?|its|such|that)\s+)?(?:date of (?:the |each )?|receipt of (?:the |an |a |each )?)?([a-z]+(?:\s+[a-z]+){0,2})/i;
/** "a written report", "each monthly statement": the event is the noun at the end. */
const eventWord = (phrase: string | undefined) => phrase?.replace(/\s+(?:them|it|these|those)\b.*$/i, "").replace(/\s+(?:of|to|and|the|a|an|in|on|by|for|is|are|shall|will|must|being)\b.*$/i, "").trim().split(/\s+/).at(-1);
const PERIOD = /\b(\d{1,3}|one|a)\s*(?:\(\d+\)\s*)?(business |working |calendar |clear )?(hour|day|week|month|fortnight)s?\b/i;
const AT_EVENT = /\b(?:on|upon)\s+(?:the\s+)?(delivery|signature|signing|completion|acceptance|collection|arrival|receipt of (?:the |an? |each )?[a-z]+)\b/i;

function addPeriod(iso: string, n: number, unit: string, working: boolean): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (unit === "month") d.setUTCMonth(d.getUTCMonth() + n);
  else if (working && unit === "day") for (let left = n; left > 0; ) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6) left--; }
  else return addDays(iso, unit === "hour" ? Math.ceil(n / 24) : n * (unit === "week" ? 7 : unit === "fortnight" ? 14 : 1));
  return d.toISOString().slice(0, 10);
}

/** How the duty counts its time from an event the record may date. */
function countsFrom(wording: string): { word: string; from: (iso: string) => string; received?: boolean } | null {
  const text = plain(wording);
  const net = /\bnet\s+(\d{1,3})\b/i.exec(text);
  if (net) return { word: "invoice", from: (iso) => addDays(iso, Number(net[1])) };
  const period = PERIOD.exec(text);
  if (period) {
    const after = text.slice(period.index + period[0].length);
    // "within 21 days of receiving the deposit": the date wanted is when the deposit came.
    const received = /\b(?:of|after|from|following)\s+(?:receiving|receipt of)\s+(?:(?:the|a|an|each|its)\s+)?([a-z]+)/i.exec(after)?.[1];
    const word = received ?? eventWord(EVENT.exec(after)?.[1]);
    if (word) return { word, received: Boolean(received), from: (iso) => addPeriod(iso, Number(period[1]) || 1, period[3].toLowerCase(), /business|working/i.test(period[2] ?? "")) };
  }
  // "If a show is cancelled, ... within 10 days": the period runs from what the condition names.
  const cond = period && /\b(?:if|when|once)\b[^,]*?\b(?:is|are|was|were|has been)\s+(\w+ed)\b/i.exec(text);
  if (cond) return { word: cond[1], from: (iso) => addPeriod(iso, Number(period[1]) || 1, period[3].toLowerCase(), false) };
  const at = AT_EVENT.exec(text);
  if (!at) return null;
  return { word: eventWord(at[1].replace(/^receipt of (?:the |an? |each )?/i, "")) ?? at[1], from: (iso) => iso };
}

/** Whether an action puts something in the other side's hands. */
const reaches = (a: Act) => a.receives || a.families.some((f) => /^(?:deliver|submit|pay|return|collect)$/.test(f));

/** The dates the record gives for the event a period counts from. */
function eventDates(word: string, acts: Act[], act: Act | null): string[] {
  const keys = new Set(verbsBehind(word).map(root));
  const names = (noun: string) => keys.has(root(noun));
  const money = NOUN_FAMILY[singular(word)] === "pay";
  const about = acts.flatMap((a) => a.about.filter((x) => names(x.noun)).map((x) => x.iso));
  const is = (a: Act) =>
    (money || !a.families.includes("pay")) &&
    ([...a.object].some((r) => keys.has(r)) || (a.head !== null && names(a.head)) || a.bases.some(names) ||
      (keys.has("deliv") && (a.families.includes("deliver") || a.receives)) || (/^complet/i.test(word) && a.families.some((f) => f === "complete" || f === "repair" || f === "upkeep")) ||
      (names("signature") && a.bases.includes("sign")) || (names("invoice") && a.families.includes("invoice")) || (names("receipt") && a.receives));
  const dated = acts.filter(is).map((a) => a.about.find((x) => names(x.noun))?.iso ?? (a.twoDates ? null : a.on)).filter((d): d is string => Boolean(d));
  const all = [...new Set([...about, ...dated])];
  // The report itself may say which one it means.
  const meant = act?.about.find((x) => names(x.noun))?.iso;
  return meant ? [meant] : all;
}

const clock = (h: string, m: string | undefined, half: string | undefined) => ((Number(h) % (half ? 12 : 24)) + (half?.toLowerCase().startsWith("p") ? 12 : 0)) * 60 + Number(m ?? 0);
const TIME = "(?:(noon|midday)|(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)|([01]?\\d|2[0-3]):([0-5]\\d))(?![\\w:])";
const minutes = (m: RegExpExecArray) => (m[1] ? 720 : m[2] ? clock(m[2], m[3], m[4]) : Number(m[5]) * 60 + Number(m[6]));

/** A time of day or a day of the month that the duty sets, against what the sentence says: "late", "kept" or nothing to go on. */
function againstRoutine(duty: Duty, fact: string, on: string | null): "late" | "kept" | null {
  const limit = new RegExp(`\\b(?:by|before|no later than)\\s+${TIME}`, "i").exec(duty.wording);
  if (limit) {
    const max = minutes(limit);
    const after = new RegExp(`\\bafter\\s+${TIME}`, "i").exec(fact);
    const at = new RegExp(`\\b(?:at|by|before)\\s+${TIME}`, "i").exec(fact);
    if ((after && minutes(after) >= max) || (at && minutes(at) > max)) return "late";
    if (at) return "kept";
  }
  const day = /\bby the (\d{1,2})(?:st|nd|rd|th)(?: day)? of (?:each|every|the(?: following)?) month\b/i.exec(duty.wording);
  if (day && on) return Number(on.slice(8)) > Number(day[1]) ? "late" : "kept";
  return null;
}

const EVERYTHING = /\b(?:all|every|both) (?:of )?(?:the |its |their )?(?:obligations|duties|terms)\b[^.]{0,30}\b(?:met|performed|fulfilled|complied|done)\b|\beverything (?:was|has been) done\b/i;
const KEY = new RegExp(`${DATE}|\\b(?:january|february|march|april|june|july|august|september|october|november|december|first|second|third|fourth)\\b|\\b\\d+\\b`, "gi");
const quoted = (s: string) => `“${s.replace(/[.;\s]+$/, "").slice(0, 90)}”`;

/** For each duty, what the record says about it. */
export function weigh(duties: Duty[], record: string[], year: number, asOf = "9999-12-31", seen: Seen[] = []): Finding[] & { unplaced: string[]; unmatched: string[] } {
  const findings: Finding[] = duties.map(() => ({ outcomes: [], deadline: null, doneOn: null, needs: null, unsure: null, maybe: [] }));
  // "The Library" and "the Library" are one party.
  const keyOf = (p: string) => p.toLowerCase().replace(/^the\s+/, "").trim();
  const parties = [...new Map(duties.map((d) => d.party).filter((p): p is string => Boolean(p)).map((p) => [keyOf(p), p])).values()];
  const tasks: Task[] = duties.map((d) => ({ ...ofDuty(d, parties), party: d.party ? parties.findIndex((p) => keyOf(p) === keyOf(d.party!)) : null }));
  tasks.forEach((t, i) => {
    if (!t.pronoun || !i) return;
    t.object = new Set([...t.object, ...tasks[i - 1].object]);
    t.words = new Set([...t.words, ...tasks[i - 1].words]);
  });
  const unplaced: string[] = [];
  const vocabulary = new Set(duties.flatMap((d) => [...roots(d.wording)]));
  const acts = actions(record.slice(0, 60), { parties: partyWords(parties), verbs: new Set(tasks.flatMap((t) => t.bases)), year });
  const paid = duties.map(() => [] as { sum: number; on: string | null }[]);
  let previous: number[] = [];
  /** Which actions were put against which duties, before any of them is weighed. */
  const matched: { act: Act; chosen: number[] }[] = [];
  const covered = new Set<number>();
  const used = new Set<string>();

  for (const act of acts) {
    const all = EVERYTHING.test(act.sentence);
    const scores = tasks.map((t) => (all ? (t.takes ? 1 : 0) : fit(act, t, vocabulary, parties)));
    // A duty whose amount the report states beats one whose amount it contradicts.
    const fitsSum = (i: number) => tasks[i].owed === null || !act.amounts.length || act.amounts.includes(tasks[i].owed!);
    if (scores.some((x, i) => x > 0 && fitsSum(i))) scores.forEach((x, i) => !fitsSum(i) && (scores[i] = 0));
    const fits = scores.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0);
    // "The Owner disputes this and says nothing was done" is about what the sentence before was about.
    let chosen: number[] = [];
    /** What is noted where the rules settle on no duty, and the model names none that stands up either. */
    let doubt = () => {};
    let tied: number[] = [];
    if (!fits.length && /\b(?:this|that|it|nothing)\b/i.test(act.text) && NOT_DONE.test(act.text)) chosen = previous;
    else if (fits.length) {
      const best = Math.max(...scores);
      const top = fits.filter((i) => scores[i] === best);
      // "The first ...", "the second ..." picks among equals by the order the contract sets them.
      const nth = ["first", "second", "third", "fourth"].findIndex((w) => new RegExp(`\\b${w}\\b`, "i").test(act.text.replace(ANY_DATE, " ")));
      chosen = all ? fits : (speaksOfAll(act, tasks, fits) ?? (top.length === 1 ? top : nth >= 0 && top[nth] !== undefined ? [top[nth]] : []));
      if (!chosen.length) {
        tied = top;
        doubt = () => {
          const said = saidOutcome(act.text, duties[top[0]]);
          for (const i of top) findings[i].maybe.push({ bad: said === "late" || said === "notDone" || said === "short", why: `which duty ${quoted(act.text)} is about` });
        };
      }
    } else doubt = () => {
      // Bad news that fits no duty squarely still stands against calling a duty of that kind met.
      if (NOT_DONE.test(act.text) && !NEVER_BAD.test(act.text) || /\b(?:late|short)\b/i.test(act.text) && !NEVER_BAD.test(act.text)) {
        tasks.forEach((t, i) => t.takes && act.families.some((f) => t.families.includes(f)) && findings[i].maybe.push({ bad: true, why: `which duty ${quoted(act.text)} is about` }));
      }
      // A report of some doing that found no duty: something may have been complied with.
      else if (!NEVER_BAD.test(act.text) && (act.bases.some((b) => /^(?:take|do|make|carry|happen|go|run)$/.test(b)) || tasks.some((t) => t.takes && (act.families.some((f) => t.families.includes(f)) || act.bases.some((b) => t.bases.includes(b) && b !== "a"))))) unplaced.push(act.sentence);
    };

    // The model's pairs for these words, kept only where nothing speaks against them.
    let picked = [...new Set(seen.filter((s) => tasks[s.duty] && quotes(s.report, act)).map((s) => s.duty))].filter((i) => holds(act, tasks[i], tied.map((k) => tasks[k]), parties));
    if (picked.length > 1 && !/\b(?:all|both|each|every)\b/i.test(act.text)) picked = picked.filter((i) => chosen.includes(i));
    if (picked.length && !chosen.length) chosen = picked;
    else if (picked.length && !picked.some((i) => chosen.includes(i))) {
      // Two readings that disagree settle nothing.
      for (const i of [...chosen, ...picked]) findings[i].maybe.push({ bad: true, why: `which duty ${quoted(act.text)} is about, as two readings differ` });
      used.add(act.sentence);
      previous = [];
      continue;
    }
    if (!chosen.length) {
      doubt();
      continue;
    }
    // "Nothing further has been paid" is about what no report has covered.
    if (/\b(?:nothing (?:further|else|more)|no (?:other|further))\b/i.test(act.text)) chosen = chosen.filter((i) => !covered.has(i));
    previous = chosen;
    for (const i of chosen) covered.add(i);
    used.add(act.sentence);
    matched.push({ act, chosen });
  }

  for (const { act, chosen } of matched) {
    const all = EVERYTHING.test(act.sentence);
    for (const i of chosen) {
      const duty = duties[i];
      const task = tasks[i];
      const found = findings[i];
      const said = saidOutcome(act.text, duty);
      const on = act.on;
      if (act.twoDates && !task.recurs) found.unsure ??= `which of the dates in ${quoted(act.text)} is right`;
      const amountOff = !all && task.owed !== null && act.amounts.length > 0 && !act.amounts.includes(task.owed);
      if (amountOff && said !== "short" && said !== "notDone") {
        paid[i].push({ sum: act.amounts[0], on });
      }
      let deadline = duty.deadline;
      let needs: string | null = null;
      const counting = deadline ? null : countsFrom(duty.wording);
      if (counting) {
        let dates = eventDates(counting.word, acts.filter((a) => (a !== act || act.about.length) && (!counting.received || reaches(a))), act);
        // "Within 14 days of launch" where the record says the site went live: the date of the duty that the word names.
        if (!dates.length && !counting.received) {
          const keys = new Set(verbsBehind(counting.word).map(root));
          const others = tasks.flatMap((t, j) => (j !== i && t.takes && !t.families.includes("pay") ? [j] : []));
          let named = others.filter((j) => tasks[j].bases.some((b) => keys.has(root(b))) || tasks[j].object.has(root(counting.word)));
          // "The work", "their return": where only one thing is to be done, that is what is meant.
          if (!named.length && others.length === 1 && /^(?:work|job|service|performance|completion|return|delivery)$/i.test(counting.word)) named = others;
          dates = [...new Set(matched.filter((m) => m.act !== act && m.chosen.some((j) => named.includes(j))).map((m) => m.act.on).filter((d): d is string => Boolean(d)))];
        }
        if (dates.length === 1) deadline = counting.from(dates[0]);
        else if (dates.length > 1) needs = `which ${counting.word} ${quoted(act.text)} answers`;
        else needs = counting.word;
      }
      // Before the day it was due, the hour on that day says nothing.
      const early = Boolean(deadline && on && on < deadline);
      const routine = early ? null : againstRoutine(duty, act.text, on);
      if (!deadline && !needs && !counting && routine === null && LIMIT.test(plain(duty.wording))) needs = "limit";
      let outcome: Outcome = said === "short" ? "short" : said === "late" ? "late" : said === "notDone" ? "missed" : "met";
      if (outcome === "met" && said !== "onTime") {
        if (routine === "late") outcome = "late";
        else if (deadline && on && on > deadline) outcome = "late";
        else if (deadline && !on) { outcome = "timing"; needs = "performance"; }
        else if (!deadline && needs && routine !== "kept") outcome = "timing";
        // A time of day in the duty, and none in the report.
        else if (!early && routine === null && new RegExp(`\\b(?:by|before|no later than)\\s+${TIME}`, "i").test(duty.wording)) { outcome = "timing"; needs = "time"; }
      }
      if (deadline && !duty.deadline) found.deadline = deadline;
      if (outcome === "timing") found.needs = needs;
      if (on && outcome !== "missed" && (!found.doneOn || outcome === "late" || task.recurs)) found.doneOn = on;
      const key = (plain(act.sentence).match(KEY) ?? []).join(" ").toLowerCase();
      if (!amountOff || said === "short" || said === "notDone") found.outcomes.push({ outcome, on, key, claim: act.claim || CLAIM.test(act.sentence) });
      else found.outcomes.push({ outcome, on, key: `${key} ${act.amounts[0]}`, claim: act.claim });
    }
  }

  duties.forEach((duty, i) => {
    const found = findings[i];
    const task = tasks[i];
    // One side's own word, with a denial elsewhere in the record, settles nothing.
    if (found.outcomes.length && found.outcomes.every((o) => o.claim && o.outcome !== "missed") && record.some((s) => NOT_DONE.test(s) && (CLAIM.test(s) || !used.has(s)))) {
      found.unsure ??= "which account is right, as one side's claim is all that reports it done";
    }
    // Sums that differ from what is owed settle it only when they add up to it exactly.
    if (paid[i].length) {
      const total = paid[i].reduce((n, p) => n + p.sum, 0);
      if (total !== task.owed) found.unsure ??= `the right amount, as ${paid[i].map((p) => p.sum).join(" and ")} is reported against ${duty.payment}`;
      else found.doneOn = paid[i].map((p) => p.on).sort().at(-1) ?? found.doneOn;
    }
    if (!task.recurs && !paid[i].length) {
      const days = new Set(found.outcomes.filter((o) => o.outcome !== "missed" && o.on).map((o) => o.on));
      if (days.size > 1) found.unsure ??= `which date is right, as ${[...days].join(" and ")} are both reported`;
    }
    // A period counted from an event the record dates gives a deadline even when nothing says the duty was done.
    if (duty.deadline || found.deadline || found.outcomes.length) return;
    const counting = countsFrom(duty.wording);
    const dates = counting ? eventDates(counting.word, counting.received ? acts.filter(reaches) : acts, null) : [];
    if (counting && dates.length === 1) found.deadline = counting.from(dates[0]);
  });
  return Object.assign(findings, { unplaced, unmatched: record.filter((s) => !used.has(s)) });
}

/** One status from everything the record says about a duty; null when it says nothing. */
export function settle(found: Finding, deadline: string | null, asOf: string): "met" | "met late" | "overdue" | "partly met" | "disputed" | "not yet due" | "done, timing not stated" | "timing unclear" | null {
  if (found.unsure) return "timing unclear";
  const all = found.outcomes;
  if (!all.length) return found.maybe.length ? "timing unclear" : null;
  const has = (o: Outcome) => all.some((x) => x.outcome === o);
  const good = all.filter((x) => x.outcome === "met" || x.outcome === "timing");
  const none = all.filter((x) => x.outcome === "missed");
  // One says it was done and another that it was not: two different occasions make it partly met, the same one a dispute.
  if (good.length && none.length) {
    const apart = good.every((g) => none.every((n) => g.key && n.key && g.key !== n.key));
    return apart && !all.some((x) => x.claim) ? "partly met" : "disputed";
  }
  if (all.some((x) => x.claim) && good.length && has("late")) return "disputed";
  // Part done before the day it is due is not yet a failure.
  if (has("short")) return deadline && deadline >= asOf ? "not yet due" : "partly met";
  if (good.length && has("late")) return "partly met";
  if (none.length) return deadline && deadline >= asOf && !has("late") ? "not yet due" : "overdue";
  if (has("late")) return "met late";
  if (found.maybe.some((m) => m.bad)) return "timing unclear";
  return has("timing") ? "done, timing not stated" : "met";
}
