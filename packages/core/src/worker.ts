import { budgeted, PUBLIC_LIMIT, usedToday, type Db } from "./budget.ts";
import { MinerError } from "./errors.ts";
import { readParams } from "./input.ts";
import type { Ai } from "./llm.ts";
import { buildEnvelope, describeInputs, type Source } from "./receipt.ts";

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
  health: (env: Env) => Record<string, unknown>;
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
  /** Addresses of the Telegraph node, comma separated: its calls may use the reserved part of the budget. */
  NODE_IPS?: string;
}

const addresses = (list?: string) => (list ?? "").split(",").map((a) => a.trim()).filter(Boolean);

export function createMiner<Env extends CoreEnv>(config: MinerConfig<Env>) {
  const windows = new Map<string, { start: number; count: number }>();

  async function allowed(request: Request, env: Env): Promise<boolean> {
    const key = request.headers.get("cf-connecting-ip") ?? "unknown";
    // Cloudflare's limiter is approximate and can let a fast burst through, so each instance also counts.
    if (env.RATE_LIMITER && !(await env.RATE_LIMITER.limit({ key })).success) return false;
    const now = Date.now();
    if (windows.size > 5000) windows.clear();
    const w = windows.get(key);
    if (!w || now - w.start >= 60_000) {
      windows.set(key, { start: now, count: 1 });
      return true;
    }
    return ++w.count <= config.perMinute;
  }

  return {
    async fetch(request: Request, env: Env): Promise<Response> {
      try {
        const { pathname } = new URL(request.url);
        if (pathname === "/health") {
          const budget = env.BUDGET && {
            neurons_counted_today: await usedToday(env.BUDGET).catch(() => null),
            others_refused_from: PUBLIC_LIMIT,
            node_addresses: addresses(env.NODE_IPS).length,
          };
          return json({ ok: true, miner: config.miner, version: config.version, intent: config.intent, ...config.health(env), ...(budget && { budget }) });
        }
        if (pathname !== config.path) return errorResponse(new MinerError("not_found", `use ${config.path} or /health`, 404));
        if (request.method !== "GET" && request.method !== "POST") {
          return errorResponse(new MinerError("method_not_allowed", "use GET or POST", 405), { allow: "GET, POST" });
        }
        if (!(await allowed(request, env))) {
          return errorResponse(new MinerError("rate_limited", `limit is ${config.perMinute} requests a minute`, 429, true), { "retry-after": "60" });
        }
        const fromNode = addresses(env.NODE_IPS).includes(request.headers.get("cf-connecting-ip") ?? "");
        const scoped = env.AI && env.BUDGET ? { ...env, AI: budgeted(env.AI, env.BUDGET, fromNode) } : env;
        const answer = await within(readParams(request, config.maxBodyBytes).then((params) => config.answer(params, scoped)), config.deadlineMs);
        return json(await buildEnvelope({
          miner: config.miner,
          version: config.version,
          intent: config.intent,
          inputs: await describeInputs(answer.inputs),
          sources: answer.sources,
          method: answer.method,
          result: answer.result,
          limits: answer.limits,
        }));
      } catch (error) {
        if (error instanceof MinerError) return errorResponse(error);
        console.error("unhandled", (error as Error)?.name, (error as Error)?.message);
        return errorResponse(new MinerError("internal_error", "the miner failed to process this request", 500, true));
      }
    },
  };
}
