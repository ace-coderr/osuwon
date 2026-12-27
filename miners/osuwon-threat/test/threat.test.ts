import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { cleanHost, parseIndicator } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { loadedLists } from "../../../packages/feeds/test/helpers.ts";

const EICAR = "275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f";
const EMPTY = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const DNS: Record<string, { security?: string[]; plain: string[]; status?: number }> = {
  "malware.wicar.org": { security: ["0.0.0.0"], plain: ["208.94.116.246"] },
  "phish.example.test": { security: ["0.0.0.0"], plain: ["203.0.113.5"] },
  "wikipedia.org": { plain: ["185.15.58.224"] },
  "github.com": { plain: ["140.82.112.3"] },
  "ghost.example.test": { plain: [], status: 3 },
  "xn--bcher-kva.example": { plain: ["198.51.100.20"] },
};

function upstream(options: { dnsDown?: boolean; circlDown?: boolean } = {}) {
  const seen: string[] = [];
  const fetcher = async (raw: string) => {
    seen.push(raw);
    const url = new URL(raw);
    if (url.hostname.endsWith("cloudflare-dns.com")) {
      if (options.dnsDown) throw new TypeError("down");
      const row = DNS[url.searchParams.get("name")!] ?? { plain: ["192.0.2.50"] };
      const secure = url.hostname.startsWith("security.");
      if (row.status === 3) return new Response(JSON.stringify({ Status: 3 }), { status: 200 });
      const data = secure ? row.security ?? row.plain : row.plain;
      return new Response(JSON.stringify({ Status: 0, Answer: data.map((d) => ({ name: "x", type: 1, TTL: 60, data: d })) }), { status: 200 });
    }
    if (url.hostname === "hashlookup.circl.lu") {
      if (options.circlDown) return new Response("", { status: 502 });
      if (url.pathname.endsWith(EICAR)) return new Response(JSON.stringify({ FileName: "eicar.com", FileSize: "68", KnownMalicious: "malshare.com" }), { status: 200 });
      if (url.pathname.endsWith(EMPTY)) return new Response(JSON.stringify({ FileName: "./usr/lib/python3/requires.txt", FileSize: "0" }), { status: 200 });
      if (url.pathname.endsWith("/md5/44d88612fea8a8f36de82e1278abb02f")) return new Response(JSON.stringify({ FileName: "eicar.com", KnownMalicious: "malshare.com" }), { status: 200 });
      return new Response('{"message":"Non existing SHA-256"}', { status: 404 });
    }
    return new Response("unexpected host " + url.hostname, { status: 500 });
  };
  return { fetcher, seen };
}

let lists: Awaited<ReturnType<typeof loadedLists>>;
const ask = async (indicator: string, options: Parameters<typeof upstream>[0] = {}, kv?: any, method: "GET" | "POST" = "GET") => {
  lists ??= await loadedLists();
  const u = upstream(options);
  const env = { FETCHER: u.fetcher, LISTS: kv === null ? undefined : kv ?? lists };
  const req = method === "GET"
    ? new Request(`https://m.test/threat?indicator=${encodeURIComponent(indicator)}`)
    : new Request("https://m.test/threat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ indicator }) });
  const res = await miner.fetch(req, env);
  return { status: res.status, body: (await res.json()) as any, seen: u.seen };
};

test("golden: the four fixed scoring questions for this Intent", async () => {
  const expected: [string, boolean, string][] = [["8.8.8.8", false, "ipv4"], ["1.1.1.1", false, "ipv4"], ["185.220.101.4", true, "ipv4"], ["malware.wicar.org", true, "domain"]];
  for (const [key, malicious, kind] of expected) {
    const { status, body } = await ask(key);
    assert.equal(status, 200, key);
    assert.equal(await verifyEnvelope(body), true);
    assert.equal(body.result.malicious, malicious, key);
    assert.equal(body.result.indicator_type, kind);
    assert.equal(body.result.verdict, malicious ? "malicious" : "not_listed");
    assert.ok(body.result.evidence.length >= 1 && body.result.reason.length > 20);
    assert.equal(body.intent, "THREAT_INTELLIGENCE_INDICATOR");
  }
});

test("an address: IPsum decides, Tor exit alone does not, the reason names both", async () => {
  const bad = (await ask("185.220.101.4")).body.result;
  assert.match(bad.reason, /at least 2 independent blocklists/);
  assert.match(bad.reason, /Tor exit relay/);
  assert.deepEqual(bad.evidence.map((e: any) => [e.listed]), [[true], [true]]);
  const torOnly = (await ask("185.220.101.5")).body.result;
  assert.equal(torOnly.malicious, false);
  assert.match(torOnly.reason, /Tor exit relay, which alone is not counted/);
  const heavy = (await ask("45.9.148.1")).body.result;
  assert.equal(heavy.malicious, true);
  assert.match(heavy.reason, /at least 3 independent blocklists/);
  const priv = (await ask("192.168.1.10")).body.result;
  assert.equal(priv.malicious, false);
  assert.match(priv.reason, /private or reserved/);
});

test("a domain is judged by the security resolver, a missing name says so, a URL is reduced to its host", async () => {
  assert.equal((await ask("wikipedia.org")).body.result.malicious, false);
  const gone = (await ask("ghost.example.test")).body.result;
  assert.equal(gone.malicious, false);
  assert.match(gone.reason, /does not exist in DNS/);
  const viaUrl = (await ask("http://phish.example.test/login?x=1")).body.result;
  assert.equal(viaUrl.malicious, true);
  assert.equal(viaUrl.indicator, "phish.example.test");
  assert.match(viaUrl.reason, /A URL was given/);
  const defanged = (await ask("hxxp://malware[.]wicar[.]org/data")).body.result;
  assert.equal(defanged.malicious, true);
  assert.equal((await ask("MALWARE.WICAR.ORG.")).body.result.malicious, true);
  const ip = (await ask("http://185.220.101.4:8080/a")).body.result;
  assert.deepEqual([ip.indicator_type, ip.malicious], ["ipv4", true]);
  assert.equal((await ask("xn--bcher-kva.example")).status, 200);
});

test("a hash is judged by CIRCL's malicious flag: EICAR yes, the empty file no, an unknown digest no", async () => {
  const eicar = (await ask(EICAR)).body.result;
  assert.deepEqual([eicar.malicious, eicar.indicator_type], [true, "hash"]);
  assert.match(eicar.reason, /EICAR antivirus test file/);
  const upper = (await ask(EICAR.toUpperCase())).body.result;
  assert.equal(upper.malicious, true);
  assert.equal((await ask("44d88612fea8a8f36de82e1278abb02f")).body.result.malicious, true);
  const empty = (await ask(EMPTY)).body.result;
  assert.equal(empty.malicious, false);
  assert.match(empty.reason, /ordinary file/);
  const unknown = (await ask("a".repeat(64))).body.result;
  assert.equal(unknown.malicious, false);
  assert.match(unknown.reason, /no record/);
});

test("a CVE is judged by the KEV catalog", async () => {
  for (const [id, listed] of [["CVE-2021-44228", true], ["cve-2014-0160", true], ["CVE-2017-0144", true], ["CVE-2024-3094", false]] as const) {
    const r = (await ask(id)).body.result;
    assert.equal(r.malicious, listed, id);
    assert.equal(r.indicator_type, "cve");
  }
  assert.match((await ask("CVE-2021-44228")).body.result.reason, /added 2021-12-10/);
});

test("the same answer comes from POST with a JSON body", async () => {
  const g = await ask("185.220.101.4");
  const p = await ask("185.220.101.4", {}, undefined, "POST");
  assert.equal(p.status, 200);
  assert.deepEqual(p.body.result, g.body.result);
});

test("what is not covered is a typed 422 or 400, never a guess or a 5xx", async () => {
  for (const [text, code] of [["2606:4700:4700::1111", "unsupported_indicator"], ["APT29", "unsupported_indicator"], ["localhost", "unsupported_indicator"], ["not a thing at all", "unsupported_indicator"], ["ftp://x.example/a", "unsupported_indicator"], ["999.1.1.1", "unsupported_indicator"], ["", "invalid_input"], ["   ", "invalid_input"]] as const) {
    const { status, body } = await ask(text);
    assert.ok(status === 422 || status === 400, `${JSON.stringify(text)} -> ${status}`);
    assert.equal(body.error.code, code, text);
  }
  const missing = await miner.fetch(new Request("https://m.test/threat"), { LISTS: lists });
  assert.equal(missing.status, 400);
  assert.equal((await ask("a".repeat(2500))).status, 413);
});

test("hostile input never produces a 5xx other than a labelled upstream failure", async () => {
  const hostile = ["<script>alert(1)</script>", "../../etc/passwd", "a.b.c.d.e.f", "1.2.3.4/../../x", "http://[::1]/", "http://a@b@c.d/", "\u0000\u0001x.example", "x".repeat(300) + ".com", "%00.example", "http://.../", "...", "-.example", "a..b", "javascript:alert(1)", "{\"indicator\":1}", "CVE-2021-", "CVE-99999-1", "0".repeat(32), "ё".repeat(30) + ".рф", "[.]", "(((", "http://", "?", "#", "\\\\server\\share"];
  for (const text of hostile) {
    const { status, body } = await ask(text);
    assert.ok([200, 400, 413, 422].includes(status), `${JSON.stringify(text.slice(0, 40))} -> ${status}`);
    if (status !== 200) assert.ok(body.error?.code, text);
  }
});

test("an upstream or list failure is answered as not checked, never as safe", async () => {
  const empty = (await import("../../../packages/feeds/test/helpers.ts")).memoryKv();
  for (const [indicator, options, kv] of [["wikipedia.org", { dnsDown: true }, undefined], [EICAR, { circlDown: true }, undefined], ["185.220.101.4", {}, empty], ["CVE-2021-44228", {}, empty], ["185.220.101.4", {}, null]] as const) {
    const { status, body } = await ask(indicator, options, kv);
    assert.equal(status, 200, indicator);
    assert.deepEqual([body.result.malicious, body.result.verdict], [null, "not_checked"], indicator);
    assert.match(body.result.reason, /was not checked: .* This is not a finding that it is safe/);
    assert.ok(body.result.evidence.some((e: any) => e.checked === false) && body.limits.some((l: string) => l.startsWith("Not checked: ")));
    assert.equal(await verifyEnvelope(body), true);
  }
});

test("a lookup that hangs is given up on, and the question is still answered", async () => {
  lists ??= await loadedLists();
  const never = () => new Promise<never>(() => {});
  for (const [indicator, env] of [["wikipedia.org", { FETCHER: never, LISTS: lists }], [EICAR, { FETCHER: never, LISTS: lists }], ["185.220.101.4", { LISTS: { get: never, put: never } }]] as const) {
    const started = Date.now();
    const res = await miner.fetch(new Request(`https://m.test/threat?indicator=${indicator}`), { ...env, LIMIT_MS: 60 } as never);
    const body = (await res.json()) as any;
    assert.deepEqual([res.status, body.result.malicious], [200, null], indicator);
    assert.match(body.result.reason, /did not answer in time|has not been loaded/);
    assert.ok(Date.now() - started < 2000);
  }
});

test("a stale list is used and the answer says so", async () => {
  const kv = await loadedLists();
  const meta = JSON.parse(kv.data.get("meta:v1") as string);
  meta.ipsum.fetched_at = new Date(Date.now() - 100 * 3600_000).toISOString();
  await kv.put("meta:v1", JSON.stringify(meta));
  const { status, body } = await ask("185.220.101.4", {}, kv);
  assert.equal(status, 200);
  assert.equal(body.result.malicious, true);
  assert.ok(body.limits.some((l: string) => /100 hours old/.test(l)));
});

test("health reports list ages and no 5xx on an unknown path or method", async () => {
  lists ??= await loadedLists();
  const health = await (await miner.fetch(new Request("https://m.test/health"), { LISTS: lists })).json() as any;
  assert.equal(health.ok, true);
  assert.deepEqual(Object.keys(health.lists).sort(), ["ipsum", "kev", "tor"]);
  assert.ok(health.lists.ipsum.entries > 5000 && health.lists.ipsum.age_hours < 1);
  assert.equal((await miner.fetch(new Request("https://m.test/nope"), { LISTS: lists })).status, 404);
  assert.equal((await miner.fetch(new Request("https://m.test/threat", { method: "DELETE" }), { LISTS: lists })).status, 405);
});

test("indicator parsing", () => {
  assert.deepEqual(parseIndicator("  'Malware.WICAR.org' "), { kind: "domain", value: "malware.wicar.org", note: undefined });
  assert.equal(parseIndicator("https://example.com/a?b=c").value, "example.com");
  assert.equal(parseIndicator(EMPTY.toUpperCase()).hash, "sha256");
  assert.equal(parseIndicator("44d88612fea8a8f36de82e1278abb02f").hash, "md5");
  assert.equal(parseIndicator("3395856ce81f2b7382dee72602f798b642f14140").hash, "sha1");
  assert.equal(cleanHost("münchen.example"), "xn--mnchen-3ya.example");
  assert.equal(cleanHost("a_b.example"), "a_b.example");
  assert.equal(cleanHost("1.2.3.4.5"), null);
  assert.equal(cleanHost("example"), null);
});

test("the Worker only reads the lists: it has no scheduled handler and no cron", async () => {
  assert.equal((miner as any).scheduled, undefined);
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /crons = \[\]/);
});
