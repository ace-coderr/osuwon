import type { Db } from "../../../packages/core/src/budget.ts";

/** What is written down about one request. Nothing else is kept: no header, no body, no query string. */
export interface CveCall {
  ip: string;
  path: string;
  /** The identifier asked for, only when it has the shape of one. */
  cve_id: string | null;
  /** The CVSS base score in our answer, when there was one. */
  score: number | null;
  status: number;
}

const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const CVE = /^CVE-\d{4}-\d{4,12}$/;

/** The identifier from a GET query or a POST body, normalised, or null when what was sent is not one. */
export async function askedCve(request: Request): Promise<string | null> {
  let raw: unknown = null;
  try {
    if (request.method === "GET") raw = new URL(request.url).searchParams.get("cve_id");
    else {
      const text = await request.text();
      if (text.length <= 4_000) raw = (JSON.parse(text) as { cve_id?: unknown })?.cve_id;
    }
  } catch {
    return null;
  }
  const id = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return CVE.test(id) ? id : null;
}

/** The score we sent, read from our own envelope. */
export async function answeredScore(response: Response): Promise<number | null> {
  try {
    // /cve has the score under `result`, /cve/score at the top.
    const body = (await response.json()) as { cvss_score?: unknown; result?: { cvss_score?: unknown } };
    const score = body?.result ? body.result.cvss_score : body?.cvss_score;
    return typeof score === "number" && Number.isFinite(score) ? score : null;
  } catch {
    return null;
  }
}

export async function recordCveCall(db: Db, call: CveCall): Promise<void> {
  try {
    await db
      .prepare("INSERT INTO cve_calls (at, ip, path, cve_id, score, status) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(new Date().toISOString(), call.ip.slice(0, 45), call.path, call.cve_id, call.score, call.status)
      .run();
    if (Math.random() < 0.01) await db.prepare("DELETE FROM cve_calls WHERE at < ?1").bind(new Date(Date.now() - KEEP_MS).toISOString()).run();
  } catch (error) {
    console.warn("cve call log unavailable", (error as Error)?.message);
  }
}
