import { askJson, MISTRAL, parseJsonObject, type Ai } from "../../../packages/core/src/llm.ts";
import { grounded } from "./claims.ts";
import { cannotBeOpen, reasonFor, statedKinds } from "./stated.ts";
import type { Clause, Pair } from "./logic.ts";

/*
 * The risk level is a language model's judgement against a short, general checklist. Every risk it names must quote the words
 * behind it; a quotation that is not in the text is dropped, and so is one that does not state a risk (stated.ts). "low" is
 * only ever said when the model was asked and no risk it named is left to stand. The model's reason is then held to the
 * contract's own words (claims.ts).
 */
export const RISK_TASK =
  "Judge whether the contract has terms that expose a party. Checklist: " +
  "liability (no maximum, or a maximum with exceptions); " +
  "indemnity; " +
  "termination (one side alone can end or change the deal, or one side cannot leave); " +
  "renewal (it continues or renews by itself); " +
  "payment (charges or interest for paying late, money not returned or held back); " +
  "restrictions (bans on competing, soliciting or dealing with others, rights given for ever, rights or claims given up); " +
  "one-sided duties (answering for other people, or bearing loss whoever caused it). " +
  "Not risks: a party's ordinary duty to do its own work or to attend, pay, deliver, return, destroy, keep private or tell someone, with its price and date; paying in parts or in advance; " +
  "a duty that has been missed; a liability with a fixed maximum and no exception; a right both sides share equally. " +
  "Judge what the words themselves impose, not what might follow if a duty were broken. " +
  'Return {"risks":[{"quote":<words copied exactly from the contract>,"level":<"unlimited" if a party can have to pay with no maximum, else "high"; where a limit does not apply to some cases, those cases have no maximum, so "unlimited">,"why":<the exposure in at most 12 words>}]}; ' +
  'return {"risks":[]} if there is none.';

/*
 * Asked in the same call, and only when the text reports what happened: which words report on which duty. The answer is a
 * pair of quotations and nothing else; the code checks them and does every date and status itself.
 */
export const SEEN_TASK =
  ' The contract also reports what happened. In the same object, after "risks", add ' +
  '"seen":[{"report":<the words, copied exactly, that say one thing was done or not done>,"duty":<the words, copied exactly, of the duty it reports on>}]: ' +
  "one entry for each duty reported on, nothing for a report about no duty.";

export type Level = "low" | "high" | "unlimited" | "not assessed";

export interface Finding {
  quote: string;
  why: string;
  level: "high" | "unlimited";
  /** The clause the quotation is in, when it lies within one. */
  clause?: number;
}

export interface Risk {
  level: Level;
  reasons: string[];
  findings: Finding[];
  /** Set when the model named a risk whose quoted words do not state one, and nothing else was found. */
  unstated?: boolean;
}

export const notAssessed = (): Risk => ({ level: "not assessed", reasons: [], findings: [] });

/** Text as compared for a quotation: case, spacing and the shape of quotation marks do not matter. */
const flat = (s: string) => s.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();

/** "Licensee can pay with no maximum", the level's definition handed back as a reason: said as a statement about the liability. */
const UNCAPPED =
  /^([^,;:]{1,40}?)\s+(?:(?:can|could|may|might|will|would|must)\s+)?(?:(?:have|has|need|needs)\s+to\s+)?(?:pays?|owes?|be liable|is liable|are liable|be made to pay)\s+(?:with no|without(?: any| a)?)\s+(?:maximum|limit|cap)\b(?: at all)?/i;

export function plainWhy(why: string, contract: string): string {
  const m = UNCAPPED.exec(why);
  const name = m?.[1].replace(/^the\s+/i, "") ?? "";
  if (!m || name.split(/\s+/).length > 3) return why;
  // Written as the contract writes the party: "the Licensee", or a bare name such as "Acme".
  const inText = new RegExp(`\\bthe\\s+(${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})\\b`, "i").exec(contract)?.[1];
  const who = inText || name !== m[1] ? `The ${inText ?? name}` : name.charAt(0).toUpperCase() + name.slice(1);
  return `${who}${who.endsWith("s") ? "'" : "'s"} liability has no maximum${why.slice(m[0].length)}`;
}

/** The sentence of the contract that holds these words, or the words themselves when they run across sentences. */
const sentenceOf = (contract: string, wanted: string, quote: string) => contract.split(/(?<=[.;!?])\s+(?=[A-Z("\d])/).find((s) => flat(s).includes(wanted)) ?? quote;

/** A quotation with its middle left out ("pay EUR 900... within 30 days") stands for the one sentence holding all its parts. */
function joined(quote: string, contract: string): string {
  const parts = quote.split(/\s*(?:\.{3}|…)\s*/).map(flat).filter(Boolean);
  if (parts.length < 2) return quote;
  const sentence = contract.split(/(?<=[.;!?])\s+(?=[A-Z("\d])/).find((s) => parts.every((p) => flat(s).includes(p)));
  return sentence ? sentence.replace(/^\s*(?:\d+(?:\.\d+)*[.)]\s+)?|[\s.;]+$/g, "") : quote;
}

/** Turn the model's list into a judgement. `reply` is null when the model gave no usable list. */
export function judge(reply: unknown[] | null, clauses: Clause[], contract: string): Risk {
  if (!reply) return notAssessed();
  const whole = flat(contract);
  const findings: Finding[] = [];
  let unstated = 0;
  for (const item of reply.slice(0, 20)) {
    const e = item as { quote?: unknown; why?: unknown; level?: unknown };
    if (typeof e?.quote !== "string") continue;
    const quote = joined(e.quote.replace(/^[\s"'“”‘’.…]+|[\s"'“”‘’.…;:,]+$/g, ""), contract).slice(0, 300);
    const wanted = flat(quote);
    // A word or two is in almost any contract, so it shows nothing.
    if (wanted.split(" ").length < 3 || !whole.includes(wanted) || findings.some((f) => flat(f.quote) === wanted)) continue;
    const why = typeof e.why === "string" ? e.why.replace(/\s+/g, " ").replace(/[.;\s]+$/, "").trim().slice(0, 120) : "";
    // The words quoted must state the risk. A quotation cut short of it is widened to its sentence, so what is shown says it.
    const sentence = sentenceOf(contract, wanted, quote);
    const reason = why ? plainWhy(why, contract) : "";
    let shown = quote;
    let kinds = statedKinds(shown, sentence);
    let said = reasonFor(reason, kinds);
    if (said === null && sentence.length <= 300) {
      shown = sentence.replace(/^\s*(?:\d+(?:\.\d+)*[.)]\s+)?|[\s.;]+$/g, "");
      kinds = statedKinds(shown, sentence);
      said = reasonFor(reason, kinds);
    }
    if (said === null) {
      unstated++;
      continue;
    }
    if (findings.some((f) => flat(f.quote) === flat(shown))) continue;
    const level = e.level === "unlimited" && !cannotBeOpen(shown, sentence, reason) ? "unlimited" : "high";
    findings.push({ quote: shown, why: said ? grounded(said, shown, contract) : "a term that exposes one side", level, clause: clauses.find((c) => flat(c.text).includes(wanted))?.id });
  }
  // The model named risks but none of them could be found in the text: that is no ground for saying "low" either.
  // A quotation that is in the text and states no risk does count: it was read, and there is no such risk there.
  if (!findings.length && unstated) return { level: "low", reasons: [], findings: [], unstated: true };
  if (!findings.length) return reply.length ? notAssessed() : { level: "low", reasons: [], findings: [] };
  return {
    level: findings.some((f) => f.level === "unlimited") ? "unlimited" : "high",
    reasons: findings.map((f) => `${f.why}: “${f.quote}”`),
    findings,
  };
}

export const riskSentence = (risk: Risk): string => {
  // Mid-sentence, so the first letter is lowered, except on a name ("Acme's").
  const whys = [...new Set(risk.findings.map((f) => (/^[A-Z][\w&-]*'s? /.test(f.why) ? f.why : f.why.charAt(0).toLowerCase() + f.why.slice(1))))].slice(0, 3);
  // A reason added by rule (orders aimed at an AI reader) has no quotation and is said as it stands.
  const all = [...whys, ...risk.reasons.filter((r) => !r.includes(": “"))].join("; ");
  if (risk.level === "not assessed") return "Risk: not assessed.";
  if (risk.level === "low") return risk.unstated ? "Risk: low; the words an AI model pointed to state no one-sided or uncapped term." : "Risk: low; an AI model checked the text and found no one-sided or uncapped term.";
  // "Open-ended" is said only where the contract itself says there is no limit, not where it merely states none.
  const open = risk.findings.some((f) => f.level === "unlimited" && /\bno maximum\b|\bunlimited\b|\buncapped\b/i.test(f.why));
  return risk.level === "unlimited" ? `Risk: unlimited; ${all}${open ? ", so the exposure is open-ended" : ""}.` : `Risk: high; ${all}.`;
};

/** Ask the model. Any failure, an unusable reply included, gives "not assessed". */
export async function assessRisk(ai: Ai, contract: string, clauses: Clause[], reports = 0): Promise<{ risk: Risk; model: string | null; seen: Pair[] }> {
  type Reply = { risks: unknown[]; seen: unknown[] };
  try {
    const { value, model } = await askJson<Reply>(ai, {
      task: reports ? RISK_TASK + SEEN_TASK : RISK_TASK,
      data: { contract },
      maxTokens: 350 + 60 * Math.min(reports, 8),
      timeoutMs: 25_000,
      // Only the model this was measured with: no smaller model and no backup provider.
      models: [MISTRAL],
      check: (v) => (Array.isArray(v.risks) ? { risks: v.risks, seen: Array.isArray(v.seen) ? v.seen : [] } : null),
      // A reply cut off at the token limit still holds its earlier entries; with none, it is unusable.
      salvage: (text) => {
        const found: unknown[] = [];
        for (let at = text.indexOf("{", text.search(/"risks"/) + 1); at > 0 && found.length < 20; at = text.indexOf("{", at + 1)) {
          const entry = parseJsonObject(text.slice(at));
          if (entry) found.push(entry);
        }
        const risks = found.filter((e) => typeof (e as { quote?: unknown }).quote === "string");
        // An empty list that was written out stands, even when the reply was cut off after it.
        return risks.length || /"risks"\s*:\s*\[\s*\]/.test(text) ? { risks, seen: found.filter(isPair) } : null;
      },
    });
    return { risk: judge(value.risks, clauses, contract), model, seen: value.seen.filter(isPair) };
  } catch (error) {
    console.warn("covenant: risk not assessed", (error as Error)?.message);
    return { risk: notAssessed(), model: null, seen: [] };
  }
}

const isPair = (e: unknown): e is Pair => typeof (e as Pair)?.duty === "string" && typeof (e as Pair)?.report === "string";
