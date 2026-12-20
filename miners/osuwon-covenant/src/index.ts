import { invalidInput, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, looksLikeInjection, MODELS, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { DOCUMENT_HOSTS, htmlToText, soleUrl } from "../../../packages/core/src/text.ts";
import { createMiner, type RateLimiter } from "../../../packages/core/src/worker.ts";
import {
  asOfDate, citeClauses, groundObligations, missingClauses, obligationLine, splitClauses, summarise, verdictFor,
  type Clause, type RawObligation,
} from "./logic.ts";

export interface Env {
  AI: Ai;
  RATE_LIMITER?: RateLimiter;
  FETCHER?: Fetcher;
  NOW?: () => Date;
}

const MAX_CHARS = 12_000;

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
  perMinute: 30,
  health: () => ({ models: MODELS.map((m) => m.id), max_contract_chars: MAX_CHARS }),
  async answer(params, env) {
    let contract = requireText(params, "contract", MAX_CHARS);
    const sources: Source[] = [];
    const link = soleUrl(contract);
    if (link) {
      const page = await safeFetch(link, { allow: DOCUMENT_HOSTS, timeoutMs: 8000, maxBytes: 200_000, fetcher: env.FETCHER, headers: { "user-agent": "osuwon-covenant/1.0" } });
      if (page.status !== 200) throw upstreamError(`the link answered ${page.status}`);
      const text = /html/i.test(page.contentType) ? htmlToText(page.text).text : page.text.trim();
      contract = requireText({ contract: text }, "contract", MAX_CHARS);
      sources.push({ name: "caller's link", url: page.url, date: page.date, licence: "content belongs to its publisher" });
    }
    if (contract.split(/\s+/).length < 4) throw invalidInput("contract must be contract text or an allowed link");

    const clauses = splitClauses(contract);
    const now = env.NOW?.() ?? new Date();
    const asOf = asOfDate(contract, now);
    const numbered = clauses.map((c: Clause) => `[${c.id}] ${c.text}`).join("\n");
    const { value, model } = await askJson(env.AI, {
      task: TASK,
      data: { clauses: numbered },
      maxTokens: 1800,
      timeoutMs: 30_000,
      check: (v) => (Array.isArray(v.obligations) ? (v.obligations as RawObligation[]) : null),
    });

    const obligations = groundObligations(value, clauses, contract, asOf.iso);
    const verdict = verdictFor(obligations);
    const missing = missingClauses(contract);
    const cited = citeClauses(clauses, obligations);
    sources.push({ name: model, licence: MODELS.find((m) => m.id === model)!.licence, note: "Cloudflare Workers AI; reads obligations only" });

    const limits = [
      "Reads only the text sent. It is not legal advice.",
      "A missing-clause entry means a keyword checklist found no such wording; it may not be needed for this contract.",
      asOf.stated ? `Dates are judged against ${asOf.iso}, the date stated in the text.` : `Dates are judged against ${asOf.iso} (UTC today).`,
    ];
    if (looksLikeInjection(contract)) limits.push("The text contains instruction-like wording. It was analysed as data and not followed.");

    return {
      inputs: { contract: params.contract.trim() },
      sources,
      method: "Clauses split by rule; obligations read by a language model; dates, amounts, status, verdict and summary computed by rule and checked against the text.",
      result: {
        verdict,
        obligations: obligations.map((o) => obligationLine(o, clauses)),
        clauses: cited.map((c) => `${c.location}: "${c.text}"${c.flags.length ? ` [risk: ${c.flags.join("; ")}]` : ""}`),
        summary: summarise(verdict, obligations, clauses, missing, asOf.iso),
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
