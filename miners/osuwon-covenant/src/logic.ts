import { findDates, findMoney, isGrounded, normalise, type FoundDate } from "../../../packages/core/src/text.ts";

export interface Clause {
  id: number;
  label: string;
  start: number;
  end: number;
  text: string;
}

/** Split a contract into clauses, keeping each one's character position in the text as sent. */
export function splitClauses(contract: string): Clause[] {
  const marker = /(?:^|\n|(?<=[.;:!?]\s))[ \t]*(\((?:\d{1,2}|[a-h]|[ivx]{1,4})\)|\d{1,2}(?:\.\d{1,2})*[.)](?=\s+\p{Lu})|(?:section|clause|article)\s+\d+(?:\.\d+)*[.:]?)\s+/giu;
  let starts: { at: number; label: string }[] = [];
  for (let m = marker.exec(contract); m; m = marker.exec(contract)) {
    starts.push({ at: m.index + m[0].indexOf(m[1]), label: m[1].replace(/[.:]$/, "") });
  }
  if (starts.length < 2) {
    const breaks = /\n\s*\n/.test(contract) ? /(?:^|\n\s*\n)\s*(?=\S)/g : /(?:^|(?<=[.!?]\s)(?<!(?:^|\n)[ \t]*\d{1,2}\.\s)|\n)\s*(?=[\p{Lu}(])/gu;
    starts = [];
    for (let m = breaks.exec(contract); m; m = breaks.exec(contract)) {
      starts.push({ at: m.index + m[0].length, label: "" });
      if (m[0].length === 0) breaks.lastIndex++;
    }
  }
  if (!starts.length || starts[0].at > 0) starts.unshift({ at: 0, label: "" });
  const clauses: Clause[] = [];
  for (let i = 0; i < starts.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1].at : contract.length;
    const text = contract.slice(starts[i].at, end).trim();
    if (!text) continue;
    clauses.push({ id: clauses.length + 1, label: starts[i].label || String(clauses.length + 1), start: starts[i].at, end: starts[i].at + text.length, text });
  }
  return clauses;
}

/** The date the text says it is, or else today. */
export function asOfDate(contract: string, now: Date): { iso: string; stated: boolean; index: number; length: number } {
  const m = /\b(?:today is|today's date is|it is now|as of|current date(?: is)?:?)\s+([^.;\n]{6,40})/i.exec(contract);
  const found = m && findDates(m[1])[0];
  return found
    ? { iso: found.iso, stated: true, index: m!.index, length: m![0].length }
    : { iso: now.toISOString().slice(0, 10), stated: false, index: -1, length: 0 };
}

export const NOTHING_DELIVERED = /\b(nothing has (?:yet )?been (?:delivered|performed|done|paid)|none of (?:the |these )?(?:deliverables|obligations|milestones) (?:has|have) been (?:delivered|met|completed|performed)|neither (?:of (?:them|these) )?(?:has|have) been (?:delivered|performed|completed|paid))\b/i;

/** "The servers were installed", "the fee has not been paid": a report of what happened, not a duty. */
const REPORTED = /\b(?:was|were|has been|have been|has not been|have not been|has never been)\s+(?:not\s+|never\s+)?(?:\w+ly\s+)?(?:\w{3,}ed|paid|made|sent|built|done|given|held|met)\b/i;
const NOT_A_REPORT = /\b(?:shall|must|will|should|may)\b|^\s*(?:if|where|unless|once|when|in the event)\b/i;
/** "11 May 2026", "May 2026" and "May 11" are dates, not the word "may". */
const MAY_DATE = /\b\d{1,2}(?:st|nd|rd|th)?\s+May\b|\bMay,?\s+\d{1,4}\b/g;
const isDutyWording = (s: string) => NOT_A_REPORT.test(s.replace(MAY_DATE, " "));
/** When a reported event happened: the first date in the sentence that is not the "as of" date of the whole text. */
const reportDate = (s: string) => findDates(s.replace(/\b(?:as of|as at|today is|dated)\b[^,.;]{3,40}/gi, " "))[0]?.iso ?? null;
const NEGATED = /\b(?:not|never|neither|nor)\b|\bno\s+[a-z]|n't\b/i;
/** "No payment has been made": says nothing about other duties, but every amount owed is unpaid. */
const UNPAID = /\bno (?:such )?payments? (?:of any kind )?(?:has|have) (?:yet )?(?:been )?(?:made|received)\b/i;

/** Where one duty ends and the next begins: "... and shall", "... and the Client must". */
// Space runs are bounded: an unbounded one makes splitting quadratic on text with thousands of spaces.
const DUTY_BREAK = /,?\s{1,4}and\s{1,4}(?=(?:(?:[Tt]he\s{1,4})?[A-Z][\w&'-]{0,30}(?:\s{1,4}[A-Z][\w&'-]{0,30}){0,3}\s{1,4})?(?:shall|must|will)\b)/;
/** Where an instalment starts under the same verb: "... on signature and the balance ... after delivery". */
const INSTALMENT_BREAK = /,?\s{1,4}and\s{1,4}(?=(?:(?:the|a|an)\s{1,4})?(?:balance|remainder|remaining|rest|further|final)\b)/;
const PART_BREAK = new RegExp(`${DUTY_BREAK.source}|${INSTALMENT_BREAK.source}`);
const MODAL = /\b(?:shall|must|will|agrees to|undertakes to|is required to)\s+/i;

/**
 * Duties read straight from "who shall do what" sentences. Used where there are more duties than one model reply
 * can carry, so it is never a stand-in for a model that failed.
 */
export function readByRule(clauses: Clause[], multiOnly = false): RawObligation[] {
  const out: RawObligation[] = [];
  for (const clause of clauses) {
    for (const sentence of clause.text.split(/(?<=[.;])\s+(?=[A-Z(])/)) {
      // Only sentences that set two or more duties ("shall collect ... and shall pay ...").
      if (multiOnly && sentence.split(DUTY_BREAK).filter((d) => MODAL.test(d)).length < 2) continue;
      let party: string | null = null;
      for (const duty of sentence.split(DUTY_BREAK)) {
        const modal = MODAL.exec(duty);
        if (!modal) continue;
        const subject = duty
          .slice(0, modal.index)
          .replace(/^\s*(?:\(\w{1,4}\)|\d{1,3}(?:\.\d{1,3}){0,3}[.)]|(?:section|clause|article)\s+[\d.]{1,8}[.:]?)\s*/i, "")
          .split(",")
          .pop()!
          .trim();
        if (subject) party = subject.length <= 60 ? subject : null;
        out.push({ clause: clause.id, party, action: duty.slice(modal.index + modal[0].length, modal.index + 260).replace(/[.;]\s*$/, "") });
        if (out.length === 150) return out;
      }
    }
  }
  return out;
}

export type Status = "met" | "met late" | "overdue" | "not yet due" | "past due date, performance not stated" | "open";

export interface Obligation {
  clause: number;
  party: string | null;
  action: string;
  deadline: string | null;
  trigger: string | null;
  condition: string | null;
  payment: string | null;
  penalty: string | null;
  status: Status;
}

export interface RawObligation {
  clause?: unknown;
  party?: unknown;
  action?: unknown;
  trigger?: unknown;
  condition?: unknown;
  penalty?: unknown;
  performed?: unknown;
  evidence?: unknown;
}

const str = (v: unknown) => (typeof v === "string" && v.trim() && !/^(none|null|n\/a|unknown|not stated)$/i.test(v.trim()) ? v.trim().slice(0, 300) : null);

const words = (s: string) => new Set(normalise(s).match(/\p{L}{4,}/gu) ?? []);
const stems = (s: string) => [...words(s)].map((w) => w.slice(0, 5));
/** Share of the words of `a` that also occur in a text whose word stems are `target`. */
function overlap(a: string, target: Set<string>): number {
  const mine = stems(a);
  return mine.length ? mine.filter((w) => target.has(w)).length / mine.length : 0;
}

const RELATIVE = /\b(?:within|no later than|not later than)\s+(?:\w+(?:\s*\(\d+\))?)\s+(?:business |calendar |working )?(?:day|week|month|year)s?(?:\s+(?:of|after|from|following)\s+[^.,;]{3,60})?|\bnet\s+\d{1,3}\b|\b(?:upon|on|after)\s+(?:signature|signing|execution|delivery|acceptance|receipt of [^.,;]{3,40})/i;

/**
 * A sentence that sets two duties ("shall collect the maize and shall pay USD 18,000 by ...") sometimes comes back from the
 * model with only the first. Each duty the rule reading finds in such a sentence that no model entry for the clause
 * already carries is added, so it gets its own date and amount.
 */
function missingDuties(given: RawObligation[], clauses: Clause[]): RawObligation[] {
  const entries = given.filter((x) => x && typeof x === "object");
  const added: RawObligation[] = [];
  for (const clause of clauses) {
    const mine = entries.filter((g) => Number(g.clause) === clause.id).map((g) => new Set(stems(typeof g.action === "string" ? g.action : "")));
    for (const duty of readByRule([clause], true)) {
      const need = stems(String(duty.action));
      if (!need.length || mine.some((have) => need.filter((w) => have.has(w)).length / need.length >= 0.5)) continue;
      added.push(duty);
      mine.push(new Set(need));
    }
  }
  return added;
}

/**
 * Turn the model's reading into obligations that are anchored in the text: every one points at a real clause,
 * dates and money come from that clause by rule, and anything not found in the contract is dropped.
 */
export function groundObligations(modelRaw: RawObligation[], clauses: Clause[], contract: string, asOf: string): Obligation[] {
  const raw = [...modelRaw, ...missingDuties(modelRaw, clauses)];
  const nothing = NOTHING_DELIVERED.test(contract);
  const out: Obligation[] = [];
  const quoted = new Set<Obligation>();
  const sentences = contract.split(/(?<=[.!?;])\s+|\n+/);
  const unpaid = sentences.some((s) => UNPAID.test(s) && !isDutyWording(s));
  const reports = sentences
    .filter((s) => REPORTED.test(s) && !isDutyWording(s))
    .slice(0, 40)
    .map((s) => ({ stems: new Set(stems(s)), done: !NEGATED.test(s), on: reportDate(s) }));
  // Each clause, and the whole contract, is read once however many obligations point at it.
  const contractStems = new Set(stems(contract));
  type Facts = { stems: Set<string>; dates: FoundDate[]; relative: string | null; payment: string | null };
  const facts = new Map<string, Facts>();
  const factsOf = (text: string) => {
    let f = facts.get(text);
    if (!f) facts.set(text, (f = { stems: new Set(stems(text)), dates: findDates(text), relative: RELATIVE.exec(text)?.[0] ?? null, payment: findMoney(text)[0] ?? null }));
    return f;
  };
  const partsOf = new Map<Clause, string[]>();
  /** A clause can set several duties ("... and shall ..."); each keeps the date and amount of its own part. */
  const partFor = (clause: Clause, action: string) => {
    let parts = partsOf.get(clause);
    if (!parts) partsOf.set(clause, (parts = clause.text.split(PART_BREAK).slice(0, 150)));
    if (parts.length < 2) return factsOf(clause.text);
    const quoted = parts.find((p) => p.includes(action));
    if (quoted !== undefined) return factsOf(quoted);
    const mine = stems(action);
    const score = (part: Facts) => mine.reduce((n, w) => n + (part.stems.has(w) ? 1 : 0), 0);
    return parts.map(factsOf).reduce((best, part) => (score(part) > score(best) ? part : best));
  };
  // A model can put anything in the list; only objects are readings.
  for (const item of raw.slice(0, 150).filter((x) => x && typeof x === "object")) {
    const clause = clauses.find((c) => c.id === Number(item.clause));
    let action = str(item.action);
    if (!clause || !action) continue;
    const { stems: clauseStems, dates: clauseDates } = factsOf(clause.text);
    const unworded = overlap(action, clauseStems) < 0.4;
    if (unworded) action = clause.text.slice(0, 300);
    const part = partFor(clause, action);
    const { relative, payment } = part;
    const party = str(item.party);
    const trigger = str(item.trigger);
    const condition = str(item.condition);
    const penalty = str(item.penalty);
    const evidence = str(item.evidence);
    let performed: "yes" | "no" | "unknown" = "unknown";
    let doneOn: string | null = null;
    if (nothing || (unpaid && payment)) performed = "no";
    else if (evidence && isGrounded(evidence, contract) && (item.performed === "yes" || item.performed === "no")) {
      performed = item.performed;
      doneOn = reportDate(evidence);
    } else {
      const report = reports.find((r) => overlap(action, r.stems) >= 0.6);
      if (report) {
        performed = report.done ? "yes" : "no";
        doneOn = report.on;
      }
    }

    // With several dates in the clause, the model may point at one; it counts only if the clause really holds it.
    const pointed = clauseDates.length > 1 && trigger ? findDates(trigger)[0]?.iso : undefined;
    const due = (clauseDates.find((d) => d.iso === pointed) ?? part.dates[0])?.iso ?? null;
    const status: Status =
      performed === "yes" ? (doneOn && due && doneOn > due ? "met late" : "met")
      : performed === "no" && due && due < asOf ? "overdue"
      : due && due >= asOf ? "not yet due"
      : due ? "past due date, performance not stated"
      : performed === "no" && !relative ? "overdue"
      : "open";

    out.push({
      clause: clause.id,
      party: party && isGrounded(party, contract) ? party : null,
      action,
      deadline: due,
      trigger: relative ?? (trigger && overlap(trigger, contractStems) >= 0.6 ? trigger : null),
      condition: condition && overlap(condition, contractStems) >= 0.6 ? condition : null,
      payment,
      penalty: penalty && overlap(penalty, contractStems) >= 0.6 ? penalty : null,
      status,
    });
    if (unworded || overlap(action, clauseStems) === 1 && action.length > clause.text.length * 0.8) quoted.add(out[out.length - 1]);
  }
  return withoutRestatements(out, quoted);
}

/**
 * The model sometimes lists one duty twice: as a bare payment with no one named, or as the whole clause quoted
 * back. Such an entry is dropped when the same clause, date and amount already carry that duty.
 */
function withoutRestatements(all: Obligation[], quoted: Set<Obligation>): Obligation[] {
  const seen = new Map(all.map((o) => [o, [...words(o.action.replace(/payments?|amount|fee|usd|eur|gbp|ngn|[\d,.$€£₦]+/gi, " "))]]));
  const substance = (o: Obligation) => seen.get(o)!;
  const bare = (o: Obligation) => quoted.has(o) || (o.party === null && substance(o).length === 0);
  const reworded = (a: Obligation, b: Obligation) => {
    const [few, many] = [substance(a), substance(b)].sort((x, y) => x.length - y.length);
    return few.length > 0 && few.every((w) => many.includes(w));
  };
  const same = (a: Obligation, b: Obligation) => a.clause === b.clause && a.deadline === b.deadline && a.payment === b.payment;
  const kept: Obligation[] = [];
  for (const o of all.filter((o) => !bare(o))) {
    if (!kept.some((p) => same(p, o) && p.party === o.party && reworded(p, o))) kept.push(o);
  }
  for (const o of all.filter(bare).sort((a, b) => Number(a.party === null) - Number(b.party === null))) {
    if (!kept.some((p) => same(p, o) && (o.party === null || o.party === p.party))) kept.push(o);
  }
  return all.filter((o) => kept.includes(o));
}

export type Verdict = "Compliant" | "Partially compliant" | "Non-compliant" | "Unclear";

export function verdictFor(obligations: Obligation[]): Verdict {
  if (!obligations.length) return "Unclear";
  const count = (s: Status) => obligations.filter((o) => o.status === s).length;
  // Done after the deadline is not compliance, so a late duty counts against the contract like an overdue one.
  if (count("overdue") || count("met late")) return count("met") ? "Partially compliant" : "Non-compliant";
  if (count("met") === obligations.length) return "Compliant";
  if (count("met") && !count("past due date, performance not stated") && !count("open")) return "Compliant";
  return "Unclear";
}

const EXPECTED: [name: string, present: RegExp][] = [
  ["governing law", /governing law|governed by|laws of/i],
  ["termination", /terminat/i],
  ["limitation of liability", /limitation of liability|liability (?:is |shall be )?(?:limited|capped)|aggregate liability|liability cap/i],
  ["confidentiality", /confidential|non-disclosure/i],
  ["dispute resolution", /dispute|arbitrat|jurisdiction|courts? of/i],
  ["payment terms", /\bpay(?:s|ment|able)?\b|invoice|\bfees?\b|price/i],
  ["intellectual property", /intellectual property|\bIP\b|copyright|ownership of/i],
  ["indemnity", /indemnif|indemnit|hold harmless/i],
  ["force majeure", /force majeure|beyond (?:its|their) reasonable control/i],
];

export const missingClauses = (contract: string) => EXPECTED.filter(([, re]) => !re.test(contract)).map(([name]) => name);

const RISKS: [risk: string, re: RegExp][] = [
  ["unlimited liability", /unlimited liability|liability (?:is |shall be )?unlimited|without limit(?:ation)? of liability|\b(?:indemnif\w*|liable)\b[^.]{0,80}\bwithout (?:any )?(?:limit|cap)\b/i],
  ["automatic renewal", /auto(?:matic(?:ally)?)?[- ]renew|renews?(?:\s+\w+){0,2}\s+automatically/i],
  ["one party can change or end the terms alone", /(?:sole|absolute) discretion|at any time without (?:notice|cause)|may (?:amend|modify|change)[^.]{0,40}without/i],
  ["penalty or liquidated damages", /liquidated damages|penalt(?:y|ies)|late fee/i],
  ["non-refundable payment", /non-?\s?refundable/i],
  ["perpetual or irrevocable grant", /perpetual|irrevocabl/i],
  ["broad waiver", /waives? (?:all|any)/i],
];

export interface CitedClause {
  location: string;
  text: string;
  flags: string[];
}

export function citeClauses(clauses: Clause[], obligations: Obligation[]): CitedClause[] {
  return clauses
    .map((c) => {
      const flags = RISKS.filter(([, re]) => re.test(c.text)).map(([risk]) => risk);
      return { location: `clause ${c.label} (characters ${c.start}-${c.end})`, text: c.text.slice(0, 600), flags, used: flags.length > 0 || obligations.some((o) => o.clause === c.id) };
    })
    .filter((c) => c.used)
    .slice(0, 40)
    .map(({ used, ...c }) => c);
}

export function obligationLine(o: Obligation, clauses: Clause[]): string {
  const label = clauses.find((c) => c.id === o.clause)?.label ?? o.clause;
  return [
    `${o.party ?? "Party not stated"}: ${o.action.replace(/\s+/g, " ").replace(/[.;]+$/, "")}`,
    o.deadline ? `due ${o.deadline}` : o.trigger ? `timing: ${o.trigger}` : "no date stated",
    o.payment ? `payment ${o.payment}` : null,
    o.condition ? `condition: ${o.condition}` : null,
    o.penalty ? `penalty: ${o.penalty}` : null,
    o.status.toUpperCase(),
    `clause ${label}`,
  ].filter(Boolean).join("; ");
}

/** Built from the structured findings only, so it cannot say more than they do. */
export function summarise(verdict: Verdict, obligations: Obligation[], clauses: Clause[], missing: string[], asOf: string): string {
  if (!obligations.length) return `Unclear: no obligations were identified in the text. Not found: ${missing.slice(0, 4).join(", ") || "nothing on the checklist"}.`;
  const overdue = obligations.filter((o) => o.status === "overdue");
  const counts = ["overdue", "met late", "met", "not yet due", "open", "past due date, performance not stated"]
    .map((s) => [s, obligations.filter((o) => o.status === s).length] as const)
    .filter(([, n]) => n)
    .map(([s, n]) => `${n} ${s}`)
    .join(", ");
  const first = overdue[0];
  const label = first && (clauses.find((c) => c.id === first.clause)?.label ?? first.clause);
  return `${verdict} as of ${asOf}: ${obligations.length} obligation${obligations.length > 1 ? "s" : ""} (${counts}).` +
    (first ? ` Overdue: clause ${label}, ${first.action.replace(/\s+/g, " ").replace(/[.;]+$/, "").slice(0, 120)}${first.deadline ? `, due ${first.deadline}` : ""}.` : "") +
    (missing.length ? ` Not found: ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? ` and ${missing.length - 3} more` : ""}.` : "");
}
