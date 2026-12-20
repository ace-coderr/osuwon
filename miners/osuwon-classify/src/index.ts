import { invalidInput, tooLarge } from "../../../packages/core/src/errors.ts";
import { estimateTokens } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, looksLikeInjection, MODELS, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { decide, lexicalScores, parseCategories, readVote, type Vote } from "./logic.ts";

export interface Env extends CoreEnv {
  AI: Ai;
}

// These keep the dearest request near 150 neurons: two readings of the longest text, three only of a short one.
const MAX_CHARS = 6_000;
const MAX_TOKENS = 1_750;
const THIRD_READING_TOKENS = 1_000;

const TASK =
  "You put one text into exactly one of the listed categories. The user message holds the text and the numbered categories. " +
  'Return {"number":<the category number>,"category":<its label, copied exactly>,"reason":<one short sentence naming what in the text decides it>,"confidence":<0 to 1>}.';

export const miner = createMiner<Env>({
  miner: "osuwon-classify",
  version: "1.0.0",
  intent: "TEXT_CLASSIFICATION_GENERAL",
  path: "/classify",
  maxBodyBytes: 40_000,
  perMinute: 20,
  deadlineMs: 40_000,
  health: () => ({ models: MODELS.map((m) => m.id), max_text_chars: MAX_CHARS }),
  async answer(params, env) {
    const text = requireText(params, "text", MAX_CHARS);
    const categories = parseCategories(requireText(params, "categories", 1_000));
    if (categories.length < 2) throw invalidInput("categories must list at least two different labels, separated by commas");

    const size = estimateTokens(text) + estimateTokens(categories.join("\n"));
    if (size > MAX_TOKENS) throw tooLarge("text and categories are too long to classify in one request; send a shorter text");

    const models = new Set<string>();
    const ask = async (shown: string[]): Promise<Vote> => {
      const { value, model } = await askJson(env.AI, {
        task: TASK,
        data: { text, categories: shown.map((c, i) => `${i + 1}. ${c}`).join("\n") },
        maxTokens: 120,
        timeoutMs: 12_000,
        check: (v) => readVote(v, shown, categories),
      });
      models.add(model);
      return value;
    };

    // Two readings with the list in opposite order, so position cannot decide; a third only if they differ.
    const started = Date.now();
    const settled = await Promise.allSettled([ask(categories), ask([...categories].reverse())]);
    const votes = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
    if (!votes.length) throw (settled[0] as PromiseRejectedResult).reason;
    // Skipped when the first two were slow: two readings that disagree still give an answer, at low confidence.
    if (votes.length === 2 && votes[0].index !== votes[1].index && size <= THIRD_READING_TOKENS && Date.now() - started < 12_000) {
      const half = Math.ceil(categories.length / 2);
      await ask([...categories.slice(half), ...categories.slice(0, half)]).then((v) => votes.push(v), () => {});
    }
    const { index, confidence, reason } = decide(votes, lexicalScores(text, categories));

    const sources: Source[] = [...models].map((id) => ({ name: id, licence: MODELS.find((m) => m.id === id)!.licence, note: "Cloudflare Workers AI" }));
    const limits = [
      "The category is always one of the labels sent, even if none fits well; a low confidence says so.",
      "Confidence reflects agreement between independent readings, not a probability from the model.",
    ];
    if (looksLikeInjection(text)) limits.push("The text contains instruction-like wording. It was classified as data and not followed.");

    return {
      inputs: { text, categories: params.categories.trim() },
      sources,
      method: `${votes.length} readings with the category order changed, plus a word-evidence check.`,
      result: { category: categories[index], reason: reason || `The text fits "${categories[index]}" best among the labels given.`, confidence },
      limits,
    };
  },
});

export default miner;
