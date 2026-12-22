import { MinerError } from "./errors.ts";
import type { Ai } from "./llm.ts";

/**
 * A daily neuron budget shared by the model miners, counted in one D1 table. Cloudflare's free allowance is 10,000
 * neurons a UTC day, and it bills usage hours late, so our own counter is the source of truth (it matched Cloudflare's
 * figure to within 1 neuron on 20 December). The public (our own tests and tools included) has a share of that, with a
 * smaller one for each address inside it, and judges who send the reviewer key have a share of their own. The two shares
 * together leave the Telegraph node at least 6,000.
 */
export const DAY_LIMIT = 10_000;
export const PUBLIC_LIMIT = 2_000;
export const ADDRESS_LIMIT = 500;
export const REVIEWER_LIMIT = 2_000;

export type Caller = "node" | "reviewer" | { address: string };

/** The counters a call is taken from, narrowest first, each with its ceiling. The row named by the day alone is the total. */
function shares(day: string, caller: Caller): [row: string, limit: number][] {
  const total: [string, number] = [day, DAY_LIMIT];
  if (caller === "node") return [total];
  if (caller === "reviewer") return [[`${day}|reviewer`, REVIEWER_LIMIT], total];
  return [[`${day}|ip|${caller.address}`, ADDRESS_LIMIT], [`${day}|public`, PUBLIC_LIMIT], total];
}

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
 * Takes the dearest the call could cost out of each of the caller's counters before making it, then corrects to what it did cost.
 * A call that fails or never returns stays counted, except one Cloudflare refuses with error 4006, which spent nothing. If the database cannot be reached the call goes ahead.
 */
export function budgeted(ai: Ai, db: Db, caller: Caller): Ai {
  return {
    async run(model, inputs) {
      const messages = (inputs.messages ?? []) as { content: string }[];
      const reserve = neurons(model, messages.reduce((n, m) => n + estimateTokens(m.content) + 4, 0), Number(inputs.max_tokens ?? 0));
      const day = today();
      const taken: string[] = [];
      const adjust = async (by: number) => {
        for (const row of taken) await db.prepare("UPDATE neurons SET used = MAX(used + ?2, 0) WHERE day = ?1").bind(row, by).run().catch(() => {});
      };
      try {
        for (const [row, limit] of shares(day, caller)) {
          const counted = await db
            .prepare("INSERT INTO neurons (day, used) VALUES (?1, ?2) ON CONFLICT(day) DO UPDATE SET used = used + ?2 WHERE used + ?2 <= ?3 RETURNING used")
            .bind(row, reserve, limit)
            .first();
          if (!counted) {
            // A counter that is full refuses the call: what the narrower ones had set aside goes back.
            await adjust(-reserve);
            throw budgetReached();
          }
          taken.push(row);
          // The first call an address makes in a day also clears the addresses of earlier days.
          if (row.includes("|ip|") && counted.used === reserve) await db.prepare("DELETE FROM neurons WHERE day < ?1 AND day LIKE '%|ip|%'").bind(day).run();
        }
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
        if (/daily free allocation|\b4006\b/i.test((error as Error)?.message ?? "")) await adjust(-reserve);
        throw error;
      }
      const usage = (reply as { usage?: { prompt_tokens?: number; completion_tokens?: number } })?.usage;
      if (typeof usage?.prompt_tokens === "number" && typeof usage.completion_tokens === "number") {
        await adjust(neurons(model, usage.prompt_tokens, usage.completion_tokens) - reserve);
      }
      return reply;
    },
  };
}
