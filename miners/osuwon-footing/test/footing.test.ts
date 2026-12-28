import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { txtValue, TYPES } from "../src/dns.ts";
import worker from "../src/index.ts";
import { awsRegion } from "../src/logic.ts";
import { buildRanges, findRange, readRanges } from "../src/ranges.ts";
import { isSubdomain, parseDomain, parseDomains, parseSpf, readDomains } from "../src/logic.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { findProviders, matchRecord } from "../src/providers.ts";
import { DATASET, impact, type Dataset, type Link } from "../src/impact.ts";
import { CASES, SAVED, findCase, findIncident, linkCase, rewind, type Incident } from "../src/rewind.ts";

type Zone = Record<string, string[]>;

/** A resolver that answers from a table keyed "TYPE name". A key with an array of records; CNAME lines read "cname:owner>target". */
function resolver(zone: Zone, asked: string[] = [], down = false) {
  return async (url: string) => {
    const u = new URL(url);
    const name = u.searchParams.get("name")!;
    const type = u.searchParams.get("type")! as keyof typeof TYPES;
    asked.push(`${type} ${name}`);
    if (down) return new Response("", { status: 500 });
    const lines = zone[`${type} ${name}`];
    const exists = Object.keys(zone).some((k) => k.split(" ")[1] === name);
    const Answer = (lines ?? []).map((line) => {
      if (line.startsWith("cname:")) {
        const [owner, target, ttl] = line.slice(6).split(">");
        return { name: owner, type: 5, data: `${target}.`, TTL: ttl ? Number(ttl) : undefined };
      }
      return { name, type: TYPES[type], data: type === "TXT" ? `"${line}"` : line };
    });
    return new Response(JSON.stringify({ Status: exists ? 0 : 3, Answer }), { status: 200 });
  };
}

const ZONE: Zone = {
  "NS alpha.org": ["ada.ns.cloudflare.com.", "bob.ns.cloudflare.com."],
  "MX alpha.org": ["0 alpha-org.mail.protection.outlook.com."],
  "TXT alpha.org": ["v=spf1 include:_spf.alpha.org ip4:203.0.113.0/24 -include:sendgrid.net ~all", "google-site-verification=abc", "some-token=123"],
  "TXT _spf.alpha.org": ["v=spf1 include:spf.protection.outlook.com include:amazonses.com include:_spf.alpha.org -all"],
  "A www.alpha.org": ["cname:www.alpha.org>www.alpha.org.edgekey.net", "cname:www.alpha.org.edgekey.net>e1.a.akamaiedge.net"],
  "NS beta.com.au": ["ns-12.awsdns-01.com."],
  "MX beta.com.au": ["10 au-smtp-inbound-1.mimecast.com."],
  "TXT beta.com.au": ["v=spf1 include:au._netblocks.mimecast.com include:mail.example-sender.net -all", "google-site-verification=def", "MS=ms123"],
  "TXT mail.example-sender.net": ["v=spf1 ip4:198.51.100.1 -all"],
  "A www.beta.com.au": ["cname:www.beta.com.au>d1.cloudfront.net"],
};

const call = async (path: string, zone = ZONE, init?: RequestInit, down = false) => {
  const asked: string[] = [];
  const res = await worker.fetch(new Request(`https://osuwon-footing.test${path}`, init), { FETCHER: resolver(zone, asked, down) });
  return { res, asked, body: (await res.json()) as any };
};

test("providers are matched on whole labels only", () => {
  assert.equal(matchRecord("ns", "ada.ns.cloudflare.com")?.vendor, "Cloudflare");
  assert.equal(matchRecord("ns", "evilns.cloudflare.com.attacker.net"), null);
  assert.equal(matchRecord("mx", "notpphosted.com"), null);
  assert.equal(matchRecord("ns", "ns-1.awsdns-22.co.uk")?.service, "Amazon Route 53");
  assert.equal(matchRecord("mx", "inbound-smtp.us-east-1.amazonaws.com")?.service, "Amazon SES");
  assert.equal(matchRecord("cname", "x.elb.amazonaws.com")?.service, "Amazon Web Services hosting");
  assert.equal(matchRecord("txt", "v=spf1 ms=1"), null);
  assert.ok(findProviders("aws").length > 1);
  assert.equal(findProviders("amaz").length, 0);
});

test("domains are cleaned or refused", () => {
  assert.equal(parseDomain("HTTPS://www.Example.org/a?b"), "example.org");
  assert.equal(parseDomain("www.com.au.example.org."), "com.au.example.org");
  assert.deepEqual(parseDomains("a.org, a.org b.org;c.org"), ["a.org", "b.org", "c.org"]);
  assert.equal(isSubdomain("woolworths.com.au"), false);
  assert.equal(isSubdomain("health.nsw.gov.au"), false);
  assert.equal(isSubdomain("shop.woolworths.com.au"), true);
  for (const bad of ["a@b.org", "localhost", "10.0.0.1", "com.au", "nodot", "x.local", "a b", "http://[::1]/", "_dmarc.a.org"]) assert.throws(() => parseDomains(bad), bad);
  assert.throws(() => parseDomains("a.org b.org c.org d.org e.org f.org g.org"), /limit is 6/);
});

test("only SPF terms that permit a sender are read", () => {
  const spf = parseSpf("v=spf1 +include:a.net -include:b.net ~include:c.net ?include:d.net a:mail.e.net ip4:1.2.3.4 include:%{d}.f.net redirect=g.net");
  assert.deepEqual(spf.includes, ["a.net"]);
  assert.deepEqual(spf.hosts, [{ term: "a:mail.e.net", host: "mail.e.net" }]);
  assert.equal(spf.redirect, "g.net");
  assert.deepEqual(spf.macros, [{ term: "include:%{d}.f.net", suffix: "f.net" }]);
  assert.equal(parseSpf("v=spf1 redirect=g.net -all").redirect, null);
  assert.equal(txtValue('"abc" "d\\"e"'), 'abcd"e');
});

test("shared providers carry each record, the time and a strength", async () => {
  const { res, body, asked } = await call("/footing?domains=alpha.org,beta.com.au");
  assert.equal(res.status, 200);
  assert.ok(await verifyEnvelope(body));
  const r = body.result;
  const link = (domain: string, provider: string) => r.map.links.find((l: any) => l.from === `org:${domain}` && l.to === `provider:${provider}`);
  const by = (name: string) => r.shared.find((s: any) => s.provider === name);
  assert.deepEqual(by("Amazon").domains, ["alpha.org", "beta.com.au"]);
  assert.equal(by("Amazon").strength, "authorised to send email");
  assert.equal(by("Google").strength, "verified at some point");
  assert.equal(by("Microsoft").strength, "verified at some point");
  assert.equal(by("Akamai"), undefined);
  // Every shared provider is backed, for each domain named, by a record listed under that domain.
  for (const s of r.shared) for (const domain of s.domains) {
    const org = r.organisations.find((o: any) => o.domain === domain);
    assert.ok(org.read_at && org.records.some((f: any) => f.provider === s.provider && f.record && f.strength), `${s.provider} at ${domain}`);
  }
  const alpha = r.organisations[0];
  assert.equal(link("alpha.org", "microsoft").strength, "in use now");
  assert.equal(link("alpha.org", "akamai").strength, "in use now");
  assert.equal(link("alpha.org", "twilio"), undefined, "a refused sender is not authorised");
  assert.deepEqual(alpha.records.find((f: any) => f.service === "Amazon SES").via, ["alpha.org", "_spf.alpha.org"]);
  assert.deepEqual(alpha.unrecognised_txt, ["some-token=123"]);
  assert.deepEqual(by("Microsoft").in_use_now, ["alpha.org"]);
  assert.deepEqual(by("Microsoft").verification_record_only, ["beta.com.au"]);
  assert.match(r.reason, /not evidence of an attack, outage or loss/);
  assert.ok(body.limits.includes("A dependency is possible exposure, not evidence of an attack, outage or loss."));
  assert.ok(r.map.links.every((l: any) => r.map.nodes.some((n: any) => n.id === l.from) && r.map.nodes.some((n: any) => n.id === l.to)));
  assert.ok(asked.length < 45);
});

test("the provider query separates use, permission and verification", async () => {
  const { body } = await call("/footing?domains=alpha.org,beta.com.au&provider=microsoft");
  const q = body.result.provider_query;
  assert.deepEqual(q.in_use_now, ["alpha.org"]);
  assert.deepEqual(q.verification_record_only, ["beta.com.au"]);
  const service = (await call("/footing?domains=alpha.org,beta.com.au&provider=Amazon%20SES")).body.result.provider_query;
  assert.deepEqual(service.authorised_to_send_email_only, ["alpha.org"]);
  assert.deepEqual(service.no_record_found, ["beta.com.au"]);
  const byHost = (await call("/footing?domains=beta.com.au&provider=cloudfront.net")).body.result.provider_query;
  assert.deepEqual(byHost.in_use_now, ["beta.com.au"]);
  const unknown = (await call("/footing?domains=alpha.org&provider=Acme%20Hosting")).body.result.provider_query;
  assert.equal(unknown.recognised, false);
  assert.deepEqual(unknown.not_answered, ["alpha.org"]);
  assert.deepEqual(unknown.no_record_found, []);
});

test("a missing domain and a silent resolver are not read as 'no dependency'", async () => {
  const gone = await call("/footing?domains=nothing-here.org,alpha.org");
  assert.equal(gone.body.result.organisations[0].state, "no such domain");
  assert.match(gone.body.result.reason, /nothing-here.org: no such domain/);
  const down = await call("/footing?domains=alpha.org", ZONE, undefined, true);
  assert.equal(down.res.status, 503);
  assert.equal(down.body.error.code, "unavailable");
});

test("bad requests get typed errors, and a browser may ask", async () => {
  for (const [path, status, code] of [["/footing", 400, "invalid_input"], ["/footing?domains=10.0.0.1", 400, "invalid_input"], ["/footing?domains=a.org&provider=" + "x".repeat(200), 413, "input_too_large"], ["/nope", 404, "not_found"], ["/footing?name=alpha.org&record_type=ANY", 400, "invalid_input"]] as const) {
    const { res, body } = await call(path);
    assert.equal(res.status, status, path);
    assert.equal(body.error.code, code, path);
  }
  const pre = await worker.fetch(new Request("https://osuwon-footing.test/footing", { method: "OPTIONS" }), {});
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-methods"), "GET, POST, OPTIONS");
  const post = await call("/footing", ZONE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ domains: ["alpha.org", "beta.com.au"] }) });
  assert.equal(post.res.status, 200);
  assert.equal(post.res.headers.get("access-control-allow-origin"), "*");
});

test("the record question says whether the record exists", async () => {
  const yes = await call("/footing?name=alpha.org&record_type=mx");
  assert.equal(yes.body.result.has_record, true);
  const no = await call("/footing?name=alpha.org&record_type=CAA");
  assert.equal(no.body.result.has_record, false);
  assert.match(no.body.result.reason, /exists but has no CAA/);
  const gone = await call("/footing?name=nothing-here.org&record_type=A");
  assert.match(gone.body.result.reason, /does not exist/);
});

test("the record question answers the signing and service record types too, and a reverse IPv6 name", async () => {
  const key = `257 3 13 ${"A".repeat(900)}`;
  const zone: Zone = {
    "DS signed.org": ["2371 13 2 32996839a6d808afe3eb4a795a0e6a7a39a76fc52ff228b22b76f6d63826f2b9"],
    "DNSKEY signed.org": [key],
    "HTTPS signed.org": ["1 . alpn=h3,h2"],
    "PTR 1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa": ["host.signed.org."],
  };
  // its own caller address, so the other tests keep their share of the rate limit
  const ask = (path: string) => call(path, zone, { headers: { "cf-connecting-ip": "203.0.118.1" } });
  const ds = await ask("/footing?name=signed.org&record_type=ds");
  assert.equal(ds.body.result.has_record, true);
  const dnskey = await ask("/footing?name=signed.org&record_type=DNSKEY");
  assert.equal(dnskey.body.result.records[0], key);
  assert.match(dnskey.body.result.reason, /…\.$/);
  const https = await ask("/footing?name=signed.org&record_type=HTTPS");
  assert.deepEqual(https.body.result.records, ["1 . alpn=h3,h2"]);
  assert.equal((await ask("/footing?name=signed.org&record_type=SSHFP")).body.result.has_record, false);
  const ptr = await ask("/footing?name=2001:db8::1&record_type=PTR");
  assert.deepEqual(ptr.body.result.records, ["host.signed.org."]);
});

const OUT: Zone = {
  "NS solo.org": ["ada.ns.cloudflare.com."],
  "MX solo.org": ["0 solo-org.mail.protection.outlook.com."],
  "TXT solo.org": ["v=spf1 include:spf.protection.outlook.com -all"],
  "A www.solo.org": ["cname:www.solo.org>www.solo.org.cdn.cloudflare.net"],
  "NS two.org": ["ada.ns.cloudflare.com.", "ns-1.awsdns-01.org."],
  "MX two.org": ["10 two-org.mail.protection.outlook.com.", "20 eu-smtp-inbound-1.mimecast.com."],
  "TXT two.org": ["MS=ms1"],
  "NS other.org": ["ns-2.awsdns-02.com."],
  "MX other.org": ["10 other-org.mail.protection.outlook.com."],
  "TXT other.org": ["v=spf1 -all"],
};
const outage = async (provider: string, duration: string, domains = "solo.org,two.org,other.org") =>
  (await call(`/footing?domains=${domains}&provider=${provider}&duration=${duration}`, OUT)).body.result;
const service = (r: any, domain: string, name: string) => r.outage.organisations.find((o: any) => o.domain === domain).services.find((s: any) => s.service === name);

test("a lone DNS host takes the name, the site and the mail with it", async () => {
  const r = await outage("cloudflare", "7d");
  assert.equal(r.outage.label, "simulated");
  assert.equal(service(r, "solo.org", "name lookup").relies, "wholly");
  assert.equal(service(r, "solo.org", "website").relies, "wholly");
  assert.equal(service(r, "solo.org", "incoming email").relies, "through name lookup");
  assert.equal(service(r, "two.org", "name lookup").relies, "partly");
  assert.equal(service(r, "two.org", "name lookup").exposure, "reduced");
  assert.equal(service(r, "other.org", "name lookup").relies, "no record of reliance");
  for (const o of r.outage.organisations) for (const s of o.services) {
    assert.ok(s.simulated && s.effect.startsWith("Simulated: "));
    for (const b of s.basis) assert.ok(r.outage.standards[b]?.url.startsWith("https://www.rfc-editor.org/"), b);
  }
  assert.doesNotMatch(JSON.stringify(r.outage), /\d\s?%|probab|likely|\$\d/);
  assert.ok(r.map.links.some((l: any) => l.from === "provider:cloudflare" && l.to === "service:solo.org:website:www.solo.org" && l.hostname === "www.solo.org"));
});

test("mail is delayed in a day and returned over a week; a second provider reduces exposure", async () => {
  const day = await outage("microsoft", "24h");
  assert.match(service(day, "other.org", "incoming email").effect, /delayed, not returned/);
  assert.equal(service(day, "two.org", "incoming email").relies, "partly");
  const week = await outage("microsoft", "7d");
  assert.match(service(week, "other.org", "incoming email").effect, /longer than the 4 to 5 days/);
  assert.match(day.outage.organisations[0].open_questions.join(" "), /send email/);
  const verified = await outage("microsoft", "24h", "two.org");
  assert.equal(verified.outage.organisations[0].affected, "yes");
});

test("an outage needs a known provider and a listed duration", async () => {
  const unknown = await outage("Acme%20Cloud", "24h");
  assert.equal(unknown.outage.recognised, false);
  assert.ok(unknown.outage.organisations.every((o: any) => o.affected === "unknown" && o.services.length === 0));
  for (const path of ["/footing?domains=solo.org&provider=cloudflare&duration=2d", "/footing?domains=solo.org&duration=24h", "/footing?domains=solo.org&name=solo.org&record_type=A"]) {
    assert.equal((await call(path, OUT)).res.status, 400, path);
  }
});

test("a per-message SPF name is read by its fixed ending, and quoted TXT values still match", () => {
  const spf = parseSpf("v=spf1 include:%{ir}.%{v}.%{d}.spf.has.pphosted.com exists:%{i}._spf.mta.salesforce.com -all");
  assert.deepEqual(spf.macros.map((m) => m.suffix), ["spf.has.pphosted.com", "_spf.mta.salesforce.com"]);
  assert.equal(matchRecord("spf", spf.macros[0].suffix)?.vendor, "Proofpoint");
  assert.equal(matchRecord("txt", "\"vmware-cloud-verification-1\",")?.vendor, "VMware");
  assert.equal(matchRecord("txt", "2849mvt.impervadns.net")?.vendor, "Imperva");
});

test("a resolver that does not answer costs no more than the time allowed, and what was not read is said", async () => {
  const stuck: Fetcher = (_url, init) => new Promise((_, fail) => init.signal!.addEventListener("abort", () => fail(new Error("aborted"))));
  // A timer of the test's own keeps the process waiting while the aborts fire.
  const alive = setTimeout(() => {}, 5000);
  const started = Date.now();
  const orgs = await readDomains(["example.com", "example.org"], stuck, null, 300);
  clearTimeout(alive);
  assert.ok(Date.now() - started < 2500);
  assert.ok(orgs.every((o) => o.state === "could not be read"));
});

test("a record question asks a second time when the first lookup fails", async () => {
  let n = 0;
  const once: Fetcher = async () => {
    if (++n === 1) throw new Error("reset");
    return new Response(JSON.stringify({ Status: 0, Answer: [{ name: "example.com", type: 1, TTL: 60, data: "192.0.2.1" }] }));
  };
  const res = await worker.fetch(new Request("https://x/footing?name=example.com&record_type=A", { headers: { "cf-connecting-ip": "203.0.117.1" } }), { FETCHER: once });
  assert.equal(res.status, 200);
  assert.equal(n, 2);
});

test("a failed lookup is never reported as no record", async () => {
  const flaky = (zone: Zone, dead: string) => { const ok = resolver(zone); return async (url: string) => (decodeURIComponent(url).includes(dead) ? new Response("", { status: 500 }) : ok(url)); };
  const get = async (path: string) => ((await (await worker.fetch(new Request(`https://x.test${path}`), { FETCHER: flaky(OUT, "name=other.org&type=NS") })).json()) as any).result;
  const q = (await get("/footing?domains=other.org,solo.org&provider=proofpoint")).provider_query;
  assert.deepEqual(q.not_answered, ["other.org"]);
  assert.deepEqual(q.no_record_found, ["solo.org"]);
  const o = (await get("/footing?domains=other.org&provider=cloudflare&duration=7d")).outage.organisations[0];
  assert.ok(o.services.every((s: any) => s.relies === "could not be read"));
  assert.equal(o.affected, "unknown");
});

test("a company asked as a host name says what it leaves out", async () => {
  const r = (await call("/footing?domains=alpha.org&provider=microsoft.com")).body.result;
  assert.match(r.reason, /ask for "Microsoft"/);
});

// ---- disclosed links

const link = (supplier: string, customer: string, extra: Partial<Link> = {}): Link => ({
  id: `${supplier}-${customer}`, supplier, customer, supplies: `${supplier} service`, service: null, quote: "q", url: "https://example.org/x", source_type: "official statement",
  document_date: "2026-01-01", checked: "2026-12-22", status: "current", status_reason: "", ...extra,
});
const made = (links: Link[]): Dataset => ({ version: "test", links, entities: { "Bravo Group": ["bravo"] } });

test("dependents are followed step by step along recorded links, with the proof of each step", () => {
  const data = made([link("Alpha", "Bravo Group"), link("Bravo Group", "Charlie"), link("Charlie", "Delta"), link("Delta", "Echo")]);
  const r = impact("alpha", 3, data);
  assert.deepEqual(r.relies_on_it.map((d) => [d.order, d.organisation]), [[1, "Bravo Group"], [2, "Charlie"], [3, "Delta"]]);
  assert.deepEqual(r.relies_on_it[2].path.map((p) => p.supplier), ["Alpha", "Bravo Group", "Charlie"]);
  assert.equal(r.relies_on_it[0].effect, "unknown");
  assert.match(r.relies_on_it[0].question ?? "", /another supplier/);
  assert.equal(impact("alpha", 1, data).relies_on_it.length, 1);
  assert.equal(r.coverage.links_held, 4);
  assert.match(r.coverage.note, /does not mean there is no dependency/);
});

test("a loop is walked once", () => {
  const data = made([link("Alpha", "Bravo Group"), link("Bravo Group", "Alpha"), link("Bravo Group", "Charlie"), link("Charlie", "Bravo Group")]);
  const r = impact("Alpha", 3, data);
  assert.deepEqual(r.relies_on_it.map((d) => d.organisation), ["Bravo Group", "Charlie"]);
  assert.deepEqual(r.sells_to_it.map((d) => d.organisation), ["Bravo Group", "Charlie"]);
  assert.equal(r.loops_met, 4);
});

test("an ended link is listed, not followed, and direction is never reversed", () => {
  const data = made([link("Alpha", "Bravo Group", { status: "historical" }), link("Bravo Group", "Charlie")]);
  const r = impact("Alpha", 3, data);
  assert.equal(r.relies_on_it.length, 0);
  assert.equal(r.ended_links_not_followed.length, 1);
  const up = impact("Charlie", 3, data);
  assert.equal(up.relies_on_it.length, 0);
  assert.deepEqual(up.sells_to_it.map((d) => d.organisation), ["Bravo Group"]);
});

test("both directions are kept apart and each step says which way it reads", () => {
  const data = made([link("Mill", "Baker"), link("Farm", "Mill"), link("Baker", "Cafe"), link("Cafe", "Kiosk")]);
  const r = impact("Baker", 3, data);
  assert.deepEqual(r.relies_on_it.map((d) => [d.order, d.organisation]), [[1, "Cafe"], [2, "Kiosk"]]);
  assert.deepEqual(r.sells_to_it.map((d) => [d.order, d.organisation]), [[1, "Mill"], [2, "Farm"]]);
  assert.deepEqual(r.sells_to_it[1].path.map((p) => p.reads), ["Mill sells to Baker", "Farm sells to Mill"]);
  assert.deepEqual(r.relies_on_it[1].path.map((p) => p.reads), ["Cafe relies on Baker", "Kiosk relies on Cafe"]);
  assert.ok(r.sells_to_it.every((d) => d.effect === "unknown" && d.question?.includes("still ordered")));
  assert.match(r.reason, /Relies on it: Cafe \(.*Sells to it: Mill \(/);
  assert.match(r.reason, /Kiosk \(2 steps, through Cafe\)/);
  assert.match(r.reason, /Farm \(2 steps, through Mill\)/);
  assert.doesNotMatch(r.reason, /lose/);
  assert.equal(r.map.links.filter((l) => l.group === "sells to it").length, 2);
  assert.equal(r.map.links.filter((l) => l.group === "relies on it").length, 2);
});

test("a path never turns round: a supplier's other customers and a customer's other suppliers stay out", () => {
  const data = made([link("Mill", "Baker"), link("Mill", "Rival"), link("Baker", "Cafe"), link("Dairy", "Cafe")]);
  const r = impact("Baker", 3, data);
  assert.deepEqual(r.relies_on_it.map((d) => d.organisation), ["Cafe"]);
  assert.deepEqual(r.sells_to_it.map((d) => d.organisation), ["Mill"]);
  for (const d of [...r.relies_on_it, ...r.sells_to_it]) assert.ok(!["Rival", "Dairy"].includes(d.organisation));
});

test("an organisation on both sides is listed in both, each with its own path", () => {
  const data = made([link("Alpha", "Bravo Group"), link("Bravo Group", "Alpha")]);
  const r = impact("Alpha", 3, data);
  assert.equal(r.relies_on_it[0].path[0].reads, "Bravo Group relies on Alpha");
  assert.equal(r.sells_to_it[0].path[0].reads, "Bravo Group sells to Alpha");
});

test("Woolworths shows who relies on it and who sells to it", () => {
  const r = impact("Woolworths Group");
  assert.deepEqual(r.relies_on_it.map((d) => d.organisation), ["Endeavour Group"]);
  assert.deepEqual(r.sells_to_it.filter((d) => d.order === 1).map((d) => d.organisation).sort(), ["Americold", "Google Cloud", "Inghams", "KNAPP", "Pine Labs", "RELEX Solutions"]);
  assert.match(r.reason, /Inghams \(poultry\)/);
});

test("Woolworths has a third step, each step a recorded link, and nothing is visited twice", () => {
  const r = impact("Woolworths Group");
  const third = r.sells_to_it.find((d) => d.order === 3)!;
  assert.deepEqual(third.path.map((p) => p.reads), ["Inghams sells to Woolworths Group", "Lodestone Energy sells to Inghams", "Trina Solar sells to Lodestone Energy"]);
  for (const list of [r.relies_on_it, r.sells_to_it]) assert.equal(new Set(list.map((d) => d.organisation)).size, list.length);
  assert.ok(r.sells_to_it.every((d) => d.organisation !== "Woolworths Group" && d.effect === "unknown"));
});

test("an unknown or merely similar name is not matched", () => {
  const data = made([link("Alpha", "Bravo Group")]);
  for (const name of ["Bravo Holdings", "Alph", "Zulu"]) assert.equal(impact(name, 3, data).recognised, false, name);
  assert.deepEqual(impact("Bravo Holdings", 3, data).similar_names, ["Bravo Group"]);
  assert.equal(impact("bravo", 3, data).name, "Bravo Group");
  assert.equal(impact("Bravo Group Pty Ltd", 3, data).name, "Bravo Group");
});

test("the dataset holds what each link needs, and the endpoint answers from it", async () => {
  for (const l of DATASET.links) {
    for (const k of ["supplier", "customer", "supplies", "quote", "url", "checked", "status"] as const) assert.ok(l[k], `${l.id} ${k}`);
    assert.ok(["current", "historical", "unclear"].includes(l.status), l.id);
    assert.notEqual(l.supplier, l.customer, l.id);
  }
  const res = await worker.fetch(new Request("https://x/footing?organisation=Telstra"), {});
  const body = (await res.json()) as any;
  assert.equal(res.status, 200);
  assert.equal(body.result.query, "impact");
  assert.equal(body.result.relies_on_it[0].organisation, "Australia Post");
  assert.ok(body.limits.some((l: string) => l.includes("does not mean there is no dependency")));
  assert.match(body.sha256, /^[0-9a-f]{64}$/);
  const bad = await worker.fetch(new Request("https://x/footing?organisation=Telstra&depth=9"), {});
  assert.equal(bad.status, 400);
});

test("a service is matched only when the words belong to one supplier", () => {
  assert.equal(impact("Bank@Post").relies_on_it[0].organisation, "NAB");
  const generic = impact("software");
  assert.equal(generic.recognised, false);
  assert.match(generic.reason, /several suppliers/);
});

test("an exchange code or an everyday name is read as the company, and an unclear one is only offered", () => {
  for (const [asked, name] of [["WOW", "Woolworths Group"], ["wow", "Woolworths Group"], ["ASX:WOW", "Woolworths Group"], ["WOW.AX", "Woolworths Group"], ["TLS", "Telstra"], ["QAN", "Qantas"], ["ASX:ING", "Inghams"], ["Woolies", "Woolworths Group"], ["Aussie Post", "Australia Post"]]) assert.equal(impact(asked!).name, name, asked);
  assert.match(impact("WOW").reason, /^"WOW" is read as the ASX code for Woolworths Group\./);
  assert.equal("read_as" in impact("Woolworths"), false);
  // ING is also a bank, AMC a cinema chain, CRM a kind of software: said as possible, never picked.
  for (const [asked, held] of [["ING", "Inghams"], ["AMC", "Amcor"], ["CRM", "Salesforce"], ["Google", "Google Cloud"], ["BWS", "Endeavour Group"]]) {
    const r = impact(asked!);
    assert.equal(r.recognised, false, asked);
    assert.ok(r.similar_names.includes(held!), asked);
  }
  assert.equal(impact("NYSE:WOW").recognised, false);
  // Every code and every offer points at a name that is really held.
  const held = new Set(DATASET.links.flatMap((l) => [l.supplier, l.customer]));
  for (const t of DATASET.tickers!) assert.ok(held.has(t.name), t.name);
});

test("a repointed website follows its own first CNAME, so that TTL is quoted", async () => {
  const zone: Zone = {
    "NS gamma.org": ["ns1.other-host.example."],
    "A www.gamma.org": ["cname:www.gamma.org>www.gamma.org.edgekey.net>12", "cname:www.gamma.org.edgekey.net>e1.a.akamaiedge.net>21312"],
  };
  const { body } = await call("/footing?domains=gamma.org&provider=Akamai&duration=7d", zone);
  const site = body.result.outage.organisations[0].services.find((s: any) => s.service === "website");
  assert.match(site.effect, /www\.gamma\.org to www\.gamma\.org\.edgekey\.net, expires \(TTL: 12 seconds/);
  assert.doesNotMatch(site.effect, /21312/);
  assert.equal(site.records[0].name, "www.gamma.org");
});

test("a record value that ends in a full stop gets no second one", async () => {
  const { body } = await call("/footing?name=delta.org&record_type=MX", { "MX delta.org": ["0 ."] });
  assert.equal(body.result.reason, "Yes. delta.org has 1 MX record(s): 0 .");
});

test("AI vendors' verification records are read like any other provider's", () => {
  for (const [record, vendor] of [["openai-domain-verification=dv-abc", "OpenAI"], ["anthropic-domain-verification-x1y2z3=abc", "Anthropic"], ["cursor-domain-verification-ab12cd=abc", "Anysphere"], ["elevenlabs=abc", "ElevenLabs"]]) {
    assert.equal(matchRecord("txt", record)?.vendor, vendor);
  }
  assert.ok(findProviders("claude").length === 1 && findProviders("chatgpt").length === 1);
});

const INCIDENT: Incident = {
  name: "Acme, May 2026", supplier: "Acme", aliases: ["acme"], cutoff: "2026-05-10T00:00:00Z",
  crawls: [{ id: "OLD", published: "2026-03-01" }, { id: "NEW", published: "2026-04-20" }], rules: "https://example.org/rules",
  list_sha256: { blind: "a", trial: "b" }, first_result_sha256: "c", run_finished: "2026-06-01T00:00:00Z",
  blind: { shops: 10, usable: 8, seen_by_crawl: { NEW: 3, OLD: 1 }, confirmed: 3, found: 1, missed: 1, no_usable_pages: 1, stated_not_affected: 0 },
  trial: { shops: 2, usable: 2, seen_by_crawl: { NEW: 1 }, confirmed: 1, found: 1, missed: 0, no_usable_pages: 0, stated_not_affected: 0 },
  confirmed_shops: [{ shop: "shop.example", group: "blind", usable: true, evidence: { crawl: "NEW", captured: "20260401000000", url: "https://shop.example/", host: "cdn.acme.example" }, confirmation: { by: "retailer", url: "https://shop.example/notice", date: "2026-05-12" } }],
};

test("rewind shows only what had been published by the date asked", () => {
  const before = rewind("acme-2026-05", INCIDENT, "2026-02-01");
  assert.match(before.reason, /none of the evidence used had been published/);
  assert.deepEqual(before.rewind.confirmed_shops, [], "a shop confirmed later is not named");
  assert.deepEqual([before.rewind.score.found, before.rewind.score.missed, before.rewind.score.confirmed_with_pages], [0, 0, 0]);
  const middle = rewind("acme-2026-05", INCIDENT, "2026-03-15");
  assert.equal(middle.rewind.seen.blind.seen, 1);
  assert.match(middle.reason, /at least/);
  const late = rewind("acme-2026-05", INCIDENT, "2026-12-01");
  assert.equal(late.rewind.as_of, "2026-05-10");
  assert.equal(late.rewind.seen.blind.seen, 4);
  assert.equal(late.rewind.confirmed_shops[0].evidence?.host, "cdn.acme.example");
  assert.equal(late.rewind.score!.found, 1);
  assert.match(late.rewind.score!.precision, /not scored/);
  // The confirmation is dated 12 May: the day before, neither it nor the score it gives is there.
  const eve = rewind("acme-2026-05", INCIDENT, "2026-05-11");
  assert.deepEqual(eve.rewind.confirmed_shops, []);
  assert.equal(eve.rewind.score.found, 0);
  assert.equal(rewind("acme-2026-05", INCIDENT, "2026-05-12").rewind.score.found, 1);
  // With no date, everything known today is given, however late it was published.
  const now = rewind("acme-2026-05", INCIDENT, null);
  assert.equal(now.rewind.as_of, "2026-05-10");
  assert.equal(now.rewind.confirmed_shops[0].confirmed_later.date, "2026-05-12");
  assert.equal(now.rewind.score.found, 1);
  assert.equal("note" in now.rewind, false);
  assert.equal(findIncident("ACME", { incidents: { "acme-2026-05": INCIDENT } })?.[0], "acme-2026-05");
});

// Every saved case, asked at every date that matters, through the endpoint: no dated thing in the reply is later than the date.
test("as_of hides everything published after it, in every answer it applies to", async () => {
  const later = (value: unknown, day: string, where = "body"): string[] => {
    if (Array.isArray(value)) return value.flatMap((v, i) => later(v, day, `${where}.${i}`));
    if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (["inputs", "read_at", "generated_at", "read", "later_reports_checked", "version", "checked"].includes(k) ? [] : later(v, day, `${where}.${k}`)));
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value > day ? [`${where} ${value}`] : [];
  };
  const [id, found] = findCase("woolworths-2026-12")!;
  const dates = [...Object.values(found.later_reports).map((r) => r!.date), found.company_reported.date, ...(found.company_updates ?? []).map((u) => u.date), found.cutoff.slice(0, 10)];
  const incidents = Object.entries(SAVED.incidents).map(([name, i]) => [name, [...i.confirmed_shops.map((s) => s.confirmation.date ?? s.confirmation.read!), i.cutoff.slice(0, 10), ...i.crawls.map((c) => c.published)]] as const);
  let n = 0;
  for (const [incident, days] of [[id, dates] as const, ...incidents]) {
    const around = [...days, ...days.map((d) => new Date(Date.parse(d) - 86_400_000).toISOString().slice(0, 10)), "2025-01-01", "2027-01-31"];
    for (const day of [...new Set(around)]) {
      const { res, body } = await call(`/footing?incident=${incident}&as_of=${day}`, ZONE, { headers: { "cf-connecting-ip": `203.0.114.${n++ % 250}` } });
      assert.equal(res.status, 200);
      assert.deepEqual(later(body, day), [], `${incident} as of ${day}`);
    }
  }
  // The notices that name the attack wait for their own dates.
  const before = linkCase(id, found, "2026-12-09").rewind;
  assert.deepEqual([before.disrupted_company_reported, before.disrupted_company_updates, before.cutoff_basis], [null, [], null]);
  assert.ok([...before.relies_on_it, ...before.sells_to_it].every((r) => r.reported_later === "unknown"));
  assert.doesNotMatch(linkCase(id, found, "2026-12-09").reason, /Reported afterwards|14 December/);
  // Domain and record questions are about live DNS and have no as_of: it is refused, not ignored.
  for (const [i, path] of ["name=example.com&record_type=A", "domains=example.com", "domains=example.com&provider=Cloudflare", "domains=example.com&provider=Cloudflare&duration=24h"].entries())
    assert.equal((await call(`/footing?${path}&as_of=2026-12-01`, ZONE, { headers: { "cf-connecting-ip": `203.0.116.${i}` } })).res.status, 400, path);
});

// Other projects call these with no as_of and read these names: they must get everything known today, in this shape.
test("with no as_of, every incident answers with everything known today", async () => {
  const from = (path: string, n: number) => call(path, ZONE, { headers: { "cf-connecting-ip": `203.0.117.${n}` } });
  let n = 0;
  for (const [id, incident] of Object.entries(SAVED.incidents)) {
    const r = (await from(`/footing?incident=${id}`, n++)).body.result.rewind;
    assert.deepEqual(Object.keys(r), ["incident", "name", "supplier", "available", "as_of", "cutoff", "evidence_published", "seen", "confirmed_shops", "score", "list_sha256", "first_result_sha256"]);
    assert.equal(r.confirmed_shops.length, incident.confirmed_shops.length, `${id}: every confirmed shop`);
    assert.ok(r.confirmed_shops.length > 0);
    assert.deepEqual([r.score.found, r.score.missed, r.score.confirmed_without_usable_pages, r.score.stated_not_affected], [incident.blind.found, incident.blind.missed, incident.blind.no_usable_pages, incident.blind.stated_not_affected], id);
  }
  assert.equal((await from("/footing?incident=yotpo-2026-12", n++)).body.result.rewind.confirmed_shops.length, 23);
  const [, found] = findCase("woolworths-2026-12")!;
  const w = (await from("/footing?incident=woolworths-2026-12", n++)).body.result.rewind;
  assert.deepEqual(Object.keys(w), ["incident", "name", "available", "label", "scored", "not_scored", "as_of", "cutoff", "cutoff_basis", "relies_on_it", "sells_to_it", "disrupted_company_reported", "disrupted_company_updates", "later_reports_checked"]);
  assert.equal(w.disrupted_company_reported.date, found.company_reported.date);
  assert.equal(w.disrupted_company_updates.length, found.company_updates!.length);
  const reported = [...w.relies_on_it, ...w.sells_to_it].filter((r: any) => r.reported_later !== "unknown").length;
  assert.equal(reported, Object.keys(found.later_reports).length);
});

test("a company answer is whole with no as_of, and holds only what had been published with one", async () => {
  const from = (path: string, n: number) => call(path, ZONE, { headers: { "cf-connecting-ip": `203.0.118.${n}` } });
  const now = (await from("/footing?organisation=Woolworths%20Group", 1)).body.result;
  assert.equal("as_of" in now, false);
  const then = (await from("/footing?organisation=Woolworths%20Group&as_of=2025-12-31", 2)).body;
  assert.equal(then.result.as_of, "2025-12-31");
  const dates = [...then.result.relies_on_it, ...then.result.sells_to_it].flatMap((d: any) => d.path.map((p: any) => p.document_date));
  assert.ok(dates.length > 0 && dates.every((d: string) => d <= "2025-12-31"));
  assert.ok(then.result.relies_on_it.length + then.result.sells_to_it.length < now.relies_on_it.length + now.sells_to_it.length);
  assert.ok(then.result.coverage.links_held === undefined || then.result.coverage.links_held < now.coverage.links_held);
  assert.match(then.result.reason, /^As of 2025-12-31/);
  // A contract notice published by the date, for a period still running on it, is current on it.
  const data = { version: "t", links: [{ id: "c", supplier: "S", customer: "C", supplies: "x", service: null, quote: "q", url: "https://example.org/c", source_type: "government contract notice", document_date: "2026-11-19", checked: "2026-12-01", status: "historical", status_reason: "ended", end_date: "2026-11-26" }] };
  assert.equal(impact("S", 1, data, "2026-11-20").relies_on_it.length, 1);
  assert.equal(impact("S", 1, data, "2026-11-30").relies_on_it.length, 0);
  assert.equal(impact("S", 1, data, "2026-11-18").relies_on_it.length, 0);
  assert.equal(impact("S", 1, data).relies_on_it.length, 0);
});

// Every company held, at dates across the list: no dated thing in the reply is later than the date asked.
test("no company answer shows anything dated after as_of", async () => {
  const later = (value: unknown, day: string): string[] => {
    if (Array.isArray(value)) return value.flatMap((v) => later(v, day));
    if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => (["inputs", "as_of", "read", "version", "checked", "sources_checked", "end_date", "generated_at", "read_at"].includes(k) ? [] : later(v, day)));
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value > day ? [value] : [];
  };
  let n = 0;
  for (const name of ["Woolworths Group", "Coles", "Telstra", "Optus", "Medibank", "BHP", "NAB", "Microsoft"])
    for (const day of ["2019-01-01", "2022-06-30", "2024-12-31", "2026-06-01", "2026-12-14"]) {
      const { res, body } = await call(`/footing?organisation=${encodeURIComponent(name)}&as_of=${day}`, ZONE, { headers: { "cf-connecting-ip": `203.0.119.${n++}` } });
      assert.equal(res.status, 200);
      assert.deepEqual(later(body, day), [], `${name} as of ${day}`);
    }
});

test("an unknown incident is not available, and a bad date is refused", async () => {
  // its own caller address, so the per-minute limit of the earlier tests does not apply
  const from = (path: string) => call(path, ZONE, { headers: { "cf-connecting-ip": "203.0.113.77" } });
  const unknown = await from("/footing?incident=nothing-2020-01");
  assert.equal(unknown.res.status, 200);
  assert.equal(unknown.body.result.rewind.available, false);
  assert.match(unknown.body.result.reason, /^Not available/);
  assert.equal(unknown.asked.length, 0, "no lookup is made");
  assert.equal((await from("/footing?incident=x&as_of=2026-13-40")).res.status, 400);
  assert.equal((await from("/footing?as_of=2026-12-10")).res.status, 400);
  assert.equal((await from("/footing?incident=x&domains=a.org")).res.status, 400);
});

test("the second listing of the Woolworths notice is credited for its title and date only", () => {
  const [, found] = findCase("woolworths-2026-12")!;
  const also = found.company_reported.also_listed!;
  assert.equal(also.date, found.company_reported.date);
  assert.match(also.by, /MrNetwork/);
  assert.match(also.confirms, /title and date only, not the quoted figure/);
});

test("the Woolworths case is labelled, unscored, and shows the links with no later report", () => {
  const [id, found] = findCase("woolworths-2026-12")!;
  const r = linkCase(id, found, "2026-12-31");
  assert.equal(r.rewind.scored, false);
  assert.equal("score" in r.rewind, false);
  assert.match(r.reason, /^Woolworths, December 2026\. Not blind\./);
  assert.equal(r.rewind.as_of, "2026-12-04");
  const all = [...r.rewind.relies_on_it, ...r.rewind.sells_to_it];
  assert.equal(all.length, 7);
  assert.deepEqual(all.filter((x) => x.reported_later === "unknown").map((x) => x.organisation).sort(), ["Americold", "Google Cloud", "KNAPP", "Pine Labs", "RELEX Solutions"]);
  assert.ok(all.every((x) => x.document_date! < "2026-12-04" && x.quote && x.source_url));
  assert.equal(r.rewind.relies_on_it[0].document_date, "2026-08-24");
  assert.equal(r.rewind.sells_to_it.find((x) => x.organisation === "Inghams")!.document_date, "2025-08-22");
  // Sales and earnings stay apart.
  assert.equal(found.company_reported.measure, "sales");
  assert.equal(found.later_reports["ww-inghams"]!.measure, "earnings");
  for (const later of Object.values(found.later_reports)) assert.ok(later!.date > "2026-12-04" && later!.url.startsWith("https://"));
  assert.equal(linkCase(id, found, "2025-09-01").rewind.relies_on_it.length, 0, "a document not yet published is not used");
  assert.equal(Object.keys(CASES).length, 1);
});

// ---------- apex and www apart, and the providers' own address ranges

const AWS = {
  createDate: "2026-12-23-05-07-06",
  prefixes: [
    { ip_prefix: "3.166.0.0/15", region: "GLOBAL", service: "AMAZON" },
    { ip_prefix: "3.166.0.0/15", region: "GLOBAL", service: "CLOUDFRONT" },
    { ip_prefix: "13.236.0.0/14", region: "ap-southeast-2", service: "AMAZON" },
    { ip_prefix: "13.236.0.0/14", region: "ap-southeast-2", service: "EC2" },
    { ip_prefix: "13.237.0.0/24", region: "ap-southeast-2", service: "CLOUDFRONT" },
    { ip_prefix: "52.0.0.0/11", region: "us-east-1", service: "EC2" },
  ],
  ipv6_prefixes: [{ ipv6_prefix: "2406:da1c::/35", region: "ap-southeast-2", service: "EC2" }],
};
const bytes = buildRanges(AWS, "172.64.0.0/13\n2606:4700::/32", "2026-12-23");
const RANGES = { get: async () => bytes.buffer as ArrayBuffer };

test("an address is matched to the published range it falls in, and only then", () => {
  const r = readRanges(bytes.buffer as ArrayBuffer)!;
  assert.deepEqual(findRange(r, "3.167.99.72"), { provider: "Amazon", listed_service: "CLOUDFRONT", listed_region: "GLOBAL", region: "edge", prefix: "3.166.0.0/15" });
  assert.equal(findRange(r, "13.236.1.1")?.region, "ap-southeast-2");
  assert.equal(findRange(r, "13.237.0.9")?.region, "edge", "a CDN range inside a regional one is edge");
  assert.equal(findRange(r, "13.237.1.9")?.region, "ap-southeast-2");
  assert.equal(findRange(r, "172.64.149.17")?.provider, "Cloudflare");
  assert.equal(findRange(r, "172.64.149.17")?.region, "edge");
  assert.equal(findRange(r, "2406:da1c:0:1::5")?.prefix, "2406:da1c::/35");
  assert.equal(findRange(r, "2606:4700::6812:951")?.region, "edge");
  assert.equal(findRange(r, "20.53.194.10"), null);
  assert.equal(findRange(r, "13.240.0.0"), null);
  assert.equal(findRange(r, "not an address"), null);
});

const SHOP: Zone = {
  "NS split.com.au": ["ns1.example-dns.net."],
  "A split.com.au": ["20.53.194.10"],
  "A www.split.com.au": ["cname:www.split.com.au>www.split.com.au.cdn.cloudflare.net", "172.64.149.17"],
  "NS sydney.com.au": ["ns-12.awsdns-01.com."],
  "A sydney.com.au": ["13.236.1.1"],
  "AAAA sydney.com.au": ["2406:da1c::1"],
  "A www.sydney.com.au": ["cname:www.sydney.com.au>d1.cloudfront.net", "3.167.99.72"],
  "NS virginia.com.au": ["ns1.example-dns.net."],
  "A virginia.com.au": ["52.1.2.3"],
};
// Its own caller address, so these calls do not use up the other tests' per-minute allowance.
let callers = 0;
const from = () => ({ headers: { "cf-connecting-ip": `198.51.100.${++callers}` } });
const ranged = async (query: string, zone = SHOP, ranges: unknown = RANGES) => {
  const res = await worker.fetch(new Request(`https://x.test/footing?${query}`, from()), { FETCHER: resolver(zone), ...(ranges ? { RANGES: ranges as typeof RANGES } : {}) });
  return ((await res.json()) as any).result;
};

test("apex and www are read apart, and every record and map link names its web address", async () => {
  const r = await ranged("domains=split.com.au");
  const records = r.organisations[0].records;
  assert.ok(records.every((f: any) => f.hostname), "every record has a hostname");
  assert.ok(r.map.links.every((l: any) => l.hostname));
  const apex = records.find((f: any) => f.record_type === "A" && f.hostname === "split.com.au");
  assert.equal(apex.provider, null);
  assert.match(apex.note, /^unknown/);
  assert.equal(records.find((f: any) => f.record_type === "A" && f.hostname === "www.split.com.au").region, "edge");
  assert.match(r.reason, /split\.com\.au unknown \(20\.53\.194\.10\); www\.split\.com\.au Cloudflare edge/);
  const out = await ranged("domains=split.com.au&provider=Cloudflare&duration=24h");
  const sites = out.outage.organisations[0].services.filter((s: any) => s.service === "website");
  assert.deepEqual(sites.map((s: any) => [s.hostname, s.exposure]), [["split.com.au", "none found"], ["www.split.com.au", "full"]]);
  assert.match(out.reason, /unreachable at www\.split\.com\.au\./);
});

test("an AWS region is matched only on addresses listed there, and a CDN is never called safe", async () => {
  assert.equal(awsRegion("AWS Sydney"), "ap-southeast-2");
  assert.equal(awsRegion("amazon web services ap-southeast-4"), "ap-southeast-4");
  assert.equal(awsRegion("AWS"), null);
  assert.equal(awsRegion("Cloudflare Sydney"), null);
  const q = "domains=sydney.com.au,split.com.au,virginia.com.au&provider=AWS%20Sydney";
  const asked = await ranged(q);
  assert.deepEqual(asked.provider_query.in_use_now, ["sydney.com.au"]);
  assert.match(asked.reason, /sydney\.com\.au \(web address of sydney\.com\.au\)/);
  assert.match(asked.reason, /"none found" is not "safe"/);
  const out = await ranged(`${q}&duration=24h`);
  const site = (d: string, h: string) => out.outage.organisations.find((o: any) => o.domain === d).services.find((s: any) => s.service === "website" && s.hostname === h);
  assert.equal(site("sydney.com.au", "sydney.com.au").exposure, "full");
  assert.equal(site("sydney.com.au", "www.sydney.com.au").exposure, "unknown", "CloudFront: the origin is not visible");
  assert.equal(site("split.com.au", "www.split.com.au").exposure, "unknown");
  assert.equal(site("virginia.com.au", "virginia.com.au").exposure, "none found");
  assert.match(out.reason, /unreachable at sydney\.com\.au\./);
  assert.match(out.reason, /"none found" is not "safe"/);
  assert.ok(out.outage.what_would_change_it.some((x: string) => x.includes('not "safe"')));
});

test("without the range lists the miner still answers, and attributes no address", async () => {
  const r = await ranged("domains=sydney.com.au", SHOP, null);
  assert.ok(r.organisations[0].records.filter((f: any) => f.record_type === "A").every((f: any) => f.provider === null && /could not be loaded/.test(f.note)));
  const out = await ranged("domains=sydney.com.au&provider=AWS%20Sydney&duration=24h", SHOP, null);
  assert.ok(out.outage.organisations[0].services.filter((s: any) => s.service === "website").every((s: any) => s.exposure !== "full"));
});

test("AAAA is read for up to four domains, and the calls stay within the allowance", async () => {
  for (const n of [1, 4, 5, 6]) {
    const asked: string[] = [];
    const domains = Array.from({ length: n }, (_, i) => `d${i}.com.au`);
    const zone: Zone = Object.fromEntries(domains.map((d) => [`TXT ${d}`, [`v=spf1 ${Array.from({ length: 12 }, (_, i) => `include:s${i}.${d}`).join(" ")} -all`]]));
    for (const d of domains) for (let i = 0; i < 12; i++) zone[`TXT s${i}.${d}`] = ["v=spf1 -all"];
    await worker.fetch(new Request(`https://x.test/footing?domains=${domains.join(",")}`, from()), { FETCHER: resolver(zone, asked) });
    assert.equal(asked.some((a) => a.startsWith("AAAA ")), n <= 4, `${n} domains`);
    assert.ok(asked.length <= 46, `${n} domains made ${asked.length} calls`);
  }
});

test("an organisation carries its LEI where GLEIF confirmed one, and a lapsed registration is said", () => {
  const r = impact("Inghams Group");
  assert.equal(r.name, "Inghams");
  assert.equal(r.lei, "529900ZZ4VRHSGVBNE41");
  assert.equal(r.lei_record!.registration, "LAPSED");
  assert.equal(impact("Woolworths").map.nodes.find((n) => n.name === "Endeavour Group")!.lei, "254900JAN9FOLMWAD533");
  assert.equal("lei" in impact("Bunnings"), false);
});

test("terminal operators are listed apart and never become a supplier chain", async () => {
  const ask = async (name: string) => (await (await worker.fetch(new Request(`https://x.test/footing?organisation=${encodeURIComponent(name)}`, from()), {})).json()) as any;
  const operator = await ask("DP World Australia");
  assert.deepEqual(operator.result.operates_at.map((o: any) => o.port), ["Port of Melbourne", "Port Botany (Sydney)", "Port of Brisbane", "Fremantle Port"]);
  const port = await ask("Port of Melbourne");
  assert.deepEqual(port.result.operates_at.map((o: any) => o.operator), ["DP World Australia", "Patrick Terminals", "Victoria International Container Terminal"]);
  for (const answer of [operator, port]) {
    const r = answer.result;
    assert.deepEqual([r.relies_on_it, r.sells_to_it, r.map.nodes, r.map.links], [[], [], [], []]);
    assert.ok(r.operates_at.every((o: any) => o.as_of === "2022" && o.quote && o.source_url.endsWith("maritime-logistics.pdf")));
    assert.match(r.reason, /as of 2022: the Productivity Commission/);
    assert.ok(answer.sources.some((s: any) => s.licence === "CC BY 4.0" && /Anthony \(Countersign\)/.test(s.note) && /Commonwealth of Australia 2022/.test(s.note)));
  }
  // A part of a name is offered, not assumed, and an unrelated organisation gets an empty list.
  assert.deepEqual([(await ask("DP World")).result.operates_at, (await ask("DP World")).result.similar_names], [[], ["DP World Australia"]]);
  assert.deepEqual((await ask("Woolworths Group")).result.operates_at, []);
});

test("no recorded link names a terminal operator or port", async () => {
  const { DATASET } = await import("../src/impact.ts");
  const { OPERATES_NAMES } = await import("../src/operates.ts");
  const linked = new Set(DATASET.links.flatMap((l) => [l.supplier, l.customer]));
  assert.deepEqual(OPERATES_NAMES.filter((n) => linked.has(n)), []);
});

test("a confirmation page that shows no date is given none", () => {
  const all = Object.values(SAVED.incidents).flatMap((i) => i.confirmed_shops);
  const briscoes = all.find((s) => s.shop === "briscoes.co.nz")!.confirmation;
  assert.deepEqual([briscoes.date, briscoes.read], [null, "2026-12-24"]);
  assert.ok(all.every((s) => s.confirmation.date !== null || s.confirmation.read), "an undated page says when it was read");
});

test("short everyday names are matched, with or without an apostrophe", () => {
  const is = { "Domino's": "Domino's Pizza", Dominos: "Domino's Pizza", "Ingham's": "Inghams", Woolies: "Woolworths Group", Coles: "Coles Group", "Nestl\u00e9": "Nestle", Colgate: "Colgate Palmolive", CommBank: "Commonwealth Bank", ATO: "Australian Taxation Office" };
  for (const [asked, name] of Object.entries(is)) assert.equal(impact(asked).name, name, asked);
});

test("a name that could mean someone else is offered, never picked", () => {
  const maybe = { Toll: "Toll Remote Logistics", Treasury: "Treasury Wine Estates", Endeavour: "Endeavour Group", Compass: "Compass Group", SPAR: "SPAR Australia", Trina: "Trina Solar", Lodestone: "Lodestone Energy", Google: "Google Cloud", Uber: "Uber Eats", NEMA: "National Emergency Management Agency", JD: "JD Refrigerated Transport", "Tax Office": "Australian Taxation Office" };
  for (const [asked, name] of Object.entries(maybe)) {
    const r = impact(asked);
    assert.equal(r.recognised, false, asked);
    assert.ok(r.similar_names.includes(name), asked);
    assert.deepEqual([r.relies_on_it, r.sells_to_it], [[], []], asked);
  }
});

test("a namesake is pointed out and not merged", () => {
  const r = impact("Asahi");
  assert.deepEqual([r.name, r.similar_names], ["Asahi", ["Asahi Beverages"]]);
  assert.match(r.reason, /not assumed to be the same: Asahi Beverages\./);
  assert.deepEqual(impact("Suntory").similar_names, ["Suntory Oceania"]);
});

// ---------- the same records in another order

/** A fixed shuffle, so a failure can be run again. */
const shuffled = <T,>(list: T[], seed: number): T[] => {
  const out = [...list];
  let s = seed;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 48_271) % 2_147_483_647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/** Each call from its own address, so the limit of 30 a minute is not reached. */
let ownAddresses = 0;
const fresh = (path: string, zone: Zone) => call(path, zone, { headers: { "cf-connecting-ip": `10.9.0.${++ownAddresses}` } });

const SPF_LAST = "v=spf1 include:spf.protection.outlook.com include:sendgrid.net -all";
const NINETY_ONE = [...Array.from({ length: 80 }, (_, i) => `some-token-${String(i).padStart(2, "0")}=x`), ...Array.from({ length: 10 }, (_, i) => `google-site-verification=g${i}`), SPF_LAST];
const many = (seed: number): Zone => ({
  "NS many.org": shuffled(Array.from({ length: 14 }, (_, i) => `ns${i}.example-dns.net.`), seed),
  "MX many.org": shuffled(Array.from({ length: 15 }, (_, i) => `${10 * (i % 3)} mx${String(i).padStart(2, "0")}.mail.example.net.`), seed),
  "TXT many.org": shuffled(NINETY_ONE, seed),
  "A many.org": shuffled(Array.from({ length: 20 }, (_, i) => `198.51.100.${i + 1}`), seed),
  "A www.many.org": ["cname:edge.example.net>e1.example-edge.net", "cname:www.many.org>edge.example.net"],
});

/** The order as it comes, with the SPF record last, and twelve shuffles. */
const ZONES = [{ ...many(1), "TXT many.org": NINETY_ONE }, ...Array.from({ length: 12 }, (_, i) => many(i + 2))];

test("91 TXT records in any order, SPF last: all are read and the answer is the same", async () => {
  const seen = new Set<string>();
  for (const zone of ZONES) {
    const { body } = await fresh("/footing?domains=many.org", zone);
    const o = body.result.organisations[0];
    assert.ok(!o.notes.includes("No SPF record."), "the SPF record is found wherever it is");
    assert.equal(o.spf_records[0].record, SPF_LAST);
    assert.equal(o.unrecognised_txt.length, 80);
    const google = o.records.find((r: any) => r.record_type === "TXT");
    assert.equal(1 + google.also.length, 10);
    assert.equal(o.records.filter((r: any) => r.record_type === "NS").length, 14);
    assert.equal(o.records.filter((r: any) => r.record_type === "MX").length, 15);
    const a = o.records.find((r: any) => r.record_type === "A" && r.hostname === "many.org");
    assert.equal(1 + a.also.length, 20, "every address is read");
    assert.equal(await verifyEnvelope(body), true);
    seen.add(body.sha256);
  }
  assert.equal(seen.size, 1, "one sha256 whatever the order, though the read times differ");
});

test("one TXT lookup of 91 records says how many it shows, with SPF among them", async () => {
  const seen = new Set<string>();
  for (const zone of ZONES) {
    const { body } = await fresh("/footing?name=many.org&record_type=TXT", zone);
    assert.equal(body.result.records.length, 20);
    assert.equal(body.result.records[0], SPF_LAST);
    assert.match(body.result.reason, /^Yes\. many\.org has 91 TXT record\(s\): v=spf1 /);
    assert.match(body.result.reason, /Showing 20 of 91 TXT records, SPF first\.$/);
    assert.ok(body.limits.includes("Showing 20 of 91 TXT records, SPF first."));
    assert.equal(await verifyEnvelope(body), true);
    seen.add(body.sha256);
  }
  assert.equal(seen.size, 1);
  const mx = (await fresh("/footing?name=many.org&record_type=MX", ZONES[3]!)).body.result.records;
  assert.deepEqual(mx.slice(0, 3), ["0 mx00.mail.example.net.", "0 mx03.mail.example.net.", "0 mx06.mail.example.net."]);
});

test('"No SPF record." is said only when every record was read', async () => {
  const without = { ...many(1), "TXT many.org": NINETY_ONE.slice(0, -1) };
  assert.ok((await fresh("/footing?domains=many.org", without)).body.result.organisations[0].notes.includes("No SPF record."));
  const cut = async (url: string) => {
    const res = await resolver(without)(url);
    const reply = (await res.json()) as object;
    return new Response(JSON.stringify({ ...reply, TC: url.includes("type=TXT") }), { status: 200 });
  };
  const res = await worker.fetch(new Request("https://osuwon-footing.test/footing?domains=many.org", { headers: { "cf-connecting-ip": "10.9.1.1" } }), { FETCHER: cut });
  const o = ((await res.json()) as any).result.organisations[0];
  assert.equal(o.lookups.TXT, "lookup failed");
  assert.ok(!o.notes.includes("No SPF record."));
});

test("a simulated outage hides no record without saying so", async () => {
  const chain = ["www.cut.org", "a.cdn.cloudflare.net", "b.cdn.cloudflare.net", "c.cdn.cloudflare.net", "d.cdn.cloudflare.net", "e.cdn.cloudflare.net"];
  const zone: Zone = {
    "NS cut.org": Array.from({ length: 5 }, (_, i) => `n${i}.ns.cloudflare.com.`),
    "A www.cut.org": chain.slice(1).map((target, i) => `cname:${chain[i]}>${target}`),
  };
  const services = (await fresh("/footing?domains=cut.org&provider=cloudflare&duration=24h", zone)).body.result.outage.organisations[0].services;
  const names = services.find((s: any) => s.service === "name lookup");
  assert.equal(1 + names.records[0].also.length, 5, "the name servers folded under the first are listed");
  const web = services.find((s: any) => s.service === "website" && s.hostname === "www.cut.org");
  assert.equal(web.records.length, 3);
  assert.equal(web.records_shown, "Showing 3 of 5.");
});
