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

export type Status = "met" | "overdue" | "not yet due" | "past due date, performance not stated" | "open";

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
/** Share of the words of `a` that also occur in `b`, comparing stems. */
function overlap(a: string, b: string): number {
  const stems = (s: string) => [...words(s)].map((w) => w.slice(0, 5));
  const target = new Set(stems(b));
  const mine = stems(a);
  return mine.length ? mine.filter((w) => target.has(w)).length / mine.length : 0;
}

const RELATIVE = /\b(?:within|no later than|not later than)\s+(?:\w+(?:\s*\(\d+\))?)\s+(?:business |calendar |working )?(?:day|week|month|year)s?(?:\s+(?:of|after|from|following)\s+[^.,;]{3,60})?|\bnet\s+\d{1,3}\b|\b(?:upon|on|after)\s+(?:signature|signing|execution|delivery|acceptance|receipt of [^.,;]{3,40})/i;

/**
 * Turn the model's reading into obligations that are anchored in the text: every one points at a real clause,
 * dates and money come from that clause by rule, and anything not found in the contract is dropped.
 */
export function groundObligations(raw: RawObligation[], clauses: Clause[], contract: string, asOf: string): Obligation[] {
  const nothing = NOTHING_DELIVERED.test(contract);
  const out: Obligation[] = [];
  const quoted = new Set<Obligation>();
  for (const item of raw.slice(0, 60)) {
    const clause = clauses.find((c) => c.id === Number(item.clause));
    let action = str(item.action);
    if (!clause || !action) continue;
    const unworded = overlap(action, clause.text) < 0.4;
    if (unworded) action = clause.text.slice(0, 300);
    const date: FoundDate | undefined = findDates(clause.text)[0];
    const relative = RELATIVE.exec(clause.text)?.[0] ?? null;
    const party = str(item.party);
    const trigger = str(item.trigger);
    const condition = str(item.condition);
    const penalty = str(item.penalty);
    const evidence = str(item.evidence);
    let performed: "yes" | "no" | "unknown" = "unknown";
    if (nothing) performed = "no";
    else if (evidence && isGrounded(evidence, contract) && (item.performed === "yes" || item.performed === "no")) performed = item.performed;

    const due = date?.iso ?? null;
    const status: Status =
      performed === "yes" ? "met"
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
      trigger: relative ?? (trigger && overlap(trigger, contract) >= 0.6 ? trigger : null),
      condition: condition && overlap(condition, contract) >= 0.6 ? condition : null,
      payment: findMoney(clause.text)[0] ?? null,
      penalty: penalty && overlap(penalty, contract) >= 0.6 ? penalty : null,
      status,
    });
    if (unworded || overlap(action, clause.text) === 1 && action.length > clause.text.length * 0.8) quoted.add(out[out.length - 1]);
  }
  return withoutRestatements(out, quoted);
}

/**
 * The model sometimes lists one duty twice: as a bare payment with no one named, or as the whole clause quoted
 * back. Such an entry is dropped when the same clause, date and amount already carry that duty.
 */
function withoutRestatements(all: Obligation[], quoted: Set<Obligation>): Obligation[] {
  const substance = (o: Obligation) => [...words(o.action.replace(/payments?|amount|fee|usd|eur|gbp|ngn|[\d,.$€£₦]+/gi, " "))];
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
  if (count("overdue")) return count("met") ? "Partially compliant" : "Non-compliant";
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
  ["unlimited liability", /unlimited liability|liability (?:is |shall be )?unlimited|without limit(?:ation)? of liability/i],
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
  const counts = ["overdue", "met", "not yet due", "open", "past due date, performance not stated"]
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
