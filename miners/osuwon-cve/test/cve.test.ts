import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import miner from "../src/index.ts";
import { cveId, cvss3BaseScore, disagreements, kevDates, pickRating } from "../src/logic.ts";
import { ghsaAlias, slimNvd, type KvStore } from "../src/nvd.ts";
import { KEV } from "../src/kev-snapshot.ts";
import { canonicalJson, sha256Hex, verifyEnvelope } from "../../../packages/core/src/receipt.ts";
import { flatten, NOTE_REJECTED } from "../src/flat.ts";

// Fixtures are trimmed copies of real NVD and GitHub Advisory records fetched on 2026-12-20.
const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");

type Down = { nvd?: number | "throw"; epss?: boolean; osv?: boolean };
function upstream(down: Down = {}) {
  const seen: string[] = [];
  const reply = (body: string, status = 200) => new Response(body, { status });
  const fetcher = async (raw: string) => {
    seen.push(raw);
    const url = new URL(raw);
    if (url.hostname === "services.nvd.nist.gov") {
      if (down.nvd === "throw") throw new TypeError("down");
      if (down.nvd) return reply("", down.nvd);
      const id = url.searchParams.get("cveId")!;
      try { return reply(fixture(`nvd-${id}.json`)); } catch { return reply('{"totalResults":0,"vulnerabilities":[]}'); }
    }
    if (url.hostname === "api.first.org") return down.epss ? reply("", 500) : reply('{"data":[{"cve":"x","epss":"0.99999","percentile":"1.0","date":"2026-12-20"}]}');
    if (down.osv) return reply("", 500);
    if (url.pathname.endsWith("CVE-2021-44228")) return reply('{"id":"CVE-2021-44228","aliases":["GHSA-jfh8-c2jp-5v3q"]}');
    if (url.pathname.includes("GHSA-jfh8")) return reply(fixture("ghsa-log4j.json"));
    // Heartbleed: OSV has a converted CVE record and no GitHub advisory.
    if (url.pathname.endsWith("CVE-2014-0160")) return reply('{"id":"CVE-2014-0160","details":"Heartbleed","published":"2014-04-07T00:00:00Z","severity":[{"type":"CVSS_V3","score":"CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N"}]}');
    return reply('{"code":5}', 404);
  };
  return { env: { FETCHER: fetcher }, seen };
}
const ask = async (cve_id: string, down: Down = {}) => {
  const res = await miner.fetch(new Request(`https://m.test/cve?cve_id=${encodeURIComponent(cve_id)}`), upstream(down).env);
  return { status: res.status, body: (await res.json()) as any };
};

test("CVSS 3.x base scores match published values", () => {
  const score = (v: string) => cvss3BaseScore(`CVSS:3.1/${v}`);
  assert.equal(score("AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H"), 10);
  assert.equal(score("AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N"), 7.5);
  assert.equal(score("AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H"), 8.8);
  assert.equal(score("AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H/E:H"), 7.8);
  assert.equal(score("AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N"), 6.1);
  assert.equal(score("AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N"), 0);
  assert.equal(score("AV:X/AC:L"), null);
  assert.equal(cvss3BaseScore("CVSS:4.0/AV:N"), null);
});

test("golden: the four fixed scoring questions for this Intent", async () => {
  const expected: [string, number, string][] = [["CVE-2021-44228", 10, "CRITICAL"], ["CVE-2024-3094", 10, "CRITICAL"], ["CVE-2014-0160", 7.5, "HIGH"], ["CVE-2017-0144", 8.8, "HIGH"]];
  for (const [id, score, severity] of expected) {
    const { status, body } = await ask(id);
    assert.equal(status, 200);
    assert.equal(await verifyEnvelope(body), true);
    assert.deepEqual([body.result.cve_id, body.result.cvss_score, body.result.severity, body.result.score_source], [id, score, severity, "NVD"]);
    assert.match(body.result.published, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test("golden: Log4Shell carries KEV, EPSS, references and the NVD notice", async () => {
  const { body } = await ask("What is the CVSS v3.1 base score of CVE-2021-44228?");
  assert.equal(body.result.published, "2021-12-10");
  assert.equal(body.result.kev.listed, true);
  assert.equal(body.result.kev.date_added, "2021-12-10");
  assert.equal(body.result.epss.probability_30_days, 0.99999);
  assert.equal(body.result.references[0], "https://nvd.nist.gov/vuln/detail/CVE-2021-44228");
  assert.ok(body.sources.some((s: any) => /not endorsed or certified by the NVD/.test(s.note ?? "")));
});

test("a CVE outside KEV says so", async () => {
  assert.deepEqual((await ask("CVE-2024-3094")).body.result.kev, { listed: false });
});

test("sources that disagree are reported, only within one CVSS generation", () => {
  const r = (source: string, version: string, score: number) => ({ source, version, score, severity: "HIGH" as const, vector: null, primary: source === "NVD" });
  const all = [r("GitHub Security Advisory", "3.1", 9.1), r("NVD", "3.1", 7.5), r("NVD", "2.0", 5)];
  assert.equal(pickRating(all)!.score, 7.5);
  assert.deepEqual(disagreements(all, pickRating(all)), ["GitHub Security Advisory scores it 9.1 (CVSS 3.1), against 7.5 from NVD."]);
});

test("NVD down: the advisory answers and says so; with neither, a labelled error", async () => {
  for (const nvd of [403, 500, "throw"] as const) {
    const { status, body } = await ask("CVE-2021-44228", { nvd });
    assert.equal(status, 200);
    assert.equal(body.result.cvss_score, 10);
    assert.equal(body.result.score_source, "GitHub Security Advisory");
    assert.ok(body.limits.some((l: string) => /NVD was unavailable/.test(l)));
  }
  const none = await ask("CVE-2017-0144", { nvd: 503 });
  assert.deepEqual([none.status, none.body.error.code], [503, "unavailable"]);
});

test("optional sources failing are stated, not filled in", async () => {
  const { body } = await ask("CVE-2024-3094", { epss: true, osv: true });
  assert.equal(body.result.cvss_score, 10);
  assert.equal(body.result.epss, null);
});

const store = () => {
  const map = new Map<string, string>();
  const kv: KvStore = { get: async (k) => (map.has(k) ? JSON.parse(map.get(k)!) : null), put: async (k, v) => void map.set(k, v) };
  return { kv, map };
};
const through = async (kv: KvStore, down: Down = {}, id = "CVE-2017-0144") => {
  const up = upstream(down);
  const res = await miner.fetch(new Request(`https://m.test/cve?cve_id=${id}`), { ...up.env, CACHE: kv });
  return { status: res.status, body: (await res.json()) as any, asked: up.seen.length };
};
const age = (map: Map<string, string>, hours: number) => {
  for (const [k, v] of map) map.set(k, JSON.stringify({ ...JSON.parse(v), at: Date.now() - hours * 3600_000 }));
};

test("a repeat lookup is served from cache and asks no upstream", async () => {
  const { kv } = store();
  const first = await through(kv);
  const again = await through(kv, { nvd: 403 });
  assert.deepEqual([again.asked, again.status, again.body.result], [0, 200, first.body.result]);
  assert.ok(again.body.limits.some((l: string) => /Served from cache/.test(l)));
  assert.equal(await verifyEnvelope(again.body), true);
});

test("when NVD refuses, an older cached answer is used and says so", async () => {
  const { kv, map } = store();
  await through(kv);
  age(map, 8);
  const { status, body, asked } = await through(kv, { nvd: 429 });
  assert.ok(asked > 0);
  assert.deepEqual([status, body.result.cvss_score, body.result.score_source], [200, 8.8, "NVD"]);
  assert.ok(body.limits.some((l: string) => /NVD did not answer just now/.test(l)));
});

test("an answer made without NVD is not cached, and a broken cache is ignored", async () => {
  const { kv, map } = store();
  assert.equal((await through(kv, { nvd: 503 }, "CVE-2021-44228")).status, 200);
  assert.equal(map.size, 0);
  const broken: KvStore = { get: async () => { throw new Error("kv"); }, put: async () => { throw new Error("kv"); } };
  assert.equal((await through(broken)).status, 200);
});

test("the advisory id is read without parsing the OSV record", () => {
  assert.equal(ghsaAlias('{"aliases":["BIT-x","GHSA-jfh8-c2jp-5v3q"],"x":1}'), "GHSA-jfh8-c2jp-5v3q");
  assert.equal(ghsaAlias('{"related":["GHSA-jfh8-c2jp-5v3q"]}'), null);
});

test("NVD down with no advisory: OSV's converted CVE record answers", async () => {
  const { status, body } = await ask("CVE-2014-0160", { nvd: 503 });
  assert.deepEqual([status, body.result.cvss_score, body.result.score_source], [200, 7.5, "OSV CVE record"]);
  assert.equal(body.result.kev.listed, true);
  assert.equal(body.result.published, "2014-04-07");
  assert.ok(body.sources.some((s: any) => s.licence === "CC-BY-4.0" && /OSV CVE record/.test(s.name)));
});

test("the affected-product list is cut out before parsing", () => {
  const big = { timestamp: "t", vulnerabilities: [{ cve: { published: "2020-01-01", metrics: {}, configurations: [{ nodes: ["x"] }], references: [{ url: "https://e.test" }] } }] };
  assert.deepEqual(slimNvd(JSON.stringify(big)).cve.references, [{ url: "https://e.test", tags: undefined }]);
  assert.equal(slimNvd('{"vulnerabilities":[]}').cve, null);
  assert.throws(() => slimNvd('{"message":"rate limited"}'), /unknown shape/);
});

test("an unknown CVE gets no score, and bad input no lookup", async () => {
  const unknown = await ask("CVE-2099-99999");
  assert.equal(unknown.status, 200);
  assert.deepEqual([unknown.body.result.cvss_score, unknown.body.result.severity], [null, null]);
  assert.match(unknown.body.result.description, /No record found/);
  for (const bad of ["log4shell", "", "CVE-21-1"]) assert.equal((await ask(bad)).status, 400, bad);
  assert.equal(cveId("see cve-2021-44228."), "CVE-2021-44228");
});

test("the KEV snapshot is searched without being parsed", () => {
  assert.deepEqual(kevDates(KEV, "CVE-2021-44228"), ["2021-12-10", "2021-12-24"]);
  assert.equal(kevDates(KEV, "CVE-2021-4422"), null);
  assert.equal(kevDates(KEV, "CVE-2024-3094"), null);
});

test("an upstream that answers with something other than JSON is not a crash", async () => {
  const fetcher = async (u: string) => new Response(u.includes("nvd.nist.gov") ? "<html>busy" : "<html>oops");
  const res = await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), { FETCHER: fetcher });
  assert.deepEqual([res.status, ((await res.json()) as any).error.code], [503, "unavailable"]);
});

// NVD answers with `keyStatus` when the request carries an apiKey header, and normally when it does not.
function keyedUpstream(keyStatus: number | "throw") {
  const calls: Array<{ keyed: boolean }> = [];
  const fetcher = async (raw: string, init?: { headers?: Record<string, string> }) => {
    const url = new URL(raw);
    if (url.hostname === "services.nvd.nist.gov") {
      const keyed = Boolean(init?.headers && ("apiKey" in init.headers || "apikey" in init.headers));
      calls.push({ keyed });
      if (keyed && keyStatus === "throw") throw new TypeError("down");
      if (keyed && keyStatus === 200) return new Response(fixture("nvd-CVE-2021-44228.json"));
      if (keyed) return new Response("", { status: keyStatus as number });
      return new Response(fixture("nvd-CVE-2021-44228.json"));
    }
    if (url.hostname === "api.first.org") return new Response('{"data":[]}');
    return new Response('{"code":5}', { status: 404 });
  };
  return { fetcher, calls };
}

for (const status of [400, 401, 403] as const) {
  test(`a key NVD refuses with ${status} is retried without it, and the lookup still uses NVD`, async () => {
    const { fetcher, calls } = keyedUpstream(status);
    const res = await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), { FETCHER: fetcher, NVD_API_KEY: "test-key-not-real" });
    const body = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.deepEqual(calls, [{ keyed: true }, { keyed: false }]);
    assert.ok(body.sources.some((s: any) => s.name === "NVD CVE API 2.0"));
    assert.ok(!body.limits.some((l: string) => l.includes("NVD was unavailable")));
  });
}

test("a key NVD accepts is used once and not retried", async () => {
  const { fetcher, calls } = keyedUpstream(200);
  const res = await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), { FETCHER: fetcher, NVD_API_KEY: "test-key-not-real" });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ keyed: true }]);
});

test("an NVD outage with a key is not mistaken for a bad key", async () => {
  const { fetcher, calls } = keyedUpstream(503);
  await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), { FETCHER: fetcher, NVD_API_KEY: "test-key-not-real" });
  assert.deepEqual(calls, [{ keyed: true }]);
});

test("without a key NVD is asked once, keyless", async () => {
  const { fetcher, calls } = keyedUpstream(400);
  const res = await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), { FETCHER: fetcher });
  assert.equal(res.status, 200);
  assert.deepEqual(calls, [{ keyed: false }]);
});

test("the call log keeps time, address, path, CVE id, our score and status, and nothing else", async () => {
  const rows: unknown[][] = [];
  const sql: string[] = [];
  const CVE_LOG = { prepare: (q: string) => ({ bind: (...values: unknown[]) => ({ first: async () => null, run: async () => { sql.push(q); if (/^INSERT/.test(q)) rows.push(values); } }) }) };
  const withLog = (e: any) => ({ ...e, CVE_LOG });
  const call = async (req: Request, e: any) => (await (await import("../src/index.ts")).default.fetch(req, withLog(e))).status;
  const headers = { "cf-connecting-ip": "198.51.100.7", "user-agent": "secret-agent", authorization: "Bearer must-not-be-kept" };

  assert.equal(await call(new Request("https://m.test/cve?cve_id=cve-2014-0160&secret=1", { headers }), upstream().env), 200);
  assert.equal(await call(new Request("https://m.test/cve", { method: "POST", headers, body: JSON.stringify({ cve_id: "CVE-2017-0144", note: "private" }) }), upstream().env), 200);
  assert.equal(await call(new Request("https://m.test/cve?cve_id=not-a-cve%20with%20free%20text", { headers }), upstream().env), 400);
  assert.equal(await call(new Request("https://m.test/health", { headers }), upstream().env), 200);
  assert.equal(await call(new Request("https://m.test/anything/else?x=1", { headers }), upstream().env), 404);

  // [at, ip, path, cve_id, score, status]
  assert.deepEqual(rows.map((r) => r.slice(1)), [
    ["198.51.100.7", "/cve", "CVE-2014-0160", 7.5, 200],
    ["198.51.100.7", "/cve", "CVE-2017-0144", 8.8, 200],
    ["198.51.100.7", "/cve", null, null, 400],
    ["198.51.100.7", "/health", null, null, 200],
    ["198.51.100.7", "other", null, null, 404],
  ]);
  assert.ok(rows.every((r) => !JSON.stringify(r).match(/secret|private|Bearer/)));
  assert.ok(rows.every((r) => !Number.isNaN(Date.parse(r[0] as string))));
  // A log that cannot be written never fails the request, and with no log bound nothing is attempted.
  const broken = { prepare: () => ({ bind: () => ({ first: async () => null, run: async () => { throw new Error("d1 down"); } }) }) };
  const mod = (await import("../src/index.ts")).default;
  assert.equal((await mod.fetch(new Request("https://m.test/cve?cve_id=CVE-2014-0160"), { ...upstream().env, CVE_LOG: broken } as any)).status, 200);
  assert.equal((await mod.fetch(new Request("https://m.test/cve?cve_id=CVE-2014-0160"), upstream().env as any)).status, 200);
});

// ---------- the flat answer
// Sentences are checked by their parts: whole ones can repeat the wording of rows in the private pool.
const says = (answer: string, ...parts: string[]) => assert.deepEqual(parts.filter((p) => !answer.includes(p)), []);
const flat = async (query: string, down: Down = {}) => {
  const res = await miner.fetch(new Request(`https://m.test/cve/score?${query}`), upstream(down).env);
  return { status: res.status, body: (await res.json()) as any };
};
/** Every number anywhere in an answer, with where it is. */
const numbers = (v: unknown, at = ""): string[] => typeof v === "number" ? [at] : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => numbers(x, at ? `${at}.${k}` : k)) : [];

test("/cve/score is flat, its only number is the v3 score, and its hash is its own", async () => {
  const { status, body } = await flat("cve_id=cve-2021-44228");
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(body), ["cve_id", "cvss_score", "severity", "cvss_version", "description", "published", "references", "answer", "sources", "limits", "sha256"]);
  assert.deepEqual([body.cve_id, body.cvss_score, body.severity, body.cvss_version], ["CVE-2021-44228", 10, "CRITICAL", "CVSS v3.1 from NVD"]);
  says(body.answer, "CVE-2021-44228", "CVSS v3.1", "10.0 (CRITICAL)", "from NVD.");
  assert.deepEqual(numbers(body), ["cvss_score"]);
  assert.ok(!/EPSS|chance/i.test(JSON.stringify(body)));
  const { sha256, ...rest } = body;
  assert.equal(await sha256Hex(canonicalJson(rest)), sha256);
});

test("/cve/score says why there is no v3 score", async () => {
  const unknown = await flat("cve_id=CVE-2099-99999");
  assert.deepEqual([unknown.status, unknown.body.cvss_score, unknown.body.severity, unknown.body.cvss_version], [200, null, null, null]);
  says(unknown.body.answer, "CVE-2099-99999", "no CVSS v3", "no record");
  assert.deepEqual(numbers(unknown.body), []);

  const down = await flat("cve_id=CVE-2014-0160", { nvd: "throw", osv: true });
  assert.equal(down.status, 503);

  const full = { sources: [{ name: "NVD CVE API 2.0", licence: "x" }], limits: [], result: { cve_id: "CVE-2000-0001", cvss_score: 7.5, severity: "HIGH", cvss_version: "2.0", score_source: "NVD", description: "d", published: "2000-01-01", references: [], note: "No CVSS 3.1 score is published; this is CVSS 2.0." } };
  const old = await flatten(full);
  assert.deepEqual([old.cvss_score, old.severity, old.cvss_version], [null, null, null]);
  says(old.answer, "no CVSS v3", "CVSS v2.0", "different scale");
  const adp = await flatten({ ...full, result: { ...full.result, cvss_version: "3.1", score_source: "NVD record, supplied by 134c704f-9b21-4f2e-91b3-4a467353bcc0", note: "" } });
  says(adp.answer, "7.5 (HIGH)", "CISA-ADP, in the NVD record");
  const rejected = await flatten({ ...full, result: { ...full.result, cvss_score: null, severity: null, cvss_version: null, note: NOTE_REJECTED } });
  says(rejected.answer, "no CVSS v3", "as rejected");
});

test("/cve/score refuses what /cve refuses, and /cve is as before", async () => {
  const bad = await flat("cve_id=not-a-cve");
  assert.equal(bad.status, 400);
  assert.match(bad.body.error.message, /CVE identifier/);
  const { body } = await ask("CVE-2024-3094");
  assert.equal(body.result.cvss_score, 10);
  assert.ok(body.result.epss);
});
