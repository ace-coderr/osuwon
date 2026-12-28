/** JSON with sorted keys and no whitespace, so the same content always hashes the same. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v ?? null)).join(",")}]`;
  if (typeof value === "object") {
    const o = value as Record<string, unknown>;
    const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  return "null";
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Said in the limits of an answer hashed this way, so whoever checks the hash knows the rule. */
export const STEADY_HASH_NOTE = "sha256 covers the answer without its read times and TTLs, so the same records give the same sha256.";

const CLOCK = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** An answer without what changes from one reading to the next: times to the millisecond, `ttl`, and a TTL quoted in words. */
export function withoutClock(value: unknown): unknown {
  if (typeof value === "string") return value.replace(/\(TTL: [^)]*\)/g, "(TTL)");
  if (Array.isArray(value)) return value.map(withoutClock);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([k, v]) => k !== "ttl" && !(typeof v === "string" && CLOCK.test(v))).map(([k, v]) => [k, withoutClock(v)]));
}

export interface Source {
  name: string;
  url?: string;
  version?: string;
  date?: string;
  licence: string;
  note?: string;
}

export interface Envelope<R> {
  miner: string;
  version: string;
  intent: string;
  inputs: Record<string, unknown>;
  sources: Source[];
  method: string;
  result: R;
  limits: string[];
  generated_at: string;
  sha256: string;
}

/** Short inputs are echoed; long ones are represented by their length and hash, never repeated back. */
export async function describeInputs(inputs: Record<string, string>): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(inputs)) {
    out[k] = v.length <= 200 ? v : { chars: v.length, sha256: await sha256Hex(v) };
  }
  return out;
}

const hashOf = (full: unknown, steady: boolean) => sha256Hex(canonicalJson(steady ? withoutClock(full) : full));

export async function buildEnvelope<R>(body: Omit<Envelope<R>, "sha256" | "generated_at">, now = new Date(), steady = false): Promise<Envelope<R>> {
  const full = { ...body, ...(steady && { limits: [...body.limits, STEADY_HASH_NOTE] }), generated_at: now.toISOString() };
  return { ...full, sha256: await hashOf(full, steady) };
}

/** The same record with the result's fields at the top level and first. A field of ours never overwrites one of the result's. */
export async function sealFlat(result: Record<string, unknown>, about: Record<string, unknown>, now = new Date(), steady = false): Promise<Record<string, unknown>> {
  const said = steady && Array.isArray(about.limits) ? { ...about, limits: [...about.limits, STEADY_HASH_NOTE] } : about;
  const full = { ...result, ...Object.fromEntries(Object.entries(said).filter(([k]) => !(k in result))), generated_at: now.toISOString() };
  return { ...full, sha256: await hashOf(full, steady) };
}

/** True when the envelope's sha256 matches its contents. */
export async function verifyEnvelope(envelope: Envelope<unknown>): Promise<boolean> {
  const { sha256, ...rest } = envelope;
  const steady = Array.isArray((rest as { limits?: unknown }).limits) && (rest as { limits: unknown[] }).limits.includes(STEADY_HASH_NOTE);
  return (await hashOf(rest, steady)) === sha256;
}
