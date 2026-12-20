import type { Answer } from "../../../packages/core/src/worker.ts";
import type { KvStore } from "./nvd.ts";

/**
 * Finished answers, kept per CVE. A repeat lookup is one read and asks no upstream, and when NVD is throttling
 * or down an older answer is better than a failure.
 */
export interface Cached {
  at: number;
  freshMs: number;
  answer: Answer;
}

export const FRESH_MS = 6 * 3600_000;
/** For answers with a source missing, or for identifiers NVD does not know yet. */
export const SHORT_MS = 10 * 60_000;
const KEEP_SECONDS = 7 * 86400;
const key = (id: string) => `answer:v1:${id}`;

/** A cache that fails is treated as empty. */
export const readAnswer = async (cache: KvStore | undefined, id: string) =>
  ((await cache?.get(key(id), "json").catch(() => null)) as Cached | null | undefined) ?? null;

export const writeAnswer = async (cache: KvStore | undefined, id: string, answer: Answer, freshMs: number) => {
  await cache?.put(key(id), JSON.stringify({ at: Date.now(), freshMs, answer } satisfies Cached), { expirationTtl: KEEP_SECONDS }).catch(() => {});
};

export const fromCache = (hit: Cached, why: string): Answer => ({
  ...hit.answer,
  limits: [...hit.answer.limits, `${why} This answer was assembled at ${new Date(hit.at).toISOString()}.`],
});
