import { invalidInput, linkUnreadable, tooLarge, upstreamError } from "../../../packages/core/src/errors.ts";
import { estimateTokens } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, backupOf, GRANITE, licenceOf, looksLikeInjection, MISTRAL, MODELS, noteOf, parseJsonObject, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { wikiApiUrl, wikiArticle } from "../../../packages/core/src/wiki.ts";
import { DOCUMENT_HOSTS, htmlToText, soleUrl } from "../../../packages/core/src/text.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import {
  asOfDate, blank, citeClauses, findInjected, groundObligations, INJECTED_FLAG, leadInLength, missingClauses, obligationSentence, missingFacts, proseSummary, readByRulesFirst, splitClauses, verdictFor, withoutRecord,
  type Clause, type RawObligation,
} from "./logic.ts";
import { factSentences } from "./facts.ts";
import { assessRisk } from "./risk.ts";

export interface Env extends CoreEnv {
  AI: Ai;
  FETCHER?: Fetcher;
  NOW?: () => Date;
}

// Rules read every "shall/must/will" duty. The model sees only clauses that word a duty some other way, a few hundred tokens at most.
const MAX_CHARS = 6_000;
const MAX_TOKENS = 1_200;
/** About 50 tokens of reply per clause asked, and never more than this. */
const REPLY_CAP = 450;

const TASK =
  'List the duties in the numbered clauses: {"o":[{"c":<clause number>,"p":<who must act, as named in the text>,"a":<what they must do, in the text\'s words>}]}. ' +
  "One entry per duty, payment duties included. Copy the text's words. Never invent.";

/** The compact reply, or an older long-form one with the same meaning. */
const asRaw = (e: any): RawObligation => ({ ...e, clause: e?.clause ?? e?.c, party: e?.party ?? e?.p, action: e?.action ?? e?.a });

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
    // Orders aimed at whatever reads the text are blanked before anything else reads it, and named under risks.
    const injected = findInjected(contract);
    const read = blank(contract, injected);
    const lead = leadInLength(read);
    const body = read.slice(lead);
    const clauses = splitClauses(body).map((c) => ({ ...c, start: c.start + lead, end: c.end + lead }));
    const now = env.NOW?.() ?? new Date();
    const asOf = asOfDate(read, now);
    // Rules first: a duty worded "shall", "must" or "will" is read by rule at no model cost. A language model is asked only about clauses that
    // word a duty some other way, and if it cannot answer (its allowance used up, an outage) those clauses are restated from the text.
    // The record of what happened is kept out of the reading: it says how duties went, and is not one.
    const terms = withoutRecord(clauses, body);
    const reading = readByRulesFirst(terms);
    // The risk judgement is its own model call, made alongside. Where the text reports what happened, the same call also
    // says which words report on which duty; the rules check that and do the dates and statuses.
    const judging = assessRisk(env.AI, body.trim(), clauses, factSentences(body).length);
    let value: RawObligation[] = [...reading.ruled];
    let model: string | null = null;
    let modelFailed = false;
    const sent: Clause[] = [];
    let used = 0;
    for (const c of reading.askable) {
      used += estimateTokens(c.text) + 6;
      if (used > MAX_TOKENS) break;
      sent.push(c);
    }
    if (sent.length) {
      try {
        const asked = await askJson(env.AI, {
          task: TASK,
          data: { clauses: sent.map((c) => `[${c.id}] ${c.text}`).join("\n") },
          maxTokens: Math.min(REPLY_CAP, 100 + 60 * sent.length),
          timeoutMs: 25_000,
          models: [GRANITE, MISTRAL],
          backup: backupOf(env),
          check: (v) => {
            const list = v.o ?? v.obligations;
            return Array.isArray(list) ? (list as unknown[]).map(asRaw) : null;
          },
          // A reply cut off at the token limit still holds its earlier entries.
          salvage: (text) => {
            const found: RawObligation[] = [];
            for (let at = text.indexOf("{", text.search(/"(?:o|obligations)"/) + 1); at > 0 && found.length < 20; at = text.indexOf("{", at + 1)) {
              const entry = parseJsonObject(text.slice(at));
              if (entry) found.push(asRaw(entry));
            }
            return found.length ? found : null;
          },
        });
        value.push(...asked.value);
        model = asked.model;
      } catch (error) {
        // The answer does not depend on the model: what it would have read is restated from the text instead.
        console.warn("covenant: model unavailable, reading by rule", (error as Error)?.message);
        modelFailed = true;
      }
    }
    // Clauses with substance that no duty was read from, by rule or by the model, stand for themselves.
    const named = new Set(value.map((o) => Number(o.clause)));
    value.push(...reading.restated(terms).filter((o) => !named.has(Number(o.clause))));
    const { risk, model: judge, seen } = await judging;
    const obligations = groundObligations(value, clauses, body, asOf.iso, seen);
    const verdict = verdictFor(obligations);
    const missing = missingClauses(terms.map((c) => c.text).join(" "));
    // Blanked wording inside a clause would otherwise show as a long gap in its quotation.
    const cited = citeClauses(clauses, obligations, risk).map((c) => ({ ...c, text: injected.length ? c.text.replace(/ {3,}/g, " ") : c.text }));
    const ignored = injected.map((s) => ({ location: `characters ${s.start}-${s.end}`, flags: [INJECTED_FLAG] }));
    if (ignored.length) {
      if (risk.level === "low") risk.level = "high";
      if (risk.level !== "not assessed") risk.reasons.push("the text carries wording that gives orders to an AI reader, which was ignored");
    }
    if (model) sources.push({ name: model, licence: licenceOf(model), note: `${noteOf(model)}; reads obligations` });
    if (judge) sources.push({ name: judge, licence: licenceOf(judge), note: `${noteOf(judge)}; judges risk${seen.length ? " and says which sentence reports on which duty" : ""}` });

    const limits = [
      "Reads only the text sent. It is not legal advice.",
      risk.level === "not assessed" ? "The risk was not assessed: that does not mean the text is safe." : "The risk level is an AI model's judgement against a short checklist, not legal review. A risk is kept only if the words quoted for it are in the text and state it.",
      "A missing-clause entry means a keyword checklist found no such wording; it may not be needed for this contract.",
      asOf.stated ? `Dates are judged against ${asOf.iso}, the date stated in the text.` : `Dates are judged against ${asOf.iso} (UTC today).`,
    ];
    if (!model) limits.push(modelFailed ? "The language model was unavailable, so clauses worded without shall, must or will are restated from the text." : 'Duties were read by rule from "shall", "must" and "will" sentences and the other clauses restated; no language model was needed for them.');
    if (ignored.length) limits.push(`Wording that gives orders to an AI reader (${ignored.map((i) => i.location).join(", ")}) was left out of the obligations and named under risks. It was not followed.`);
    else if (looksLikeInjection(contract)) limits.push("The text contains instruction-like wording. It was analysed as data and not followed.");

    return {
      inputs: { contract: params.contract.trim() },
      sources,
      method: "Clauses split by rule; duties read by rule, and by a small language model only for clauses that word a duty without shall, must or will; risk judged by a language model, each risk tied to a quotation checked against the text; sentences reporting what happened are matched to duties by rule and by the same model call that judges risk (left open where the two differ), and dates, amounts, status, verdict and summary computed by rule.",
      result: {
        verdict,
        obligations: obligations.map(obligationSentence),
        // Verbatim wording only. Where each quotation sits and what it exposes are in clause_locations and risks.
        clauses: cited.map((c) => c.text),
        summary: proseSummary(verdict, obligations, terms, risk, asOf.iso, clauses),
        ...(verdict === "Unclear" && { missing_facts: missingFacts(obligations).slice(0, 8) }),
        ...(risk.level !== "not assessed" && { risk: { level: risk.level, reasons: risk.reasons } }),
        clause_locations: cited.map((c) => ({ location: c.location, flags: c.flags })),
        obligation_details: obligations,
        missing_clauses: missing,
        risks: [...ignored, ...cited.filter((c) => c.flags.length).map((c) => ({ location: c.location, flags: c.flags }))],
        as_of: asOf.iso,
      },
      limits,
    };
  },
});

export default miner;
