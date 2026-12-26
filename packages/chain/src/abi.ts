// The few pieces of Ethereum's encoding these miners need.
import { keccak_256 } from "@noble/hashes/sha3.js";

const hexOf = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const utf8 = (s: string) => new TextEncoder().encode(s);

export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);

/** The address with its EIP-55 capital letters, which catch a mistyped character. */
export function checksum(address: string): string {
  const lower = address.slice(2).toLowerCase(), hash = hexOf(keccak_256(utf8(lower)));
  return "0x" + [...lower].map((c, i) => (parseInt(hash[i]!, 16) >= 8 ? c.toUpperCase() : c)).join("");
}

/** True when the capitals are absent, or are the right ones. */
export const checksumOk = (address: string) => address.slice(2) === address.slice(2).toLowerCase() || address.slice(2) === address.slice(2).toUpperCase() || checksum(address) === address;

/** ENS's hash of a name, label by label from the right. Plain ASCII names only. */
export function namehash(name: string): string {
  let node = new Uint8Array(32);
  for (const label of name.toLowerCase().split(".").reverse()) {
    const next = new Uint8Array(64);
    next.set(node);
    next.set(keccak_256(utf8(label)), 32);
    node = Uint8Array.from(keccak_256(next));
  }
  return "0x" + hexOf(node);
}

/** A raw integer of the token's smallest units, written out in whole tokens without losing a digit. */
export function formatUnits(raw: bigint, decimals: number): string {
  const s = raw.toString().padStart(decimals + 1, "0");
  const whole = s.slice(0, s.length - decimals), part = s.slice(s.length - decimals).replace(/0+$/, "");
  return part ? `${whole}.${part}` : whole;
}

/** A contract's text answer: an ABI string, or the 32 raw bytes some early tokens use. Null when it is neither. */
export function decodeText(hex: string): string | null {
  const bytes = Uint8Array.from((hex.slice(2).match(/../g) ?? []).map((b) => parseInt(b, 16)));
  let text = bytes;
  if (bytes.length >= 64) {
    const length = Number(BigInt("0x" + hex.slice(66, 130)));
    if (length > 256 || 64 + length > bytes.length) return null;
    text = bytes.slice(64, 64 + length);
  }
  const s = new TextDecoder().decode(text).replace(/\0+$/, "").trim();
  return s && s.length <= 64 && !/[\x00-\x1f]/.test(s) ? s : null;
}

export const word = (address: string) => address.slice(2).toLowerCase().padStart(64, "0");
