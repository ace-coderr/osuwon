import { MinerError } from "./errors.ts";
import type { Ai } from "./llm.ts";

/**
 * A daily neuron budget shared by the model miners, counted in one D1 table. Cloudflare's free allowance is 10,000
 * neurons a UTC day, and it bills usage hours late, so our own counter is the source of truth (it matched Cloudflare's
 * figure to within 1 neuron on 20 December). Every caller but the Telegraph node (our own tests and tools, the public) is
 * refused once the day's total reaches PUBLIC_LIMIT, which keeps the rest for the node.
 */
export const DAY_LIMIT = 10_000;
export const PUBLIC_LIMIT = 2_000;

/** Neurons per million tokens, input and output (Workers AI pricing page). */
const PRICES: Record<string, [number, number]> = {
  "@cf/mistralai/mistral-small-3.1-24b-instruct": [31_876, 50_488],
  "@cf/ibm-granite/granite-4.0-h-micro": [1_542, 10_158],
};

export interface Db {
  prepare(sql: string): {
    bind(...values: unknown[]): { first(): Promise<Record<string, unknown> | null>; run(): Promise<unknown> };
  };
}

export const neurons = (model: string, tokensIn: number, tokensOut: number) => {
  const [input, output] = PRICES[model] ?? [31_876, 50_488];
  return (tokensIn * input + tokensOut * output) / 1_000_000;
};

/**
 * A token count that errs high for ordinary and number-heavy text: a word is a token per four letters, every
 * digit, symbol and non-Latin character is one, and so is a line break or a run of spaces. Random letter strings
 * can still run higher. A plain loop, because it runs on every request.
 */
export function estimateTokens(text: string): number {
  let count = 0;
  let letters = 0;
  let spaces = 0;
  for (let i = 0; i <= text.length; i++) {
    const c = i < text.length ? text.charCodeAt(i) : -1;
    const letter = (c | 32) >= 97 && (c | 32) <= 122 && c < 128;
    const space = c === 32 || (c >= 9 && c <= 13) || c === 160;
    if (!letter && letters) {
      count += Math.ceil(letters / 4);
      letters = 0;
    }
    if (!space && spaces) {
      if (spaces > 1 || text[i - 1] === "\n") count++;
      spaces = 0;
    }
    if (letter) letters++;
    else if (space) spaces++;
    else if (c >= 0) count++;
  }
  return count;
}

export const budgetReached = () =>
  new MinerError("daily_budget_reached", "today's free model allowance is used up for this caller; it resets at 00:00 UTC", 429, true);

const today = () => new Date().toISOString().slice(0, 10);

export async function usedToday(db: Db): Promise<number> {
  const row = await db.prepare("SELECT used FROM neurons WHERE day = ?1").bind(today()).first();
  return Math.round(Number(row?.used ?? 0));
}

/**
 * Takes the dearest the call could cost out of today's budget before making it, then corrects to what it did cost.
 * A call that fails or never returns stays counted, except one Cloudflare refuses with error 4006, which spent nothing. If the database cannot be reached the call goes ahead.
 */
export function budgeted(ai: Ai, db: Db, isNode: boolean): Ai {
  return {
    async run(model, inputs) {
      const messages = (inputs.messages ?? []) as { content: string }[];
      const reserve = neurons(model, messages.reduce((n, m) => n + estimateTokens(m.content) + 4, 0), Number(inputs.max_tokens ?? 0));
      const day = today();
      let counted = false;
      try {
        const row = await db
          .prepare("INSERT INTO neurons (day, used) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET used = used + ?2 WHERE used + ?2 <= ?3 RETURNING used")
          .bind(day, reserve, isNode ? DAY_LIMIT : PUBLIC_LIMIT)
          .first();
        if (!row) throw budgetReached();
        counted = true;
      } catch (error) {
        if (error instanceof MinerError) throw error;
        console.warn("budget database unavailable", (error as Error)?.message);
      }
      let reply: unknown;
      try {
        reply = await ai.run(model, inputs);
      } catch (error) {
        // Cloudflare refused the call because its free allowance is used up: nothing ran and nothing was spent, so the reserve goes back.
        // Any other failure (a timeout, an outage) may have used neurons and stays counted.
        if (counted && /daily free allocation|\b4006\b/i.test((error as Error)?.message ?? "")) {
          await db.prepare("UPDATE neurons SET used = MAX(used - ?2, 0) WHERE day = ?1").bind(day, reserve).run().catch(() => {});
        }
        throw error;
      }
      const usage = (reply as { usage?: { prompt_tokens?: number; completion_tokens?: number } })?.usage;
      if (counted && typeof usage?.prompt_tokens === "number" && typeof usage.completion_tokens === "number") {
        const spent = neurons(model, usage.prompt_tokens, usage.completion_tokens);
        await db.prepare("UPDATE neurons SET used = used + ?2 WHERE day = ?1").bind(day, spent - reserve).run().catch(() => {});
      }
      return reply;
    },
  };
}
