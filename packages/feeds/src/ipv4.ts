/** A strict dotted-quad IPv4 address as an unsigned 32-bit number, or null. No leading zeros, no shorthand forms. */
export function parseIpv4(text: string): number | null {
  const m = /^(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})$/.exec(text);
  if (!m) return null;
  let n = 0;
  for (let i = 1; i <= 4; i++) {
    const part = Number(m[i]);
    if (part > 255) return null;
    n = n * 256 + part;
  }
  return n;
}

export const formatIpv4 = (n: number): string => `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;

/** Addresses that no public feed would list: private, loopback, link-local, shared, documentation, multicast, reserved. */
export function isReserved(ip: number): boolean {
  const a = ip >>> 24;
  const b = (ip >>> 16) & 255;
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && ((ip >>> 8) & 255) <= 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && ((ip >>> 8) & 255) === 100) ||
    (a === 203 && b === 0 && ((ip >>> 8) & 255) === 113)
  );
}

/**
 * Reads a list of one address per line, each optionally followed by a count ("185.220.101.4<TAB>2"), straight from
 * bytes with no per-line strings. Lines starting with # and malformed lines are skipped. Returns how many lines
 * were malformed.
 */
export function eachIpLine(bytes: Uint8Array, visit: (ip: number, count: number) => void): number {
  const n = bytes.length;
  let bad = 0;
  let i = 0;
  while (i < n) {
    const c = bytes[i];
    if (c === 10 || c === 13 || c === 32 || c === 9) { i++; continue; }
    if (c === 35) { while (i < n && bytes[i] !== 10) i++; continue; }
    let ip = 0;
    let ok = true;
    for (let octet = 0; octet < 4 && ok; octet++) {
      let value = 0;
      let digits = 0;
      while (i < n && bytes[i] >= 48 && bytes[i] <= 57) { value = value * 10 + bytes[i] - 48; digits++; i++; }
      if (digits === 0 || digits > 3 || value > 255) { ok = false; break; }
      ip = ip * 256 + value;
      if (octet < 3) { if (bytes[i] === 46) i++; else ok = false; }
    }
    let count = 1;
    if (ok) {
      while (i < n && (bytes[i] === 32 || bytes[i] === 9)) i++;
      if (i < n && bytes[i] >= 48 && bytes[i] <= 57) {
        count = 0;
        while (i < n && bytes[i] >= 48 && bytes[i] <= 57) { if (count < 1_000_000) count = count * 10 + bytes[i] - 48; i++; }
      }
      while (i < n && bytes[i] !== 10 && (bytes[i] === 32 || bytes[i] === 9 || bytes[i] === 13)) i++;
      if (i < n && bytes[i] !== 10) ok = false;
    }
    if (ok) visit(ip, count);
    else { bad++; while (i < n && bytes[i] !== 10) i++; }
  }
  return bad;
}
