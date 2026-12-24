import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build, inputs, page } from "./build-pack.mjs";

const data = inputs();
const pack = build(data);
const statements = pack.incidents.flatMap((i) => i.statements.map((s) => ({ ...s, incident: i.id, kind: "statement" })));
const all = [...pack.records, ...statements];
const file = (name) => readFileSync(new URL(`../../docs/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const cutoffOf = (id) => pack.incidents.find((i) => i.id === id).cutoff.slice(0, 10);
const realDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

test("the published pack is what the data builds", () => {
  assert.equal(file("cascade-pack.json"), `${JSON.stringify(pack, null, 1)}\n`);
  assert.equal(file("cascade-pack.md"), page(pack));
});

test("no id is used twice", () => {
  assert.equal(new Set(all.map((r) => r.id)).size, all.length);
});

test("every record has the ten fields", () => {
  for (const r of pack.records) {
    for (const key of ["id", "incident", "order", "organisation", "relation", "claim", "claim_type", "published", "source_url", "checked"]) assert.ok(r[key], `${r.id}: ${key}`);
    assert.ok([1, 2, 3].includes(r.order), r.id);
    assert.ok(["fact", "estimate", "unknown"].includes(r.claim_type), r.id);
    assert.match(r.source_url, /^https:\/\//, r.id);
  }
});

test("dates are real, and nothing is dated after the day it was checked", () => {
  for (const r of all) {
    assert.ok(realDate(r.published), `${r.id}: ${r.published}`);
    assert.ok(realDate(r.checked), `${r.id}: ${r.checked}`);
    assert.ok(r.published <= r.checked && r.checked <= pack.checked, `${r.id}: ${r.published} ${r.checked}`);
  }
});

test("a replay before the cut-off sees only what was public before it", () => {
  for (const r of all) {
    const before = r.published < cutoffOf(r.incident);
    const early = r.kind === "link" || r.kind === "evidence";
    assert.equal(before, early, `${r.id}: ${r.published}`);
  }
  for (const r of pack.records.filter((x) => x.kind === "evidence")) {
    const day = `${r.archive.captured.slice(0, 4)}-${r.archive.captured.slice(4, 6)}-${r.archive.captured.slice(6, 8)}`;
    assert.ok(day <= r.published, r.id);
  }
});

test("a confirmation or a report is never dated earlier than the data says", () => {
  for (const [id, incident] of Object.entries(data.rewind.incidents)) {
    for (const s of incident.confirmed_shops) assert.ok(pack.records.find((r) => r.id === `${id}:confirmation:${s.shop}`).published >= (s.confirmation.date ?? s.confirmation.read), s.shop);
  }
});

test("no shop appears that is not confirmed", () => {
  const confirmed = new Set(Object.values(data.rewind.incidents).flatMap((i) => i.confirmed_shops.map((s) => s.shop)));
  for (const r of pack.records.filter((x) => x.incident in data.rewind.incidents)) assert.ok(confirmed.has(r.organisation), r.id);
  // Any web address anywhere in the pack is a confirmed shop, a supplier's host or a source.
  const hosts = new Set();
  for (const r of [...all, ...pack.links]) {
    for (const url of [r.source_url, r.archive?.page_url]) if (url) hosts.add(new URL(url).hostname.replace(/^www\./, ""));
    if (r.archive) hosts.add(r.archive.host);
  }
  const rules = JSON.stringify(pack.incidents.map((i) => i.rules ?? ""));
  const names = JSON.stringify(pack).match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|co)(?:\.(?:au|nz|uk))?\b/g) ?? [];
  for (const name of names) {
    const bare = name.replace(/^www\./, "");
    assert.ok(confirmed.has(bare) || hosts.has(bare) || bare === "github.com" || rules.includes(bare), name);
  }
});

test("sales, earnings and no material impact stay apart", () => {
  const words = { sales: /earnings|EBIT|material/i, earnings: /\bsales\b|material/i, "no material financial impact": /\bsales\b|earnings|EBIT/i };
  const measured = all.filter((r) => words[r.measure]);
  assert.deepEqual([...new Set(measured.map((r) => r.measure))].sort(), Object.keys(words).sort());
  for (const r of measured) assert.doesNotMatch(r.claim, words[r.measure], r.id);
});

test("every quoted sentence is the one the data holds", () => {
  const held = new Set([...data.links.links.map((l) => l.quote), data.cases["woolworths-2026-12"].company_reported.quote,
    ...Object.values(data.cases["woolworths-2026-12"].later_reports).flatMap((r) => r.quotes),
    ...data.cases["woolworths-2026-12"].company_updates.flatMap((u) => u.quotes)]);
  for (const r of all) if (r.quote) assert.ok(held.has(r.quote), r.id);
});

test("a source or a page that was not audited stops the build", () => {
  const without = (part) => ({ ...data, audit: { ...data.audit, [part]: {} } });
  assert.throws(() => build(without("sources")), /not audited/);
  assert.throws(() => build(without("captures")), /not audited/);
});
