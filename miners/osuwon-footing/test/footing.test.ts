import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { txtValue, TYPES } from "../src/dns.ts";
import worker from "../src/index.ts";
import { isSubdomain, parseDomain, parseDomains, parseSpf } from "../src/logic.ts";
import { findProviders, matchRecord } from "../src/providers.ts";
import { DATASET, impact, type Dataset, type Link } from "../src/impact.ts";
import { CASES, findCase, findIncident, linkCase, rewind, type Incident } from "../src/rewind.ts";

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
  assert.ok(r.map.links.some((l: any) => l.from === "provider:cloudflare" && l.to === "service:solo.org:website"));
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
  assert.deepEqual(r.sells_to_it.map((d) => d.organisation).sort(), ["Inghams", "KNAPP", "Pine Labs", "RELEX Solutions"]);
  assert.match(r.reason, /Inghams \(poultry\)/);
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
  assert.equal(before.rewind.confirmed_shops[0].evidence, null);
  const middle = rewind("acme-2026-05", INCIDENT, "2026-03-15");
  assert.equal(middle.rewind.seen.blind.seen, 1);
  assert.match(middle.reason, /at least/);
  const late = rewind("acme-2026-05", INCIDENT, "2026-12-01");
  assert.equal(late.rewind.as_of, "2026-05-10");
  assert.equal(late.rewind.seen.blind.seen, 4);
  assert.equal(late.rewind.confirmed_shops[0].evidence?.host, "cdn.acme.example");
  assert.equal(late.rewind.score.found, 1);
  assert.match(late.rewind.score.precision, /not scored/);
  assert.equal(findIncident("ACME", { incidents: { "acme-2026-05": INCIDENT } })?.[0], "acme-2026-05");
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

test("the Woolworths case is labelled, unscored, and shows the links with no later report", () => {
  const [id, found] = findCase("woolworths-2026-12")!;
  const r = linkCase(id, found, "2026-12-31");
  assert.equal(r.rewind.scored, false);
  assert.equal("score" in r.rewind, false);
  assert.match(r.reason, /^Woolworths, December 2026\. Not blind\./);
  assert.equal(r.rewind.as_of, "2026-12-04");
  const all = [...r.rewind.relies_on_it, ...r.rewind.sells_to_it];
  assert.equal(all.length, 5);
  assert.deepEqual(all.filter((x) => x.reported_later === "unknown").map((x) => x.organisation).sort(), ["KNAPP", "Pine Labs", "RELEX Solutions"]);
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
