import type { Db } from "./budget.ts";

/**
 * Who called, so the node's real address can be read from the database. No body, query string or header other
 * than the client's own name is kept, and rows go after a week. No route serves this table.
 */
export interface Call {
  miner: string;
  ip: string;
  method: string;
  path: string;
  status: number;
  agent: string;
  /** For a refused request, on miners that ask for it: the error code and why, never anything the caller sent. */
  code?: string;
  reason?: string;
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

export async function recordCall(db: Db, call: Call): Promise<void> {
  try {
    await db
      .prepare("INSERT INTO calls (at, miner, ip, method, path, status, agent, code, reason) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)")
      .bind(new Date().toISOString(), call.miner, call.ip, call.method.slice(0, 10), call.path, call.status, call.agent.slice(0, 80), call.code ?? null, call.reason?.slice(0, 200) ?? null)
      .run();
    if (Math.random() < 0.01) await db.prepare("DELETE FROM calls WHERE at < ?1").bind(new Date(Date.now() - WEEK).toISOString()).run();
  } catch (error) {
    console.warn("call log unavailable", (error as Error)?.message);
  }
}
