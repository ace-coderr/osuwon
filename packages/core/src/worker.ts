import { ADDRESS_LIMIT, budgeted, DAY_LIMIT, PUBLIC_LIMIT, REVIEWER_LIMIT, usedToday, type Db } from "./budget.ts";
import { recordCall } from "./calls.ts";
import { MinerError } from "./errors.ts";
import { readParams } from "./input.ts";
import type { Ai } from "./llm.ts";
import { buildEnvelope, describeInputs, sealFlat, type Source } from "./receipt.ts";

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Answer {
  /** The parameters actually used. */
  inputs: Record<string, string>;
  sources: Source[];
  method: string;
  result: Record<string, unknown>;
  limits: string[];
  /** Takes the sha256 over the answer without its read times and TTLs, and says so in the limits. */
  steadyHash?: boolean;
}

export interface MinerConfig<Env> {
  miner: string;
  version: string;
  intent: string;
  path: string;
  maxBodyBytes: number;
  /** Requests per minute per client address, used when no rate-limit binding is configured. */
  perMinute: number;
  /** Longest a request may take. Past it the caller gets a labelled 504 instead of waiting. */
  deadlineMs: number;
  /** Lets a web page on another site read the answers (the public status page's console). Only for miners that spend no model allowance. */
  browser?: boolean;
  /** Answers with the result's fields at the top level, beside the source and hash fields, for an Intent whose reader expects them there. */
  flat?: boolean;
  /** Set to the miner's parameter names to have the code and reason of every 4xx written to the call log. */
  logRefusals?: readonly string[];
  health: (env: Env) => Record<string, unknown> | Promise<Record<string, unknown>>;
  answer: (params: Record<string, string>, env: Env) => Promise<Answer>;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff", "cache-control": "no-store", ...headers },
  });

export const errorResponse = (error: MinerError, headers: Record<string, string> = {}) =>
  json({ error: { code: error.code, message: error.message, retryable: error.retryable } }, error.status, headers);

async function within<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new MinerError("deadline_exceeded", `no answer within ${ms} ms; the model or an upstream is slow`, 504, true)), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the core itself reads from a Worker's bindings. */
export interface CoreEnv {
  RATE_LIMITER?: RateLimiter;
  AI?: Ai;
  /** Where the day's neuron count is kept. Without it there is no budget guard. */
  BUDGET?: Db;
  /** Addresses of the Telegraph node, comma separated: no per-address limit, and the reserved budget. */
  NODE_IPS?: string;
  /** A key for judges, set as a Worker secret. A request carrying it in `x-reviewer-key` has its own share of the budget and 60 requests a minute. */
  REVIEWER_KEY?: string;
  /** A Groq API key, set as a Worker secret. Without it nothing is sent to any provider but Cloudflare. */
  BACKUP_AI_KEY?: string;
  /**
   * Test switch, never set in production. When it is "1", a request that also carries the header `x-test-4006: 1` gets a model that answers
   * Cloudflare's error 4006, so the backup path can be exercised without using up the real allowance. Requests without the header are unaffected.
   */
  TEST_4006?: string;
}

const addresses = (list?: string) => (list ?? "").split(",").map((a) => a.trim()).filter(Boolean);

const REVIEWER_PER_MINUTE = 60;

/** Compared by hash, so the time taken says nothing about how much of a guess was right. */
async function sameKey(sent: string | null, key: string | undefined): Promise<boolean> {
  if (!sent || !key?.trim()) return false;
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(sent.trim()), digest(key.trim())]);
  return a.every((byte, i) => byte === b[i]);
}

/**
 * Why a request was refused, fit to be kept: our own wording only. The one message that repeats something the caller sent is the one naming a
 * parameter that is not a string, and that name is left out unless it is one of the miner's own.
 */
async function refusalOf(response: Response, params: readonly string[]): Promise<{ code?: string; reason?: string }> {
  const body = (await response.clone().json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const reason = body?.error?.message?.replace(/^parameter "([\s\S]*)" /, (all, name) => (params.includes(name) ? all : "a parameter "));
  return { code: body?.error?.code, reason };
}

export function createMiner<Env extends CoreEnv>(config: MinerConfig<Env>) {
  const windows = new Map<string, { start: number; count: number; refused: number }>();

  /** `first` marks the first refusal of an address in a minute, the only one worth writing down. */
  async function allowed(key: string, max: number, limiter?: RateLimiter): Promise<{ ok: boolean; first: boolean }> {
    const now = Date.now();
    if (windows.size > 5000) windows.clear();
    let w = windows.get(key);
    if (!w || now - w.start >= 60_000) windows.set(key, (w = { start: now, count: 0, refused: 0 }));
    // Cloudflare's limiter is approximate and can let a fast burst through, so each instance also counts.
    const ok = ++w.count <= max && (!limiter || (await limiter.limit({ key })).success);
    return { ok, first: !ok && ++w.refused === 1 };
  }

  return {
    async fetch(request: Request, env: Env, ctx?: { waitUntil(work: Promise<unknown>): void }): Promise<Response> {
      const { pathname } = new URL(request.url);
      const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
      const fromNode = addresses(env.NODE_IPS).includes(ip);
      let repeatRefusal = false;

      const respond = async (): Promise<Response> => {
        try {
          if (pathname === "/health") {
            const budget = env.BUDGET && {
              neurons_counted_today: await usedToday(env.BUDGET).catch(() => null),
              day_limit: DAY_LIMIT,
              public_share: PUBLIC_LIMIT,
              per_address: ADDRESS_LIMIT,
              reviewer_share: REVIEWER_LIMIT,
              node_addresses: addresses(env.NODE_IPS).length,
            };
            return json({ ok: true, miner: config.miner, version: config.version, intent: config.intent, ...(await config.health(env)), ...(env.AI && { backup_ai: Boolean(env.BACKUP_AI_KEY), reviewer_key: Boolean(env.REVIEWER_KEY) }), ...(budget && { budget }) });
          }
          if (pathname !== config.path) return errorResponse(new MinerError("not_found", `use ${config.path} or /health`, 404));
          if (request.method !== "GET" && request.method !== "POST") {
            return errorResponse(new MinerError("method_not_allowed", "use GET or POST", 405), { allow: "GET, POST" });
          }
          // The node is never held to the per-address limit.
          // A judge with the key is counted apart, at a higher rate that the 20-a-minute binding does not apply to.
          const reviewer = !fromNode && (await sameKey(request.headers.get("x-reviewer-key"), env.REVIEWER_KEY));
          const perMinute = reviewer ? Math.max(REVIEWER_PER_MINUTE, config.perMinute) : config.perMinute;
          const limit = fromNode ? null : await allowed(reviewer ? `reviewer|${ip}` : ip, perMinute, reviewer ? undefined : env.RATE_LIMITER);
          if (limit && !limit.ok) {
            repeatRefusal = !limit.first;
            return errorResponse(new MinerError("rate_limited", `limit is ${perMinute} requests a minute`, 429, true), { "retry-after": "60" });
          }
          const mocked = env.TEST_4006 === "1" && request.headers.get("x-test-4006") === "1";
          const scoped = mocked
            ? { ...env, AI: { run: async () => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons (mocked by the test switch)"); } } }
            : env.AI && env.BUDGET ? { ...env, AI: budgeted(env.AI, env.BUDGET, fromNode ? "node" : reviewer ? "reviewer" : { address: ip }) } : env;
          const answer = await within(readParams(request, config.maxBodyBytes).then((params) => config.answer(params, scoped)), config.deadlineMs);
          const about = {
            miner: config.miner,
            version: config.version,
            intent: config.intent,
            inputs: await describeInputs(answer.inputs),
            sources: answer.sources,
            method: answer.method,
            limits: answer.limits,
          };
          return json(config.flat ? await sealFlat(answer.result, about, new Date(), answer.steadyHash) : await buildEnvelope({ ...about, result: answer.result }, new Date(), answer.steadyHash));
        } catch (error) {
          if (error instanceof MinerError) return errorResponse(error);
          console.error("unhandled", (error as Error)?.name, (error as Error)?.message);
          return errorResponse(new MinerError("internal_error", "the miner failed to process this request", 500, true));
        }
      };

      const response = await respond();
      if (config.browser) response.headers.set("access-control-allow-origin", "*");
      // Every caller is written down; a flood from one address only up to its first refusal, to spare the database.
      if (env.BUDGET && !repeatRefusal) {
        const path = pathname === config.path || pathname === "/health" ? pathname : "other";
        const why = config.logRefusals && response.status >= 400 && response.status < 500 ? await refusalOf(response, config.logRefusals) : {};
        const written = recordCall(env.BUDGET, { miner: config.miner, ip, method: request.method, path, status: response.status, agent: request.headers.get("user-agent") ?? "", ...why });
        if (ctx) ctx.waitUntil(written);
        else await written;
      }
      return response;
    },
  };
}
