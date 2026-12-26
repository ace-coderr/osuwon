import { invalidInput, tooLarge } from "./errors.ts";

/** Read a stream, refusing to buffer more than maxBytes. */
export async function readCapped(body: ReadableStream<Uint8Array> | null, maxBytes: number, onTooLarge: () => Error, onTruncate?: () => void, enough?: (piece: string, soFar: () => string) => boolean): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let out = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      if (!onTruncate) throw onTooLarge();
      onTruncate();
      return out + decoder.decode(value.subarray(0, value.byteLength - (size - maxBytes)));
    }
    const piece = decoder.decode(value, { stream: true });
    out += piece;
    // The caller has what it needs: the rest is not read, which saves unpacking and decoding it.
    if (enough?.(piece, () => out)) {
      await reader.cancel();
      return out;
    }
  }
  return out + decoder.decode();
}

function scalar(name: string, value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value) && value.every((v) => typeof v === "string" || typeof v === "number")) return value.join(", ");
  throw invalidInput(`parameter "${name.slice(0, 40)}" must be a string`);
}

/** Parameters from the query string (GET) or a JSON or form body (POST), as strings. */
export async function readParams(request: Request, maxBytes: number): Promise<Record<string, string>> {
  const url = new URL(request.url);
  if (url.search.length > maxBytes) throw tooLarge(`query string is over ${maxBytes} bytes`);
  const out: Record<string, string> = Object.fromEntries(url.searchParams);
  if (request.method === "GET") return out;

  if (Number(request.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge(`body is over ${maxBytes} bytes`);
  const raw = await readCapped(request.body, maxBytes, () => tooLarge(`body is over ${maxBytes} bytes`));
  if (!raw.trim()) return out;
  const type = (request.headers.get("content-type") ?? "").toLowerCase();
  if (type.includes("application/x-www-form-urlencoded")) {
    return { ...out, ...Object.fromEntries(new URLSearchParams(raw)) };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw invalidInput("body is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw invalidInput("body must be a JSON object");
  for (const [k, v] of Object.entries(parsed)) {
    if (v !== null && v !== undefined) out[k] = scalar(k, v);
  }
  return out;
}

/** A required, trimmed text parameter with control characters removed and a length cap. */
export function requireText(params: Record<string, string>, name: string, maxChars: number): string {
  const value = (params[name] ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim();
  if (!value) throw invalidInput(`${name} is required`);
  if (value.length > maxChars) throw tooLarge(`${name} is ${value.length} characters; the limit is ${maxChars}`);
  return value;
}
