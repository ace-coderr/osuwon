// Address ranges as AWS and Cloudflare publish them, in a compact form: the lists are cut into stretches that do not overlap, so
// finding an address is a binary search over numbers with nothing to parse. Built by the scheduled job (tools/feeds/refresh.mjs).
// Azure's and Google's lists are not used: Microsoft's site terms forbid copying, and Google's sits on a path its robots rules close.
import { formatIpv4, parseIpv4 } from "../../../packages/feeds/src/ipv4.ts";

export const RANGE_KEY = "ranges:v1";
export const AWS_URL = "https://ip-ranges.amazonaws.com/ip-ranges.json";
export const CLOUDFLARE_URLS = ["https://www.cloudflare.com/ips-v4", "https://www.cloudflare.com/ips-v6"] as const;
/** AWS services that answer from the edge of the network, wherever the server behind them is. */
const CDN = new Set(["CLOUDFRONT", "CLOUDFRONT_ORIGIN_FACING", "GLOBALACCELERATOR"]);
const MAGIC = 0x3152464f; // "OFR1"

export interface RangeSource { name: string; url: string; date: string }
export interface Match {
  provider: "Amazon" | "Cloudflare";
  /** The list's own service name, such as CLOUDFRONT or EC2. */
  listed_service: string;
  /** The list's own region, or null where it gives none. */
  listed_region: string | null;
  /** "edge" for CDN and global ranges, else the listed region. */
  region: string;
  prefix: string;
}

type Label = [provider: Match["provider"], service: string, region: string, edge: 0 | 1];
interface Header { taken: string; sources: RangeSource[]; labels: Label[]; v4: number; v6: number }
export interface Ranges {
  header: Header;
  start4: Uint32Array; label4: Uint16Array; length4: Uint8Array;
  start6: Uint32Array; label6: Uint16Array; length6: Uint8Array;
}

export function parseIpv6(text: string): number[] | null {
  if (!text.includes(":") || !/^[0-9a-f:.]+$/i.test(text)) return null;
  const halves = text.toLowerCase().split("::");
  if (halves.length > 2) return null;
  const groups = (half: string | undefined) => (half ? half.split(":") : []).flatMap((g) => {
    if (!g.includes(".")) return [g];
    const v4 = parseIpv4(g);
    return v4 === null ? ["?"] : [(v4 >>> 16).toString(16), (v4 & 0xffff).toString(16)];
  });
  const head = groups(halves[0]);
  const tail = groups(halves[1]);
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...head, ...Array(Math.max(0, missing)).fill("0"), ...tail];
  if (all.length !== 8 || all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return [0, 2, 4, 6].map((i) => ((parseInt(all[i], 16) << 16) | parseInt(all[i + 1], 16)) >>> 0);
}

function formatIpv6(words: number[]): string {
  const groups = words.flatMap((w) => [w >>> 16, w & 0xffff]);
  let best = [0, 0];
  for (let i = 0; i < 8; i++) {
    let j = i;
    while (j < 8 && groups[j] === 0) j++;
    if (j - i > best[1] && j - i > 1) best = [i, j - i];
  }
  const hex = (list: number[]) => list.map((g) => g.toString(16)).join(":");
  return best[1] ? `${hex(groups.slice(0, best[0]))}::${hex(groups.slice(best[0] + best[1]))}` : hex(groups);
}

// ---------- building (run by the scheduled job, not by the Worker's requests)

interface Entry { start: bigint; end: bigint; length: number; provider: Match["provider"]; region: string; services: string[] }

function entries(list: { cidr: string; provider: Match["provider"]; service: string; region: string }[]) {
  const by: Record<4 | 6, Map<string, Entry>> = { 4: new Map(), 6: new Map() };
  for (const { cidr, provider, service, region } of list) {
    const [address, bits] = cidr.trim().split("/");
    const v6 = address.includes(":");
    const words = v6 ? parseIpv6(address) : parseIpv4(address) === null ? null : [parseIpv4(address)!];
    const length = Number(bits);
    const width = v6 ? 128 : 32;
    if (!words || !Number.isInteger(length) || length < 1 || length > width) continue;
    const whole = words.reduce((n, w) => (n << 32n) | BigInt(w), 0n);
    const host = BigInt(width - length);
    const start = (whole >> host) << host;
    const key = `${start}/${length}`;
    const map = by[v6 ? 6 : 4];
    const found = map.get(key);
    if (found) found.services.push(service);
    else map.set(key, { start, end: start + (1n << host) - 1n, length, provider, region, services: [service] });
  }
  return by;
}

/** Prefixes either nest or do not touch, so a stack of those covering the point is enough. */
function stretches(list: Entry[], width: number, label: (l: Label) => number) {
  list.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.length - b.length));
  const points = [...new Set(list.flatMap((e) => [e.start, e.end + 1n]))].filter((p) => p < 1n << BigInt(width)).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const out: { start: bigint; label: number; length: number }[] = [];
  const stack: Entry[] = [];
  let next = 0;
  for (const point of points) {
    while (stack.length && stack[stack.length - 1].end < point) stack.pop();
    while (next < list.length && list[next].start === point) stack.push(list[next++]);
    const top = stack[stack.length - 1];
    if (!top) {
      out.push({ start: point, label: 0, length: 0 });
      continue;
    }
    const cdn = stack.flatMap((e) => e.services).find((s) => CDN.has(s));
    const service = cdn ?? top.services.find((s) => s !== "AMAZON") ?? top.services[0];
    out.push({ start: point, label: label([top.provider, service, top.region, cdn || top.region === "GLOBAL" || top.provider === "Cloudflare" ? 1 : 0]), length: top.length });
  }
  return out;
}

export interface AwsList {
  createDate: string;
  prefixes: { ip_prefix: string; region: string; service: string }[];
  ipv6_prefixes: { ipv6_prefix: string; region: string; service: string }[];
}

export function buildRanges(aws: AwsList, cloudflare: string, taken: string): Uint8Array {
  const published = /^(\d{4}-\d{2}-\d{2})/.exec(aws.createDate)?.[1] ?? taken;
  const list = [
    ...aws.prefixes.map((p) => ({ cidr: p.ip_prefix, provider: "Amazon" as const, service: p.service, region: p.region })),
    ...aws.ipv6_prefixes.map((p) => ({ cidr: p.ipv6_prefix, provider: "Amazon" as const, service: p.service, region: p.region })),
    ...cloudflare.split(/\s+/).filter(Boolean).map((cidr) => ({ cidr, provider: "Cloudflare" as const, service: "CLOUDFLARE", region: "" })),
  ];
  const labels: Label[] = [["Amazon", "", "", 0]];
  const seen = new Map<string, number>();
  const label = (l: Label) => {
    const key = l.join(" ");
    let n = seen.get(key);
    if (n === undefined) seen.set(key, (n = labels.push(l) - 1));
    return n;
  };
  const by = entries(list);
  const four = stretches([...by[4].values()], 32, label);
  const six = stretches([...by[6].values()], 128, label);
  const header: Header = {
    taken,
    sources: [
      { name: "AWS IP address ranges", url: AWS_URL, date: published },
      { name: "Cloudflare IP ranges", url: "https://www.cloudflare.com/ips/", date: taken },
    ],
    labels,
    v4: four.length,
    v6: six.length,
  };
  const text = new TextEncoder().encode(JSON.stringify(header));
  const pad = (n: number) => (n + 3) & ~3;
  const size = pad(8 + text.length) + pad(four.length * 7) + six.length * 19;
  const buffer = new ArrayBuffer(size);
  const view = new DataView(buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, text.length, true);
  new Uint8Array(buffer, 8).set(text);
  let at = pad(8 + text.length);
  four.forEach((s, i) => {
    view.setUint32(at + i * 4, Number(s.start), true);
    view.setUint16(at + four.length * 4 + i * 2, s.label, true);
    view.setUint8(at + four.length * 6 + i, s.length);
  });
  at += pad(four.length * 7);
  six.forEach((s, i) => {
    for (let w = 0; w < 4; w++) view.setUint32(at + i * 16 + w * 4, Number((s.start >> BigInt(96 - 32 * w)) & 0xffffffffn), true);
    view.setUint16(at + six.length * 16 + i * 2, s.label, true);
    view.setUint8(at + six.length * 18 + i, s.length);
  });
  return new Uint8Array(buffer);
}

// ---------- reading

export function readRanges(buffer: ArrayBuffer): Ranges | null {
  if (buffer.byteLength < 8) return null;
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== MAGIC) return null;
  const length = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length))) as Header;
  const pad = (n: number) => (n + 3) & ~3;
  const at4 = pad(8 + length);
  const at6 = at4 + pad(header.v4 * 7);
  return {
    header,
    start4: new Uint32Array(buffer, at4, header.v4),
    label4: new Uint16Array(buffer, at4 + header.v4 * 4, header.v4),
    length4: new Uint8Array(buffer, at4 + header.v4 * 6, header.v4),
    start6: new Uint32Array(buffer, at6, header.v6 * 4),
    label6: new Uint16Array(buffer, at6 + header.v6 * 16, header.v6),
    length6: new Uint8Array(buffer, at6 + header.v6 * 18, header.v6),
  };
}

/** The last stretch that starts at or before the address. */
function last(count: number, after: (i: number) => boolean): number {
  let low = 0;
  let high = count;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (after(mid)) high = mid;
    else low = mid + 1;
  }
  return low - 1;
}

export function findRange(r: Ranges, address: string): Match | null {
  const v4 = parseIpv4(address);
  let label: number;
  let prefix: string;
  if (v4 !== null) {
    const i = last(r.header.v4, (m) => r.start4[m] > v4);
    if (i < 0 || !(label = r.label4[i])) return null;
    const host = 32 - r.length4[i];
    prefix = `${formatIpv4(((v4 >>> host) << host) >>> 0)}/${r.length4[i]}`;
  } else {
    const words = parseIpv6(address);
    if (!words) return null;
    const i = last(r.header.v6, (m) => {
      for (let w = 0; w < 4; w++) if (r.start6[m * 4 + w] !== words[w]) return r.start6[m * 4 + w] > words[w];
      return false;
    });
    if (i < 0 || !(label = r.label6[i])) return null;
    const length = r.length6[i];
    const network = words.map((word, w) => {
      const bits = Math.min(32, Math.max(0, length - 32 * w));
      return bits === 0 ? 0 : ((word >>> (32 - bits)) << (32 - bits)) >>> 0;
    });
    prefix = `${formatIpv6(network)}/${length}`;
  }
  const [provider, service, region, edge] = r.header.labels[label];
  return { provider, listed_service: service, listed_region: region || null, region: edge ? "edge" : region, prefix };
}
