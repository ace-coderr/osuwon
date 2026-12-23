import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker, { MINERS, record, summary, type Database } from "./worker.ts";

function database(): Database {
  const sql = new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const statement = (query: string, values: unknown[] = []): any => ({
    bind: (...v: unknown[]) => statement(query, v),
    all: async () => ({ results: sql.prepare(query).all(...(values as never[])) }),
    run: async () => sql.prepare(query).run(...(values as never[])),
  });
  return { prepare: (q) => statement(q), batch: async (list: any[]) => { for (const s of list) await s.run(); } };
}

test("each reading keeps one row a miner, and the totals count failures, timings and skipped half hours", async () => {
  const db = database();
  const start = Date.parse("2026-12-22T15:00:00Z");
  const up = async () => new Response('{"ok":true}');
  const krona = async (url: string) => {
    if (url.includes("krona")) throw new Error("unreachable");
    return new Response(url.includes("url") ? "nothing" : '{"ok":true}', { status: url.includes("threat") ? 503 : 200 });
  };
  await record(db, new Date(start), up);
  await record(db, new Date(start + 30 * 60_000), krona);
  // The 16:00 run never happened.
  const s = await summary(db, new Date(start + 95 * 60_000));
  assert.equal(s.since, "2026-12-22T15:00:00.000Z");
  assert.deepEqual([s.readings, s.readings_due], [2, 4]);
  assert.deepEqual(s.miners.map((m: any) => m.miner), [...MINERS]);
  const failed = Object.fromEntries(s.miners.map((m: any) => [m.miner, m.failed]));
  assert.deepEqual(failed, { "osuwon-cert": 0, "osuwon-classify": 0, "osuwon-covenant": 0, "osuwon-extract": 0, "osuwon-footing": 0, "osuwon-krona": 1, "osuwon-threat": 1, "osuwon-url": 1 });
  assert.ok(s.miners.every((m: any) => m.checks === 2 && typeof m.median_ms === "number" && m.p95_ms >= m.median_ms));
});

test("only GET /uptime answers, and an empty log says so", async () => {
  const env = { UPTIME: database() };
  assert.equal((await worker.fetch(new Request("https://u.test/"), env)).status, 404);
  assert.equal((await worker.fetch(new Request("https://u.test/uptime", { method: "POST" }), env)).status, 404);
  const res = await worker.fetch(new Request("https://u.test/uptime"), env);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual([((await res.json()) as any).since, res.status], [null, 200]);
});
