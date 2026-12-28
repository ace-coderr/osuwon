import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { mailDomain, organisational, readDmarc, readSpf } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const TYPE: Record<string, number> = { A: 1, MX: 15, TXT: 16 };
let caller = 0;
const ask = async (query: string, zone: Record<string, string[]> | null) => {
  const env = {
    FETCHER: async (url: string) => {
      const u = new URL(url), name = u.searchParams.get("name")!, type = u.searchParams.get("type")!;
      if (!zone) return new Response("no", { status: 500 });
      const exists = Object.keys(zone).some((k) => k.startsWith(`${name}/`));
      const records = zone[`${name}/${type}`] ?? [];
      return new Response(JSON.stringify({ Status: exists ? 0 : 3, Answer: records.map((data) => ({ name, type: TYPE[type], TTL: 60, data: type === "TXT" ? `"${data}"` : data })) }));
    },
  };
  const res = await worker.fetch(new Request(`https://m.test/mailguard${query}`, { headers: { "cf-connecting-ip": `10.0.3.${++caller}` } }), env);
  return { status: res.status, body: (await res.json()) as any };
};
const zone = {
  "example.test/MX": ["10 mx.example.test."],
  "example.test/TXT": ["v=spf1 -all"],
  "_dmarc.example.test/TXT": ["v=DMARC1; p=reject; sp=quarantine"],
  "news.example.test/A": ["192.0.2.1"],
};

test("SPF, DMARC and MX are read, and DKIM is not judged without a selector", async () => {
  const { body } = await ask("?domain=example.test&record_type=MX", zone);
  assert.deepEqual([body.result.lookup_ok, body.result.spf.all, body.result.dmarc.policy, body.result.mx.hosts[0].host, body.result.protection], [true, "-all", "reject", "mx.example.test", "enforced"]);
  assert.equal(body.result.dkim.checked, false);
  assert.equal(await verifyEnvelope(body), true);
});

test("a subdomain takes its parent's subdomain policy", async () => {
  const { body } = await ask("?domain=news.example.test&record_type=A", zone);
  assert.deepEqual([body.result.dmarc.policy, body.result.dmarc.inherited_from, body.result.spf.present], ["quarantine", "example.test", false]);
});

test("a name that does not exist has no records and no protection level", async () => {
  const { body } = await ask("?domain=nothing.invalid&record_type=MX", zone);
  assert.deepEqual([body.result.lookup_ok, body.result.status, body.result.protection], [false, "NXDOMAIN", null]);
});

test("a resolver that fails is an error, never 'no records'", async () => {
  const { status, body } = await ask("?domain=example.test&record_type=MX", null);
  assert.ok(status >= 500);
  assert.equal(body.result, undefined);
});

test("domains and records are read strictly", () => {
  assert.equal(mailDomain("Someone@Example.COM"), "example.com");
  assert.equal(mailDomain("https://example.com/path"), "example.com");
  assert.throws(() => mailDomain("localhost"));
  assert.throws(() => mailDomain("192.0.2.1"));
  assert.equal(organisational("a.b.example.co.uk"), "example.co.uk");
  assert.equal(organisational("example.co.uk"), null);
  assert.equal(readSpf(["v=spf1 -all", "v=spf1 +all"]).valid, false);
  assert.equal(readDmarc(["v=DMARC1; p=none", "v=DMARC1; p=reject"]).present, false);
});

test("SPF and DMARC are record types, each looked up where it lives", async () => {
  const spf = (await ask("?domain=example.test&record_type=spf", zone)).body.result;
  assert.deepEqual([spf.lookup_ok, spf.record_type, spf.records], [true, "SPF", ["v=spf1 -all"]]);
  assert.match(spf.reason, /^The SPF lookup for example\.test succeeded \(NOERROR\): its SPF record is "v=spf1 -all"\./);
  const dmarc = (await ask("?domain=example.test&record_type=DMARC", zone)).body;
  assert.deepEqual([dmarc.result.lookup_ok, dmarc.result.records], [true, ["v=DMARC1; p=reject; sp=quarantine"]]);
  assert.match(dmarc.sources[0].url, /name=_dmarc\.example\.test&type=TXT$/);
});

test("a missing record and a missing domain are said in the first sentence", async () => {
  const none = (await ask("?domain=news.example.test&record_type=DMARC", zone)).body.result;
  assert.deepEqual([none.lookup_ok, none.records, none.dmarc.inherited_from], [false, [], "example.test"]);
  assert.match(none.reason, /^The DMARC lookup for news\.example\.test did not succeed \(NXDOMAIN\): there is no _dmarc\.news\.example\.test.*the policy of example\.test applies\./);
  const spf = (await ask("?domain=news.example.test&record_type=SPF", zone)).body.result;
  assert.match(spf.reason, /^The SPF lookup for news\.example\.test succeeded \(NOERROR\): news\.example\.test has no SPF record\./);
  const gone = (await ask("?domain=nothing.invalid&record_type=SPF", zone)).body.result;
  assert.equal(gone.reason, "The SPF lookup for nothing.invalid did not succeed (NXDOMAIN): the domain does not exist in DNS, so there is nothing to find.");
});

test("a record type that is neither a DNS type nor a mail record is refused", async () => {
  assert.equal((await ask("?domain=example.test&record_type=DKIM", zone)).status, 400);
});

test("91 TXT records and several MX hosts give one answer in any order", async () => {
  const spf = "v=spf1 include:spf.example.net -all";
  const txt = [...Array.from({ length: 90 }, (_, i) => `token-${String(i).padStart(2, "0")}=x`), spf];
  const hosts = ["10 b.mx.example.test.", "5 c.mx.example.test.", "10 a.mx.example.test."];
  const turned = <T,>(list: T[], n: number) => [...list.slice(n % list.length), ...list.slice(0, n % list.length)].reverse();
  const seen = new Set<string>();
  for (let n = 0; n < 7; n++) {
    const many = { "many.test/MX": turned(hosts, n), "many.test/TXT": n ? turned(txt, n * 13) : txt, "_dmarc.many.test/TXT": ["v=DMARC1; p=reject"] };
    const { body } = await ask("?domain=many.test&record_type=TXT", many);
    assert.equal(body.result.spf.record, spf);
    assert.equal(body.result.records.length, 30);
    assert.equal(body.result.records[0], spf);
    assert.match(body.result.reason, /Showing 30 of 91 TXT records, SPF first\./);
    assert.deepEqual(body.result.mx.hosts.map((h: any) => h.host), ["c.mx.example.test", "a.mx.example.test", "b.mx.example.test"]);
    assert.equal(await verifyEnvelope(body), true);
    seen.add(body.sha256);
  }
  assert.equal(seen.size, 1);
});
