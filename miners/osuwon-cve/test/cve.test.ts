import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import miner from "../src/index.ts";
import { cveId, cvss3BaseScore, disagreements, kevEntry, pickRating } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

// Fixtures are trimmed copies of real NVD, CISA KEV and GitHub Advisory records fetched on 2026-12-20.
const fixture = (name: string) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");

type Down = { nvd?: number | "throw"; kev?: boolean; epss?: boolean; osv?: boolean };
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
    if (url.hostname === "raw.githubusercontent.com") return down.kev ? reply("", 500) : reply(fixture("kev.json"));
    if (url.hostname === "api.first.org") return down.epss ? reply("", 500) : reply('{"data":[{"cve":"x","epss":"0.99999","percentile":"1.0","date":"2026-12-20"}]}');
    if (down.osv) return reply("", 500);
    if (url.pathname.endsWith("CVE-2021-44228")) return reply('{"id":"CVE-2021-44228","aliases":["GHSA-jfh8-c2jp-5v3q"]}');
    if (url.pathname.includes("GHSA-jfh8")) return reply(fixture("ghsa-log4j.json"));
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

test("CISA's file is read only when NVD cannot answer", async () => {
  const up = upstream();
  await miner.fetch(new Request("https://m.test/cve?cve_id=CVE-2021-44228"), up.env);
  assert.ok(!up.seen.some((u) => u.includes("known_exploited")));
  assert.equal((await ask("CVE-2021-44228", { nvd: 503 })).body.result.kev.date_added, "2021-12-10");
  const blind = await ask("CVE-2021-44228", { nvd: 503, kev: true });
  assert.deepEqual(blind.body.result.kev, { listed: null });
  assert.ok(blind.body.limits.some((l: string) => /KEV list could not be checked/.test(l)));
});

test("an unknown CVE gets no score, and bad input no lookup", async () => {
  const unknown = await ask("CVE-2099-99999");
  assert.equal(unknown.status, 200);
  assert.deepEqual([unknown.body.result.cvss_score, unknown.body.result.severity], [null, null]);
  assert.match(unknown.body.result.description, /No record found/);
  for (const bad of ["log4shell", "", "CVE-21-1"]) assert.equal((await ask(bad)).status, 400, bad);
  assert.equal(cveId("see cve-2021-44228."), "CVE-2021-44228");
});

test("the KEV entry is read without parsing the file", () => {
  assert.equal(kevEntry(fixture("kev.json"), "CVE-2021-44228").vendorProject, "Apache");
  assert.equal(kevEntry(fixture("kev.json"), "CVE-2024-3094"), null);
});
