import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDomain, resolveA } from "../src/doh.ts";
import { eachIpLine, formatIpv4, isReserved, parseIpv4 } from "../src/ipv4.ts";
import type { KvStore } from "../src/kv.ts";
import { ageHours, buildIpTable, buildKev, KEYS, loadIpTable, loadKev, readMeta, refreshFeed } from "../src/lists.ts";
import { IpTable } from "../src/table.ts";
import { memoryKv } from "./helpers.ts";

const bytes = (s: string) => new TextEncoder().encode(s);

test("IPv4 parsing is strict", () => {
  assert.equal(parseIpv4("185.220.101.4"), 185 * 2 ** 24 + 220 * 2 ** 16 + 101 * 256 + 4);
  assert.equal(formatIpv4(parseIpv4("8.8.8.8")!), "8.8.8.8");
  for (const bad of ["1.2.3", "1.2.3.256", "01.2.3.4", "1.2.3.4.5", "a.b.c.d", "1.2.3.4 ", "", "::1", "1e2.1.1.1"]) assert.equal(parseIpv4(bad), null, bad);
  assert.equal(parseIpv4("255.255.255.255"), 2 ** 32 - 1);
});

test("reserved ranges", () => {
  for (const ip of ["10.1.2.3", "127.0.0.1", "192.168.0.9", "172.16.5.5", "169.254.1.1", "100.64.0.1", "224.0.0.1", "255.255.255.255", "0.1.2.3", "192.0.2.1", "198.51.100.7", "203.0.113.9"]) assert.equal(isReserved(parseIpv4(ip)!), true, ip);
  for (const ip of ["8.8.8.8", "1.1.1.1", "185.220.101.4", "172.32.0.1", "100.128.0.1"]) assert.equal(isReserved(parseIpv4(ip)!), false, ip);
});

test("the list reader takes counts, skips comments and counts malformed lines", () => {
  const seen: [string, number][] = [];
  const bad = eachIpLine(bytes("# comment\n1.2.3.4\t5\n5.6.7.8\r\n9.9.9.9   12  \nnot-an-ip\n300.1.1.1\n1.2.3\n10.0.0.1 x\n"), (ip, n) => seen.push([formatIpv4(ip), n]));
  assert.deepEqual(seen, [["1.2.3.4", 5], ["5.6.7.8", 1], ["9.9.9.9", 12]]);
  assert.equal(bad, 4);
  const last: [string, number][] = [];
  eachIpLine(bytes("7.7.7.7\t2"), (ip, n) => last.push([formatIpv4(ip), n]));
  assert.deepEqual(last, [["7.7.7.7", 2]], "a last line with no newline is read");
});

test("the table finds every address it holds and nothing else", () => {
  const map = new Map<number, number>();
  const added: number[] = [];
  let x = 12345;
  for (let i = 0; i < 5000; i++) {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    if (x === 0) continue;
    map.set(x, (i % 250) + 1);
    added.push(x);
  }
  const table = IpTable.fromEntries(map);
  assert.equal(table.size, map.size);
  assert.equal(table.bytes.length, map.size * 5);
  for (const ip of added) assert.equal(table.get(ip), map.get(ip), `address ${ip} wrong`);
  assert.equal(table.get(0), 0);
  assert.equal(table.get(parseIpv4("203.0.113.77")!), 0);
  assert.equal(table.get(0xffffffff), 0);
  // The stored bytes read back to the same table, in ascending order.
  const again = IpTable.from(table.bytes.slice().buffer);
  assert.equal(again.size, table.size);
  let last = -1;
  for (const [ip, count] of again.entries()) {
    assert.ok(ip > last, "ascending, no repeats");
    last = ip;
    assert.equal(count, map.get(ip));
  }
});

test("counts clamp to 1-255, address 0 is dropped, an empty table answers 0, a bad length is refused", () => {
  const t = IpTable.fromEntries(new Map([[parseIpv4("1.1.1.2")!, 3], [parseIpv4("1.1.1.3")!, 9999], [parseIpv4("1.1.1.4")!, -4], [0, 5]]));
  assert.equal(t.size, 3);
  assert.deepEqual([t.get(parseIpv4("1.1.1.2")!), t.get(parseIpv4("1.1.1.3")!), t.get(parseIpv4("1.1.1.4")!)], [3, 255, 1]);
  assert.equal(IpTable.fromEntries(new Map()).get(parseIpv4("1.1.1.1")!), 0);
  assert.throws(() => new IpTable(new Uint8Array(7)));
});

const KEV_CSV = `cveID,vendorProject,product,vulnerabilityName,dateAdded,shortDescription,requiredAction,dueDate,knownRansomwareCampaignUse,forensicTriage,notes,cwes
CVE-2021-44228,Apache,Log4j2,"Apache Log4j2 Remote Code Execution Vulnerability",2021-12-10,"Apache Log4j2 contains a vulnerability, in JNDI, that lets attackers run code.","Apply updates.",2021-12-24,Known,,"https://example.test/a, https://example.test/b",CWE-20
CVE-2014-0160,OpenSSL,"OpenSSL, the library","OpenSSL Information Disclosure Vulnerability",2022-05-04,"Heartbleed.","Apply updates.",2022-05-25,Unknown,,,CWE-119
CVE-2017-0144,Microsoft,SMBv1,"Microsoft SMBv1 Remote Code Execution",2021-11-03,"EternalBlue.","Apply updates.",2022-05-03,Known,,,CWE-20
garbage line
`;

test("the KEV reader takes id, date, vendor and product, also from quoted fields with commas", () => {
  const { text, entries } = buildKev(bytes(KEV_CSV));
  assert.equal(entries, 3);
  const rows = text.split("\n").map((l) => l.split("\t"));
  assert.deepEqual(rows[0], ["CVE-2021-44228", "2021-12-10", "Apache", "Log4j2"]);
  assert.deepEqual(rows[1], ["CVE-2014-0160", "2022-05-04", "OpenSSL", "OpenSSL, the library"]);
});

const feedFetcher = (bodies: Record<string, string | number>) => async (url: string) => {
  const u = new URL(url);
  const hit = bodies[u.hostname + u.pathname] ?? bodies[u.hostname];
  if (typeof hit === "number") return new Response("", { status: hit });
  if (hit === undefined) throw new TypeError("down");
  return new Response(hit, { status: 200 });
};

// The real level files are bare addresses, one per line: levels/3.txt holds the addresses that are also in levels/2.txt on 3 or more lists.
const L2 = "raw.githubusercontent.com/stamparm/ipsum/master/levels/2.txt";
const L3 = "raw.githubusercontent.com/stamparm/ipsum/master/levels/3.txt";
const ipsumText = Array.from({ length: 6000 }, (_, i) => `${20 + (i % 150)}.${(i * 7) % 256}.${(i * 13) % 256}.${(i % 250) + 1}`).join("\n") + "\n185.220.101.4\n45.9.148.1\n";

test("a refresh stores the table and rows, the next read finds them, and a bad download keeps the old copy", async () => {
  const kv = memoryKv();
  const ok = await refreshFeed(kv, "ipsum", feedFetcher({ [L2]: ipsumText, [L3]: "45.9.148.1\n" }), new Date("2026-12-21T03:17:00Z"));
  assert.equal(ok.ok, true);
  const table = await loadIpTable(kv, "ipsum");
  assert.equal(table!.get(parseIpv4("185.220.101.4")!), 2, "in the level-2 file only: at least 2");
  assert.equal(table!.get(parseIpv4("45.9.148.1")!), 3, "also in the level-3 file: at least 3");
  assert.equal(table!.get(parseIpv4("8.8.8.8")!), 0);
  const meta = await readMeta(kv);
  assert.equal(meta.ipsum!.fetched_at, "2026-12-21T03:17:00.000Z");
  assert.match(meta.ipsum!.sha256, /^[0-9a-f]{64}$/);
  assert.equal(ageHours(meta.ipsum, Date.parse("2026-12-21T09:17:00Z")), 6);

  const before = kv.data.get(KEYS.ipsum);
  for (const bodies of [{ "raw.githubusercontent.com": 503 }, { "raw.githubusercontent.com": "<html>moved</html>" }, {}, { "raw.githubusercontent.com": "1.2.3.4\n" }, { [L2]: ipsumText, [L3]: 503 }]) {
    const bad = await refreshFeed(kv, "ipsum", feedFetcher(bodies as any));
    assert.equal(bad.ok, false);
  }
  assert.equal(kv.data.get(KEYS.ipsum), before, "the stored copy is untouched by every failed refresh");

  const kev = await refreshFeed(kv, "kev", feedFetcher({ "www.cisa.gov": KEV_CSV }));
  assert.equal(kev.ok, false, "three rows is below the floor, so a damaged download is not stored");
  const rows = Array.from({ length: 600 }, (_, i) => `CVE-2020-${1000 + i},V,P,"N",2021-01-01,"d","a",2021-02-01,Unknown,,,CWE-1`).join("\n");
  assert.equal((await refreshFeed(kv, "kev", feedFetcher({ "www.cisa.gov": "cveID,x\n" + rows + "\n" + KEV_CSV.split("\n").slice(1).join("\n") }))).ok, true);
  const map = await loadKev(kv);
  assert.equal(map!.get("CVE-2014-0160")!.vendor, "OpenSSL");
  assert.equal(map!.has("CVE-2024-3094"), false);
});

test("the list downloader accepts only its allow-listed hosts", async () => {
  const kv = memoryKv();
  const seen: string[] = [];
  await refreshFeed(kv, "tor", async (url: string) => { seen.push(url); return new Response("", { status: 500 }); });
  assert.deepEqual(seen, ["https://check.torproject.org/torbulkexitlist"]);
});

const dns = (table: Record<string, { security?: string[]; plain?: string[]; status?: number; secStatus?: number }>) => async (raw: string) => {
  const url = new URL(raw);
  const name = url.searchParams.get("name")!;
  const row = table[name] ?? { plain: [], status: 3, security: [], secStatus: 3 };
  const secure = url.hostname === "security.cloudflare-dns.com";
  const addresses = secure ? row.security ?? row.plain ?? [] : row.plain ?? [];
  const status = secure ? row.secStatus ?? row.status ?? 0 : row.status ?? 0;
  return new Response(JSON.stringify({ Status: status, Answer: addresses.map((data) => ({ name, type: 1, TTL: 60, data })) }), { status: 200 });
};

test("a blocked name answers 0.0.0.0 on the security resolver and normally on the control; a missing name is neither", async () => {
  const f = dns({ "bad.test": { security: ["0.0.0.0"], plain: ["208.94.116.246"] }, "good.test": { plain: ["93.184.216.34"] }, "gone.test": { status: 3, plain: [] } });
  const bad = await checkDomain("bad.test", f);
  assert.deepEqual([bad.blocked, bad.missing, bad.addresses], [true, false, ["208.94.116.246"]]);
  const good = await checkDomain("good.test", f);
  assert.deepEqual([good.blocked, good.missing], [false, false]);
  const gone = await checkDomain("gone.test", f);
  assert.deepEqual([gone.blocked, gone.missing], [false, true]);
});

test("a resolver that fails, answers badly or sends non-JSON is a typed 503, never a throw of another kind", async () => {
  for (const f of [async () => { throw new TypeError("down"); }, async () => new Response("", { status: 500 }), async () => new Response("<html>", { status: 200 }), async () => new Response("{}", { status: 200 })]) {
    await assert.rejects(resolveA("x.test", "security", f as any), (e: any) => e.name === "MinerError" && [502, 503].includes(e.status));
  }
});

test("a table sized from the first file still holds addresses that only the second file has", () => {
  const many = Array.from({ length: 3000 }, (_, i) => `${30 + (i >> 8)}.${i & 255}.1.1`).join("\n");
  const only = Array.from({ length: 4000 }, (_, i) => `${100 + (i >> 8)}.${i & 255}.2.2`).join("\n");
  const table = buildIpTable([{ bytes: bytes(many), floor: 2 }, { bytes: bytes(only + "\n" + many.split("\n")[0]), floor: 3 }]);
  assert.equal(table.get(parseIpv4("30.5.1.1")!), 2);
  assert.equal(table.get(parseIpv4("30.0.1.1")!), 3, "an address in both files takes the higher floor");
  assert.equal(table.get(parseIpv4("103.200.2.2")!), 3);
  assert.equal(table.get(parseIpv4("9.9.9.9")!), 0);
});
