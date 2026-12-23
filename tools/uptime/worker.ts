/**
 * Every half hour: one GET /health on each of our registered miners, kept in our own D1 database. No model, no key, no money.
 * GET /uptime gives the totals. The check runs on Cloudflare, the same network as the miners, so it is not independent monitoring.
 */
export const MINERS = ["cert", "classify", "covenant", "extract", "footing", "krona", "threat", "url"].map((m) => `osuwon-${m}`);
export const EVERY_MS = 30 * 60_000;

interface Statement {
  bind(...values: unknown[]): Statement;
  all<T>(): Promise<{ results: T[] }>;
}
export interface Database {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
}
export interface Env {
  UPTIME: Database;
}

type Fetcher = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

export async function check(miner: string, fetcher: Fetcher): Promise<{ miner: string; http: number; ms: number; ok: boolean }> {
  const started = Date.now();
  try {
    const res = await fetcher(`https://${miner}.ace-won.workers.dev/health`, { headers: { "user-agent": "osuwon-uptime/2.0" }, signal: AbortSignal.timeout(15_000) });
    const body = (await res.json().catch(() => null)) as { ok?: unknown } | null;
    return { miner, http: res.status, ms: Date.now() - started, ok: res.status === 200 && body?.ok === true };
  } catch {
    return { miner, http: 0, ms: Date.now() - started, ok: false };
  }
}

export async function record(db: Database, at: Date, fetcher: Fetcher): Promise<void> {
  const rows = [];
  for (const miner of MINERS) rows.push(await check(miner, fetcher));
  const add = db.prepare("INSERT INTO uptime (at, miner, http, ms, ok) VALUES (?1, ?2, ?3, ?4, ?5)");
  await db.batch(rows.map((r) => add.bind(at.toISOString(), r.miner, r.http, r.ms, r.ok ? 1 : 0)));
}

/** Median and p95 are of the successful checks only. */
const PER_MINER = `
WITH ranked AS (SELECT miner, ms, ROW_NUMBER() OVER (PARTITION BY miner ORDER BY ms) AS r, COUNT(*) OVER (PARTITION BY miner) AS n FROM uptime WHERE ok = 1),
timing AS (SELECT miner, MIN(CASE WHEN r * 2 >= n THEN ms END) AS median_ms, MIN(CASE WHEN r * 100 >= n * 95 THEN ms END) AS p95_ms FROM ranked GROUP BY miner)
SELECT u.miner AS miner, COUNT(*) AS checks, SUM(1 - u.ok) AS failed, t.median_ms AS median_ms, t.p95_ms AS p95_ms
FROM uptime u LEFT JOIN timing t ON t.miner = u.miner GROUP BY u.miner ORDER BY u.miner`;

export async function summary(db: Database, now: Date) {
  const [span] = (await db.prepare("SELECT MIN(at) AS since, MAX(at) AS last, COUNT(DISTINCT at) AS readings FROM uptime").all<{ since: string | null; last: string | null; readings: number }>()).results;
  const miners = (await db.prepare(PER_MINER).all()).results;
  // How many half hours there have been since the first reading, so a skipped run shows. Two minutes' grace for the one just due.
  const due = span.since ? Math.floor((now.getTime() - Date.parse(span.since) - 120_000) / EVERY_MS) + 1 : 0;
  return { read_at: now.toISOString(), since: span.since, last: span.last, readings: span.readings, readings_due: Math.max(due, span.readings), every_minutes: EVERY_MS / 60_000, miners };
}

export default {
  async scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    await record(env.UPTIME, new Date(event.scheduledTime), (url, init) => fetch(url, init));
  },
  async fetch(request: Request, env: Env): Promise<Response> {
    const headers = { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "public, max-age=300" };
    if (new URL(request.url).pathname !== "/uptime" || request.method !== "GET") return new Response('{"error":"use GET /uptime"}', { status: 404, headers });
    return new Response(JSON.stringify(await summary(env.UPTIME, new Date())), { headers });
  },
};
