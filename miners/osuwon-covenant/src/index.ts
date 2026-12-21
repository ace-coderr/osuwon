import { invalidInput, linkUnreadable, tooLarge, upstreamError } from "../../../packages/core/src/errors.ts";
import { estimateTokens } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, looksLikeInjection, MODELS, parseJsonObject, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { wikiApiUrl, wikiArticle } from "../../../packages/core/src/wiki.ts";
import { DOCUMENT_HOSTS, htmlToText, soleUrl } from "../../../packages/core/src/text.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import {
  asOfDate, assessRisk, citeClauses, groundObligations, leadInLength, missingClauses, obligationSentence, proseSummary, readByRule, splitClauses, verdictFor,
  type Clause, type RawObligation,
} from "./logic.ts";

export interface Env extends CoreEnv {
  AI: Ai;
  FETCHER?: Fetcher;
  NOW?: () => Date;
}

// These three keep the dearest request near 150 neurons: one model call, with the fallback, at most.
const MAX_CHARS = 6_000;
const MAX_TOKENS = 1_850;
const REPLY_TOKENS = 1_200;
/** More duties than this would not fit in that reply. */
const MODEL_DUTIES = 10;

const TASK =
  "You read contract text and list the obligations in it. The user message holds numbered clauses. " +
  'Return {"obligations":[{"clause":<clause number>,"party":<who must act, as named in the text>,"action":<what they must do, in the text\'s words>,' +
  '"trigger":<event or timing that starts it, or null>,"condition":<condition that must hold, or null>,"penalty":<stated consequence of failure, or null>,' +
  '"performed":<"yes", "no" or "unknown" from what the text says has happened>,"evidence":<exact words from the text showing that, or null>}]}. ' +
  "A later sentence reporting what happened (that something was done, delivered or paid, or was not) settles \"performed\" for the duty it is about. " +
  "One entry per duty. Include payment duties. Do not invent duties, parties or facts.";

export const miner = createMiner<Env>({
  miner: "osuwon-covenant",
  version: "1.0.0",
  intent: "CONTRACT_OBLIGATION_AUDIT_GENERAL",
  path: "/audit",
  maxBodyBytes: 64_000,
  perMinute: 20,
  deadlineMs: 55_000,
  health: () => ({ models: MODELS.map((m) => m.id), max_contract_chars: MAX_CHARS }),
  async answer(params, env) {
    let contract = requireText(params, "contract", MAX_CHARS);
    const sources: Source[] = [];
    const link = soleUrl(contract);
    if (link) {
      const api = wikiApiUrl(link);
      const page = await safeFetch(api ?? link, { allow: DOCUMENT_HOSTS, timeoutMs: 8000, maxBytes: api ? 30_000 : 120_000, truncate: true, fetcher: env.FETCHER, headers: { "user-agent": "osuwon-covenant/1.0" } });
      if (page.status !== 200) throw (page.status < 500 ? linkUnreadable : upstreamError)(`the link answered ${page.status}`);
      if (page.truncated) throw linkUnreadable("the page is too large to audit whole; send the contract text instead");
      const text = api ? wikiArticle(page.text).text : /html/i.test(page.contentType) ? htmlToText(page.text).text : page.text.trim();
      if (!text) throw linkUnreadable("the link holds no readable text");
      contract = requireText({ contract: text }, "contract", MAX_CHARS);
      sources.push({ name: "caller's link", url: api ? link : page.url, date: page.date, licence: "content belongs to its publisher" });
    }
    if (contract.split(/\s+/).length < 4) throw invalidInput("contract must be contract text or an allowed link");

    // A question or instruction in front of the clause is not part of the contract: it is left out of the clauses, but positions still count from the start of the text sent.
    const lead = leadInLength(contract);
    const body = contract.slice(lead);
    const clauses = splitClauses(body).map((c) => ({ ...c, start: c.start + lead, end: c.end + lead }));
    const now = env.NOW?.() ?? new Date();
    const asOf = asOfDate(contract, now);
    // A contract with more duties than one reply holds is read by rule, which also costs nothing.
    let value: RawObligation[] = readByRule(clauses);
    let model: string | null = null;
    if (value.length <= MODEL_DUTIES) {
      const numbered = clauses.map((c: Clause) => `[${c.id}] ${c.text}`).join("\n");
      if (estimateTokens(numbered) > MAX_TOKENS) throw tooLarge("contract is too dense to audit in one request; send fewer clauses at a time");
      ({ value, model } = await askJson(env.AI, {
        task: TASK,
        data: { clauses: numbered },
        maxTokens: REPLY_TOKENS,
        timeoutMs: 25_000,
        check: (v) => (Array.isArray(v.obligations) ? (v.obligations as RawObligation[]) : null),
        // A reply cut off at the token limit still holds its earlier entries.
        salvage: (text) => {
          const found: RawObligation[] = [];
          for (let at = text.indexOf("{", text.indexOf('"obligations"') + 1); at > 0 && found.length < 20; at = text.indexOf("{", at + 1)) {
            const entry = parseJsonObject(text.slice(at));
            if (entry) found.push(entry as unknown as RawObligation);
          }
          return found.length ? found : null;
        },
      }));
    }
    const obligations = groundObligations(value, clauses, body, asOf.iso);
    const verdict = verdictFor(obligations);
    const missing = missingClauses(body);
    const risk = assessRisk(clauses);
    const cited = citeClauses(clauses, obligations);
    if (model) sources.push({ name: model, licence: MODELS.find((m) => m.id === model)!.licence, note: "Cloudflare Workers AI; reads obligations only" });

    const limits = [
      "Reads only the text sent. It is not legal advice.",
      "A missing-clause entry means a keyword checklist found no such wording; it may not be needed for this contract.",
      asOf.stated ? `Dates are judged against ${asOf.iso}, the date stated in the text.` : `Dates are judged against ${asOf.iso} (UTC today).`,
    ];
    if (!model) limits.push('There are too many duties here for the language model, so they were read by rule from "shall", "must" and "will" sentences.');
    if (looksLikeInjection(contract)) limits.push("The text contains instruction-like wording. It was analysed as data and not followed.");

    return {
      inputs: { contract: params.contract.trim() },
      sources,
      method: "Clauses split by rule; obligations read by a language model (by rule where there are too many for one reply); dates, amounts, status, verdict and summary computed by rule and checked against the text.",
      result: {
        verdict,
        obligations: obligations.map(obligationSentence),
        // Verbatim wording only. Where each quotation sits and what it exposes are in clause_locations and risks.
        clauses: cited.map((c) => c.text),
        summary: proseSummary(verdict, obligations, clauses, risk, asOf.iso),
        risk: { level: risk.level, reasons: risk.reasons },
        clause_locations: cited.map((c) => ({ location: c.location, flags: c.flags })),
        obligation_details: obligations,
        missing_clauses: missing,
        risks: cited.filter((c) => c.flags.length).map((c) => ({ location: c.location, flags: c.flags })),
        as_of: asOf.iso,
      },
      limits,
    };
  },
});

export default miner;
