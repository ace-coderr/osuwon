/**
 * A sorted table of IPv4 addresses, each with a small count, as one flat byte array. It is stored in KV as it is and read
 * back with no parsing and no pass over it: a lookup is a binary search of about 16 steps.
 *
 * Layout for n addresses: n * 4 bytes of addresses (big-endian, ascending, no repeats), then n bytes of counts (1 to 255).
 * Five bytes an address, with no empty slots, so a list of 43,000 addresses is about 214 KB, which matters because every
 * cold start of a Worker reads it and the free plan allows 10 ms of CPU.
 */
export const BYTES_PER_ADDRESS = 5;

export class IpTable {
  readonly bytes: Uint8Array;
  /** How many addresses are stored. */
  readonly size: number;

  constructor(bytes: Uint8Array) {
    if (bytes.length % BYTES_PER_ADDRESS !== 0) throw new Error("ip table: length is not a multiple of 5");
    this.bytes = bytes;
    this.size = bytes.length / BYTES_PER_ADDRESS;
  }

  /** A table read back from stored bytes. */
  static from(buffer: ArrayBuffer): IpTable {
    return new IpTable(new Uint8Array(buffer));
  }

  /**
   * Builds a table from address -> count. A count outside 1..255 is clamped; address 0 (0.0.0.0, never a real indicator) is dropped.
   */
  static fromEntries(entries: Map<number, number>): IpTable {
    const keys = new Uint32Array(entries.size);
    let n = 0;
    for (const ip of entries.keys()) if (ip !== 0) keys[n++] = ip;
    const sorted = keys.subarray(0, n).sort();
    const bytes = new Uint8Array(n * BYTES_PER_ADDRESS);
    for (let i = 0; i < n; i++) {
      const ip = sorted[i];
      bytes[i * 4] = ip >>> 24;
      bytes[i * 4 + 1] = (ip >>> 16) & 255;
      bytes[i * 4 + 2] = (ip >>> 8) & 255;
      bytes[i * 4 + 3] = ip & 255;
      bytes[n * 4 + i] = Math.max(1, Math.min(255, Math.trunc(entries.get(ip)!) || 1));
    }
    return new IpTable(bytes);
  }

  private address(i: number): number {
    const o = i * 4;
    const b = this.bytes;
    return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  }

  /** The count stored for an address, or 0 when it is not listed. */
  get(ip: number): number {
    let low = 0;
    let high = this.size - 1;
    while (low <= high) {
      const mid = (low + high) >>> 1;
      const seen = this.address(mid);
      if (seen === ip) return this.bytes[this.size * 4 + mid];
      if (seen < ip) low = mid + 1;
      else high = mid - 1;
    }
    return 0;
  }

  /** Every stored address with its count, in ascending order (for tests and tools). */
  *entries(): Generator<[number, number]> {
    for (let i = 0; i < this.size; i++) yield [this.address(i), this.bytes[this.size * 4 + i]];
  }
}
