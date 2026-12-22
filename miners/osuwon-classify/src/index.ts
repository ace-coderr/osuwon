import { invalidInput, tooLarge } from "../../../packages/core/src/errors.ts";
import { estimateTokens } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { askJson, backupOf, GRANITE, licenceOf, looksLikeInjection, MISTRAL, noteOf, MODELS, type Ai } from "../../../packages/core/src/llm.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { decide, lexicalScores, parseCategories, readVote, withAlternative, type Vote } from "./logic.ts";

export interface Env extends CoreEnv {
  AI: Ai;
}

// Two readings by the small model, one by the larger only to settle a disagreement, and that only for a short text.
const MAX_CHARS = 6_000;
const MAX_TOKENS = 1_750;
const THIRD_READING_TOKENS = 1_000;

const TASK =
  'Put the text into exactly one numbered category. Return {"number":<category number>,"category":<its label, copied>,"reason":<one short sentence>,"confidence":<0 to 1>}.';

export const miner = createMiner<Env>({
  miner: "osuwon-classify",
  version: "1.0.0",
  intent: "TEXT_CLASSIFICATION_GENERAL",
  path: "/classify",
  maxBodyBytes: 40_000,
  perMinute: 20,
  deadlineMs: 40_000,
  logRefusals: ["text", "categories"],
  health: () => ({ models: MODELS.map((m) => m.id), max_text_chars: MAX_CHARS }),
  async answer(params, env) {
    const text = requireText(params, "text", MAX_CHARS);
    const given = parseCategories(requireText(params, "categories", 1_000));
    if (!given.length) throw invalidInput("categories holds no label");
    const categories = withAlternative(given);
    const alone = given.length === 1;

    const size = estimateTokens(text) + estimateTokens(categories.join("\n"));
    if (size > MAX_TOKENS) throw tooLarge("text and categories are too long to classify in one request; send a shorter text");

    const models = new Set<string>();
    const ask = async (shown: string[], order: readonly { id: string; licence: string }[]): Promise<Vote> => {
      const { value, model } = await askJson(env.AI, {
        task: TASK,
        data: { text, categories: shown.map((c, i) => `${i + 1}. ${c}`).join("\n") },
        maxTokens: 90,
        timeoutMs: 12_000,
        models: order,
        backup: backupOf(env),
        check: (v) => readVote(v, shown, categories),
      });
      models.add(model);
      return value;
    };

    // Two readings with the list in opposite order, so position cannot decide, by the small model (the larger one only if it fails);
    // a third, by the larger model, only if they differ.
    const started = Date.now();
    const small = [GRANITE, MISTRAL];
    const settled = await Promise.allSettled([ask(categories, small), ask([...categories].reverse(), small)]);
    const votes = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
    if (!votes.length) throw (settled[0] as PromiseRejectedResult).reason;
    // Skipped when the first two were slow: two readings that disagree still give an answer, at low confidence.
    if (votes.length === 2 && votes[0].index !== votes[1].index && size <= THIRD_READING_TOKENS && Date.now() - started < 12_000) {
      const half = Math.ceil(categories.length / 2);
      await ask([...categories.slice(half), ...categories.slice(0, half)], [MISTRAL, GRANITE]).then((v) => votes.push(v), () => {});
    }
    const { index, confidence, reason } = decide(votes, lexicalScores(text, categories));

    const sources: Source[] = [...models].map((id) => ({ name: id, licence: licenceOf(id), note: noteOf(id) }));
    const limits = [
      alone ? `Only one category was sent, so it was weighed against "${categories[1]}".` : "The category is always one of the labels sent, even if none fits well; a low confidence says so.",
      "Confidence reflects agreement between independent readings, not a probability from the model.",
    ];
    if (looksLikeInjection(text)) limits.push("The text contains instruction-like wording. It was classified as data and not followed.");

    return {
      inputs: { text, categories: params.categories.trim() },
      sources,
      method: `${votes.length} readings with the category order changed, plus a word-evidence check.`,
      result: {
        category: categories[index],
        reason: (alone ? `Only one category was given, so it was weighed against "${categories[1]}". ` : "") + (reason || `The text fits "${categories[index]}" best among the labels given.`),
        confidence,
      },
      limits,
    };
  },
});

export default miner;
