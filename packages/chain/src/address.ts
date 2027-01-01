// An address as a caller types it, judged strictly: a miner that decides where money goes must not repair one.
import { checksum, checksumOk, isAddress } from "./abi.ts";

export type Typed =
  | { ok: true; lower: string; checksummed: string; badChecksum: boolean }
  | { ok: false; why: string; shortened: boolean };

const wrong = (why: string, shortened = false): Typed => ({ ok: false, why, shortened });

/** Surrounding space and quotation marks are dropped. Nothing inside the address is. */
export function typedAddress(text: string): Typed {
  const t = text.trim().replace(/^["'`<]+|["'`>]+$/g, "").trim().replace(/^0X/, "0x");
  if (/\.{2,}|…|\*|⋯/.test(t) && /^0x[0-9a-f]/i.test(t)) return wrong("it is shortened; give the full address, all 40 characters after 0x. The hidden characters are where a look-alike differs", true);
  if (isAddress(t)) {
    const lower = t.toLowerCase();
    return { ok: true, lower, checksummed: checksum(lower), badChecksum: !checksumOk(t) };
  }
  if (/[^\x20-\x7e]/.test(t)) return wrong("it holds characters that are not plain ASCII, which can look like digits or letters");
  if (/\s/.test(t)) return wrong("it has a space or line break inside it");
  if (!t.startsWith("0x")) return wrong("it does not start with 0x");
  if (!/^0x[0-9a-fA-F]*$/.test(t)) return wrong("it holds characters other than 0-9 and a-f (the letter O is not a zero)");
  return wrong(`it has ${t.length - 2} characters after 0x, not 40`);
}

const NAMED_BURNS = new Set(["0x000000000000000000000000000000000000dead", "0xdead000000000000000000000000000000000000", "0xdead000000000000000042069420694206942069"]);

/** Why funds sent here are lost, or null. Takes a valid address. Low numbers are the zero address and the chain's built-in functions. */
export function burnReason(address: string): string | null {
  const lower = address.toLowerCase();
  if (NAMED_BURNS.has(lower)) return "it is a burn address, which nobody is known to control";
  if (BigInt(lower) === 0n) return "it is the zero address, which nobody controls";
  if (BigInt(lower) < 0x10000n) return "it is a reserved low-numbered address used by the chain itself, which nobody controls";
  return null;
}
