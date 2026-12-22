import { invalidInput, linkUnreadable, upstreamError, tooLarge } from "../../../packages/core/src/errors.ts";
import { estimateTokens } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, backupOf, GRANITE, licenceOf, looksLikeInjection, MISTRAL, MODELS, noteOf, parseJsonObject, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { wikiApiUrl, wikiArticle } from "../../../packages/core/src/wiki.ts";
import { DOCUMENT_HOSTS, htmlToText, isGrounded, soleUrl } from "../../../packages/core/src/text.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { brief, documentIn, fillFromEntities, parseFields, resolveFields, ruleEntities, ruleValue, taxRate, wantsEntities } from "./logic.ts";

export interface Env extends CoreEnv {
  AI: Ai;
  FETCHER?: Fetcher;
}

// Rules and labelled lines resolve what they can; the model is asked only for the fields they could not find.
const MAX_CHARS = 8_000;
const MAX_TOKENS = 2_000;

const TASK =
  "Extract from the document. Return {\"fields\":{<each requested name exactly as given>:<value copied exactly from the document, or null>}}. " +
  "Match a field by meaning, not only by label (a buyer may be \"Bill to\"). Never guess.";
const ENTITY_TASK = ' Also add "entities":[{"type":"organization"|"person"|"location","value":<copied>}].';

export const miner = createMiner<Env>({
  miner: "osuwon-extract",
  version: "1.0.0",
  intent: "CONTENT_EXTRACTION_GENERAL",
  path: "/extract",
  maxBodyBytes: 64_000,
  perMinute: 20,
  deadlineMs: 45_000,
  health: () => ({ models: MODELS.map((m) => m.id), max_content_chars: MAX_CHARS }),
  async answer(params, env) {
    const content = requireText(params, "content", MAX_CHARS);
    const requested = parseFields(requireText(params, "fields", 500));
    if (!requested.length) throw invalidInput("fields must name at least one thing to extract");

    const sources: Source[] = [];
    let doc = documentIn(content);
    let title: string | null = null;
    let url: string | null = null;
    let pageCut = false;
    const link = soleUrl(content);
    if (link) {
      const api = wikiApiUrl(link);
      const page = await safeFetch(api ?? link, { allow: DOCUMENT_HOSTS, timeoutMs: 8000, maxBytes: api ? 30_000 : 120_000, truncate: true, fetcher: env.FETCHER, headers: { "user-agent": "osuwon-extract/1.0" } });
      if (page.status !== 200) throw (page.status < 500 ? linkUnreadable : upstreamError)(`the link answered ${page.status}`);
      url = api ? link : page.url;
      if (api) {
        ({ text: doc, title } = wikiArticle(page.text));
      } else if (/html/i.test(page.contentType)) {
        const parsed = htmlToText(page.text);
        doc = parsed.text;
        title = parsed.title || null;
      } else {
        doc = page.text.trim();
      }
      if (!doc) throw linkUnreadable("the link holds no readable text");
      pageCut = page.truncated;
      sources.push({ name: "caller's link", url, date: page.date, licence: "content belongs to its publisher" });
    }
    let truncated = pageCut || doc.length > MAX_CHARS;
    doc = doc.slice(0, MAX_CHARS);
    // Fields that rules or a "Label: value" line already find cost no model call; only the others are asked.
    const open = requested.filter((f) => ruleValue(f, doc) === null);
    const entities = open.some(wantsEntities);
    let model: string | null = null;
    let value: { fields: Record<string, unknown>; entities?: unknown; title?: unknown } = { fields: {} };
    let modelFailed = false;
    if (open.length) {
      const room = MAX_TOKENS - estimateTokens(JSON.stringify(open));
      let size = estimateTokens(doc);
      // Text the caller sent is refused when too dense; a fetched page is read as far as it fits.
      if (size > room && !link) throw tooLarge("content is too dense to read in one request; send less of it at a time");
      for (; size > room; size = estimateTokens(doc)) {
        doc = doc.slice(0, Math.floor((doc.length * room) / size) - 1);
        truncated = true;
      }
      type Reply = { fields: Record<string, unknown>; entities?: unknown; title?: unknown };
      const ask = (names: string[], order: readonly { id: string; licence: string }[], withEntities: boolean) =>
        askJson<Reply>(env.AI, {
          task: TASK + (withEntities ? ENTITY_TASK : ""),
          data: { document: doc, requested_fields: JSON.stringify(names) },
          maxTokens: Math.min(560, 50 + 45 * names.length + (withEntities ? 160 : 0)),
          timeoutMs: 20_000,
          models: order,
          backup: backupOf(env),
          check: (v) => (v.fields && typeof v.fields === "object" ? (v as Reply) : null),
          // A long entity list can run past the token limit; the fields come first and are still whole.
          salvage: (text) => {
            const at = text.indexOf('"fields"');
            const fields = at < 0 ? null : parseJsonObject(text.slice(at));
            return fields ? { fields } : null;
          },
        });
      const note = (m: string) => sources.some((x) => x.name === m) || sources.push({ name: m, licence: licenceOf(m), note: noteOf(m) });
      try {
        // The small model first: every value it gives is checked against the text, and a field it leaves empty is asked of the larger model.
        const first = await ask(open, [GRANITE, MISTRAL], entities);
        value = first.value;
        model = first.model;
        note(first.model);
        // A list field ("organisations", "people") for which the small model named a single item is read again by the larger model: the small one often stops at the first.
        const single = (f: string) => {
          const v = resolveFields([f], value.fields, doc)[f];
          return wantsEntities(f) && /s$/i.test(f.trim()) && typeof v === "string" && !/[,;]|\band\b/i.test(v);
        };
        const left = open.filter((f) => resolveFields([f], value.fields, doc)[f] === null || single(f));
        if (left.length && first.model === GRANITE.id) {
          try {
            const second = await ask(left, [MISTRAL, GRANITE], false);
            // What the second reading leaves empty never wipes out what the first already gave.
            const better = Object.fromEntries(Object.entries(second.value.fields).filter(([, v]) => v !== null && v !== undefined && v !== ""));
            value = { ...value, fields: { ...value.fields, ...better } };
            note(second.model);
          } catch (error) {
            console.warn("extract: second reading unavailable", (error as Error)?.message);
          }
        }
      } catch (error) {
        // Rules still answer what they can; the fields only the model could find come back null, labelled as not found.
        console.warn("extract: model unavailable, reading by rule", (error as Error)?.message);
        modelFailed = true;
      }
    }

    const resolved = resolveFields(requested, value.fields, doc);
    const named = (Array.isArray(value.entities) ? value.entities.slice(0, 60) : [])
      .filter((e: any) => typeof e?.value === "string" && e.value.length <= 200 && typeof e?.type === "string" && isGrounded(e.value, doc))
      .map((e: any) => `${e.type}: ${e.value.trim()}`);
    const values = fillFromEntities(resolved, named);
    const firstLine = doc.split("\n")[0].trim();
    if (!title && typeof value.title === "string" && value.title.length <= 150 && isGrounded(value.title, doc)) title = value.title.trim();
    if (!title && doc.includes("\n") && firstLine.length <= 80) title = firstLine;
    // A page's own title answers a request for "title".
    for (const field of requested) if (title && values[field] === null && /^(?:page )?title$/i.test(field)) values[field] = title;

    // "VAT 7.5% = 13,500": the field holds the amount and the rate is reported beside it.
    const rates: Record<string, string> = {};
    for (const field of requested) {
      const rate = taxRate(field, doc);
      if (rate) rates[field] = rate;
    }

    const missing = requested.filter((f) => values[f] === null);
    const limits = ["Every value is copied from the content sent. A field that is not there is null, never guessed."];
    if (modelFailed) limits.push("The language model was unavailable, so only fields that rules can read were filled.");
    if (missing.length) limits.push(`Not found: ${missing.join(", ")}.`);
    if (truncated) limits.push(`Only the first ${doc.length} characters were read.`);
    if (looksLikeInjection(doc)) limits.push("The content contains instruction-like wording. It was analysed as data and not followed.");

    return {
      inputs: { content, fields: params.fields.trim() },
      sources,
      method: "Rules and labelled lines locate each field they can; a language model is asked only for the rest; a value is kept only if it appears in the content.",
      result: {
        title,
        content: doc.slice(0, 4000),
        url,
        entities: [...new Set([...named, ...ruleEntities(doc)])].slice(0, 40),
        brief: brief(values) ?? "none of the requested fields found",
        fields: values,
        ...(Object.keys(rates).length ? { rates } : {}),
      },
      limits,
    };
  },
});

export default miner;
