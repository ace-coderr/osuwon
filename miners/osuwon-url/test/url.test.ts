import { test } from "node:test";
import assert from "node:assert/strict";
import miner from "../src/index.ts";
import { deceptiveUserinfo, eicarFile, parseTarget } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { loadedLists, memoryKv } from "../../../packages/feeds/test/helpers.ts";

const DNS: Record<string, { security?: string[]; plain: string[]; status?: number }> = {
  "malware.wicar.org": { security: ["0.0.0.0"], plain: ["208.94.116.246"] },
  "www.google.com": { plain: ["142.251.39.142"] },
  "example.com": { plain: ["104.20.23.154", "172.66.147.243"] },
  "secure.eicar.org": { plain: ["89.238.73.97"] },
  "shared.example.test": { plain: ["45.9.148.1"] },
  "pairs.example.test": { plain: ["185.220.101.4"] },
  "gone.example.test": { plain: [], status: 3 },
  "example.net": { plain: ["93.184.216.34"] },
};

function upstream(down = false) {
  const seen: string[] = [];
  const fetcher = async (raw: string) => {
    seen.push(raw);
    const url = new URL(raw);
    if (down) throw new TypeError("down");
    const row = DNS[url.searchParams.get("name")!] ?? { plain: ["192.0.2.50"] };
    if (row.status === 3) return new Response(JSON.stringify({ Status: 3 }), { status: 200 });
    const data = url.hostname.startsWith("security.") ? row.security ?? row.plain : row.plain;
    return new Response(JSON.stringify({ Status: 0, Answer: data.map((d) => ({ name: "x", type: 1, TTL: 60, data: d })) }), { status: 200 });
  };
  return { fetcher, seen };
}

let lists: Awaited<ReturnType<typeof loadedLists>>;
const ask = async (url: string, options: { down?: boolean; kv?: any } = {}) => {
  lists ??= await loadedLists();
  const u = upstream(options.down);
  const res = await miner.fetch(new Request(`https://m.test/url-scan?url=${encodeURIComponent(url)}`), { FETCHER: u.fetcher, LISTS: options.kv === null ? undefined : options.kv ?? lists });
  return { status: res.status, body: (await res.json()) as any, seen: u.seen };
};

test("golden: the three fixed scoring questions for this Intent", async () => {
  const expected: [string, boolean][] = [["https://www.google.com/", true], ["https://example.com/", true], ["http://malware.wicar.org/data/eicar.com", false]];
  for (const [url, safe] of expected) {
    const { status, body } = await ask(url);
    assert.equal(status, 200, url);
    assert.equal(await verifyEnvelope(body), true);
    assert.equal(body.result.safe, safe, url);
    assert.equal(body.result.verdict, safe ? "safe" : "unsafe");
    assert.ok(body.result.checks.length >= 4 && body.result.reason.length > 20);
    assert.equal(body.intent, "URL_SCAN_VERDICT");
  }
});

test("the unsafe verdict names every check that flagged it", async () => {
  const r = (await ask("http://malware.wicar.org/data/eicar.com")).body.result;
  assert.match(r.reason, /EICAR antivirus test file \(eicar\.com\)/);
  assert.match(r.reason, /Cloudflare's security resolver blocks malware\.wicar\.org/);
  const flagged = r.checks.filter((c: any) => c.flagged).map((c: any) => c.check);
  assert.deepEqual(flagged, ["link rules: EICAR antivirus test file", "Cloudflare security DNS"]);
});

test("rules on the link: EICAR files on a clean host, a hidden address before the @", async () => {
  const eicar = (await ask("https://secure.eicar.org/eicar.com.txt")).body.result;
  assert.equal(eicar.safe, false);
  assert.match(eicar.reason, /EICAR/);
  assert.equal((await ask("https://secure.eicar.org/EICARCOM2.ZIP")).body.result.safe, false);
  assert.equal((await ask("https://secure.eicar.org/about")).body.result.safe, true);
  const trick = (await ask("http://paypal.com@example.net/login")).body.result;
  assert.equal(trick.safe, false);
  assert.match(trick.reason, /real host is example\.net/);
  assert.equal((await ask("https://user:pass@example.net/")).body.result.safe, true, "ordinary credentials are not deception");
  assert.equal(deceptiveUserinfo("www.paypal.com"), true);
  assert.equal(deceptiveUserinfo("alice"), false);
  assert.equal(deceptiveUserinfo("https://bank.example"), true);
  assert.equal(eicarFile("/a/b/eicar.com"), "eicar.com");
  assert.equal(eicarFile("/a/eicar.com/"), "eicar.com");
  assert.equal(eicarFile("/eicar.com.exe"), null);
});

test("the IPsum host check: a typed address needs 2 lists, an address behind a name needs 3", async () => {
  const literal = (await ask("http://185.220.101.4/x")).body.result;
  assert.equal(literal.safe, false);
  assert.match(literal.reason, /on at least 2 blocklists aggregated by IPsum/);
  const heavy = (await ask("http://shared.example.test/")).body.result;
  assert.equal(heavy.safe, false);
  assert.match(heavy.reason, /resolves to 45\.9\.148\.1, which is on at least 3 blocklists/);
  const weak = (await ask("http://pairs.example.test/")).body.result;
  assert.equal(weak.safe, true, "one address on only 2 lists behind a name is too weak to condemn the name");
  assert.equal((await ask("http://8.8.8.8/")).body.result.safe, true);
  const priv = (await ask("http://192.168.0.1/admin")).body.result;
  assert.equal(priv.safe, true);
  assert.match(priv.reason, /private or reserved/);
});

test("a name that does not exist, a link with no scheme and a defanged link", async () => {
  const gone = (await ask("http://gone.example.test/")).body.result;
  assert.equal(gone.safe, true);
  assert.match(gone.reason, /does not exist in DNS/);
  assert.equal((await ask("example.com/path")).body.result.safe, true);
  assert.equal((await ask("hxxp://malware[.]wicar[.]org/x")).body.result.safe, false);
  assert.equal((await ask("HTTPS://EXAMPLE.COM:443/Path?q=1#frag")).body.result.host, "example.com");
});

test("what is not covered is a typed 422 or 400, and hostile input never gives a 5xx", async () => {
  for (const [text, code] of [["ftp://example.com/x", "unsupported_url"], ["file:///etc/passwd", "unsupported_url"], ["javascript:alert(1)", "unsupported_url"], ["http://[2606:4700::1111]/", "unsupported_url"], ["", "invalid_input"], ["http://", "invalid_input"], ["not a url", "invalid_input"], ["http://localhost/", "invalid_input"], ["http://999.1.1.1/", "invalid_input"]] as const) {
    const { status, body } = await ask(text);
    assert.ok(status === 400 || status === 422, `${JSON.stringify(text)} -> ${status}`);
    assert.equal(body.error.code, code, text);
  }
  const hostile = ["<script>x</script>", "http://a@b@c.example/", "http://exa mple.com/", "http://" + "a".repeat(300) + ".com/", "http://example.com/" + "x".repeat(3000), "\u0000http://x.example", "http://.../", "//example.com", "http://-.example/", "data:text/html,<b>", "mailto:a@b.example", "http://example.com:99999/", "%00", "http://１２７.0.0.1/"];
  for (const text of hostile) {
    const { status, body } = await ask(text);
    assert.ok([200, 400, 413, 422].includes(status), `${JSON.stringify(text.slice(0, 40))} -> ${status}`);
    if (status !== 200) assert.ok(body.error?.code, text);
  }
  assert.equal((await ask("x".repeat(5000))).status, 413);
});

test("a resolver or list that is down is a labelled retryable 503", async () => {
  const dns = await ask("https://example.com/", { down: true });
  assert.equal(dns.status, 503);
  assert.deepEqual([dns.body.error.code, dns.body.error.retryable], ["unavailable", true]);
  assert.equal((await ask("https://example.com/", { kv: memoryKv() })).status, 503);
  assert.equal((await ask("https://example.com/", { kv: null })).status, 503);
  // A typed IP needs no resolver, so a resolver outage does not touch it.
  assert.equal((await ask("http://8.8.8.8/", { down: true })).status, 200);
});

test("with no list to read, a link the other checks flag is still called unsafe, and no other link is called safe", async () => {
  const flagged = await ask("https://paypal.com@example.com/", { kv: memoryKv() });
  assert.equal(flagged.status, 200);
  assert.equal(flagged.body.result.safe, false);
  assert.ok(flagged.body.limits.some((l: string) => /IPsum list could not be read/.test(l)));
  assert.equal((await ask("https://example.com/", { kv: memoryKv() })).status, 503);
});

test("a stale list is used and the answer says so; health shows the list", async () => {
  const kv = await loadedLists();
  const meta = JSON.parse(kv.data.get("meta:v1") as string);
  meta.ipsum.fetched_at = new Date(Date.now() - 80 * 3600_000).toISOString();
  await kv.put("meta:v1", JSON.stringify(meta));
  const { status, body } = await ask("https://example.com/", { kv });
  assert.equal(status, 200);
  assert.ok(body.limits.some((l: string) => /80 hours old/.test(l)));
  const health = (await (await miner.fetch(new Request("https://m.test/health"), { LISTS: kv })).json()) as any;
  assert.deepEqual(Object.keys(health.lists), ["ipsum"]);
});

test("link parsing", () => {
  const t = parseTarget("  HTTPS://User@Example.COM:8443/A/b%20c?x=1  ");
  assert.deepEqual([t.scheme, t.host, t.userinfo, t.path, t.ip], ["https:", "example.com", "User", "/A/b%20c", null]);
  assert.equal(parseTarget("example.com").schemeAdded, true);
  assert.equal(parseTarget("http://1.2.3.4/").ip, 1 * 2 ** 24 + 2 * 2 ** 16 + 3 * 256 + 4);
  assert.equal(parseTarget("example.com:8080/x").host, "example.com");
});

test("the Worker only reads the list: it has no scheduled handler and no cron", async () => {
  assert.equal((miner as any).scheduled, undefined);
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8"), /crons = \[\]/);
});

test("a host with characters DNS does not carry is refused before any lookup", async () => {
  for (const text of ["http://a$b.example/", "http://(x).example/", "http://a'b.example/", "http://a=b.example/", "http://a;b.example/", "http://a`b.example/", "http://a,b.example/", "http://a+b.example/", "http://a&b.example/", "http://-a.example/", "http://a-.example/", "http://a..example/"]) {
    const { status, body, seen } = await ask(text);
    assert.equal(status, 400, text);
    assert.equal(body.error.code, "invalid_input");
    assert.deepEqual(seen, [], `no lookup may be made for ${text}`);
  }
});

test("every address behind a name is checked, in whatever order they come", async () => {
  const addresses = [...Array.from({ length: 24 }, (_, i) => `192.0.2.${i + 1}`), "45.9.148.1"];
  const seen = new Set<string>();
  for (const plain of [addresses, [...addresses].reverse(), [...addresses.slice(9), ...addresses.slice(0, 9)]]) {
    DNS["many.example.test"] = { plain };
    const { body } = await ask("http://many.example.test/");
    assert.equal(body.result.safe, false);
    assert.match(body.result.reason, /resolves to 45\.9\.148\.1/);
    assert.equal(await verifyEnvelope(body), true);
    seen.add(body.sha256);
  }
  assert.equal(seen.size, 1);
});
