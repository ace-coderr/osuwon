import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { read } from "../src/index.ts";
import { downtime, githubStretches, leftOut, serviceFrom, spanFrom, touches } from "../src/logic.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

test("services and periods are read from the words, and nothing else is taken for them", () => {
  assert.deepEqual(["GitHub", "GitHub Actions", "github api", "Slack", "BigQuery", "GKE"].map((t) => serviceFrom(t)?.label), ["GitHub", "GitHub Actions", "GitHub API Requests", "Slack", "Google BigQuery", "Google Kubernetes Engine"]);
  for (const text of ["AWS S3", "Azure Cloud Storage", "Cloudflare", "GitHub Codespaces", "Frobnicator"]) assert.equal(serviceFrom(text), null, text);
  const span = (t: string) => { const s = spanFrom(t, now); return s && [day(s.from), day(s.to - 1)]; };
  assert.deepEqual(span("last 30 days"), ["2026-11-26", "2026-12-26"]);
  assert.deepEqual(span("November 2026"), ["2026-11-01", "2026-11-30"]);
  assert.deepEqual(span("Q3 2026"), ["2026-07-01", "2026-09-30"]);
  assert.deepEqual(span("last month"), ["2026-11-01", "2026-11-30"]);
  assert.deepEqual(span("December 2026"), ["2026-12-01", "2026-12-26"]);
  for (const text of ["January 2027", "next month", "recently", "last 0 days"]) assert.equal(span(text), null, text);
  assert.deepEqual(span("2026-11-01 to 2026-11-30"), ["2026-11-01", "2026-11-30"]);
  assert.deepEqual(span("since 2026-12-01"), ["2026-12-01", "2026-12-26"]);
  assert.deepEqual(span("November"), ["2026-11-01", "2026-11-30"]);
  assert.deepEqual(span("last thirty days"), span("last 30 days"));
  assert.deepEqual(span("current month"), ["2026-12-01", "2026-12-26"]);
  assert.deepEqual(span("last calendar month"), ["2026-11-01", "2026-11-30"]);
});

test("overlapping incidents are counted once and only inside the period", () => {
  const i = (from: number, to: number) => ({ from, to, parts: [], counted: true });
  assert.deepEqual(downtime([i(0, 10), i(5, 20), i(90, 200), i(300, 400)], { from: 8, to: 100 }), { ms: 22, count: 3 });
});

const feed = {
  incidents: [
    { created_at: "2025-01-01T00:00:00Z", resolved_at: "2025-01-01T01:00:00Z", impact: "minor", components: [] },
    { created_at: "2026-11-10T00:00:00Z", resolved_at: "2026-11-10T03:00:00Z", impact: "major", components: [{ name: "Actions" }] },
    { created_at: "2026-11-20T00:00:00Z", resolved_at: "2026-11-20T01:00:00Z", impact: "minor", components: [{ name: "Actions" }] },
  ],
};
let caller = 0;
const ask = async (service: string, period: string) => {
  const res = await worker.fetch(new Request(`https://m.test/sla?${new URLSearchParams({ service, period })}`, { headers: { "cf-connecting-ip": `10.5.0.${++caller}` } }), { FETCHER: async () => new Response(JSON.stringify(feed)) } as any);
  return (await res.json()) as any;
};

test("a component is charged for its own outage, not for the incident's", () => {
  const update = (created_at: string, ...states: [string, string][]) => ({ created_at, affected_components: states.map(([name, new_status]) => ({ name, new_status })) });
  const incident = {
    id: "x", created_at: "2026-11-02T10:00:00Z", resolved_at: "2026-11-02T14:00:00Z", impact: "critical", components: [{ name: "Actions" }, { name: "Webhooks" }],
    incident_updates: [update("2026-11-02T10:00:00Z", ["Actions", "major_outage"], ["Webhooks", "degraded_performance"]), update("2026-11-02T11:00:00Z", ["Actions", "partial_outage"]), update("2026-11-02T13:00:00Z", ["Actions", "operational"], ["Webhooks", "operational"])],
  };
  const span = { from: Date.parse("2026-11-01"), to: Date.parse("2026-12-01") };
  const of = (part: string | null) => downtime(githubStretches(incident, span.to).filter((i) => i.counted && (part === null || i.parts.includes(part))), span);
  // An hour of major outage, then two hours of partial outage at three tenths.
  assert.deepEqual(of("Actions"), { ms: 1.6 * 3_600_000, count: 1 });
  assert.deepEqual(of(null), { ms: 1.6 * 3_600_000, count: 1 });
  assert.deepEqual(of("Webhooks"), { ms: 0, count: 0 });
});

test("uptime is worked out from the provider's record and set against its target", async () => {
  assert.equal(read("github", feed, now).incidents.filter((i) => i.counted).length, 1);
  const r = await ask("GitHub Actions", "November 2026");
  // Three hours out of thirty days.
  assert.deepEqual([r.uptime_pct, r.sla_target_pct, r.compliant, r.incidents, r.downtime_minutes, r.other_incidents_not_counted], [99.5833, 99.9, false, 1, 180, 1]);
  assert.match(r.answer, /by GitHub's own status record/);
  const whole = await ask("GitHub Pages", "November 2026");
  assert.deepEqual([whole.uptime_pct, whole.compliant], [100, true]);
});

test("a period older than the record, and a service not covered, get no figure", async () => {
  const old = await ask("GitHub", "2024");
  assert.equal(old.uptime_pct, null);
  assert.match(old.answer, /begins on 2025-01-01/);
  assert.equal((await ask("AWS", "last 30 days")).uptime_pct, null);
});

test("more services and their parts are read, and ones whose terms forbid it are named with why", () => {
  const asked = ["Dropbox", "Dropbox API", "Zoom Meetings", "Zoom Phone", "Jira Software", "Confluence", "Gmail", "Google Workspace", "Google Maps Platform", "Geocoding API", "Did Dropbox meet its SLA?", "Did GitHub meet its SLA?"];
  assert.deepEqual(asked.map((t) => serviceFrom(t)?.label), ["Dropbox", "Dropbox API", "Zoom Meetings", "Zoom Phone", "Jira", "Confluence", "Gmail", "Google Workspace", "Google Maps Platform", "Google Maps Platform Geocoding API", "Dropbox", "GitHub"]);
  assert.deepEqual(["Is Zoom meeting its SLA?", "Did Google Meet meet its target?", "google meet", "Zoom meetings"].map((t) => serviceFrom(t)?.label), ["Zoom", "Google Meet", "Google Meet", "Zoom Meetings"]);
  assert.equal(serviceFrom("Did Google meet its SLA?"), null);
  assert.deepEqual(["Was Confluence available last month", "Zoom uptime in November 2026", "GitHub over the past 30 days"].map((t) => serviceFrom(t)?.label), ["Confluence", "Zoom", "GitHub"]);
  for (const text of ["Jira Service Management", "Dropbox Sign", "OpenAI API", "AWS S3", "Discord", "Cloudflare", "Microsoft Teams", "Oracle Cloud SQL"]) assert.equal(serviceFrom(text), null, text);
  assert.match(leftOut("OpenAI API")!, /forbid/);
  assert.equal(leftOut("Gmail"), null);
});

test("a product given in regions is charged for an outage in any of them, and ChromeOS is not Workspace", () => {
  const update = (name: string, status: string, hour: number) => ({ created_at: `2026-12-10T${hour}:00:00Z`, affected_components: [{ name, new_status: status }] });
  const zoom = read("zoom", { incidents: [{ id: "a", created_at: "2026-12-10T10:00:00Z", resolved_at: "2026-12-10T12:00:00Z", incident_updates: [update("Zoom Phone - APAC - Calling", "major_outage", 10), update("Zoom Phone - APAC - Calling", "operational", 12)] }] }, now);
  const stretch = zoom.incidents.filter((i) => i.counted);
  assert.equal(stretch.length, 1);
  assert.deepEqual([touches(stretch[0]!.parts, "Zoom Phone"), touches(stretch[0]!.parts, "Zoom Meetings"), touches(stretch[0]!.parts, null)], [true, false, true]);
  const google = read("workspace", [{ begin: "2026-12-10T10:00:00Z", end: "2026-12-10T11:00:00Z", status_impact: "SERVICE_OUTAGE", affected_products: [{ title: "ChromeOS" }] }], now);
  assert.equal(google.incidents[0]!.counted, false);
});

test("a service with no published figure of its own gets its uptime and no verdict", async () => {
  const list = { incidents: [{ id: "old", created_at: "2026-01-01T00:00:00Z", resolved_at: "2026-01-01T01:00:00Z", impact: "minor", components: [], incident_updates: [] }] };
  const res = await worker.fetch(new Request("https://m.test/sla?service=Dropbox&period=last+30+days", { headers: { "cf-connecting-ip": "10.9.0.1" } }), { FETCHER: async () => new Response(JSON.stringify(list)) } as any);
  const body = (await res.json()) as any;
  assert.deepEqual([res.status, body.uptime_pct, body.sla_target_pct, body.compliant], [200, 100, null, null]);
  assert.match(body.answer, /Dropbox had 100% uptime .* by Dropbox's own status record.*not judged/);
});
