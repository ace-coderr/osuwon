import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { COVERED, downtime, githubStretches, leftOut, serviceFrom, spanFrom, touches, type Incident, type Provider } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-sla/1.0 github.com/ace-coderr/osuwon";
interface Record_ {
  owner: string;
  name: string;
  url: string;
  feed: string;
  /** The shape of the list: an Atlassian Statuspage (GitHub's is one), Google's, or Slack's. */
  kind: "statuspage" | "google" | "slack";
  counts: string;
  /** What is said where no uptime figure of the provider's is used. */
  noTarget?: string;
  /** What the published figure is, where it needs saying. */
  targetIs?: string;
}
const COMPONENTS = "a component's major outage in full and its partial outage at three tenths, as its status page counts them";
const page = (owner: string, host: string, more: Partial<Record_> = {}): Record_ => ({ owner, name: `${owner} status page`, url: `https://${host}/history`, feed: `https://${host}/api/v2/incidents.json`, kind: "statuspage", counts: COMPONENTS, ...more });
const googles = (name: string, url: string, feed: string): Record_ => ({ owner: "Google", name, url, feed, kind: "google", counts: "outages and disruptions, in any region" });
const ENTERPRISE = { targetIs: "Atlassian's figure for its Enterprise plan (99.9% for Premium)" };
const RECORD: Record<Provider, Record_> = {
  github: page("GitHub", "www.githubstatus.com", { name: "GitHub Status API" }),
  dropbox: page("Dropbox", "status.dropbox.com", { noTarget: "No uptime figure published by Dropbox is used here" }),
  zoom: page("Zoom", "www.zoomstatus.com", { noTarget: "No uptime figure published by Zoom is used here" }),
  jira: page("Atlassian", "jira-software.status.atlassian.com", ENTERPRISE),
  confluence: page("Atlassian", "confluence.status.atlassian.com", ENTERPRISE),
  google: googles("Google Cloud Service Health", "https://status.cloud.google.com/summary", "https://status.cloud.google.com/incidents.json"),
  workspace: googles("Google Workspace Status Dashboard", "https://www.google.com/appsstatus/dashboard/summary", "https://www.google.com/appsstatus/dashboard/incidents.json"),
  maps: googles("Google Maps Platform status", "https://status.cloud.google.com/maps-platform/summary", "https://status.cloud.google.com/maps-platform/incidents.json"),
  slack: { owner: "Slack", name: "Slack Status API", url: "https://slack-status.com/", feed: "https://slack-status.com/api/v2.0.0/history", kind: "slack", counts: "incidents and outages", noTarget: "Slack's agreement states no uptime figure" },
};
const HOSTS = [...new Set(Object.values(RECORD).map((r) => new URL(r.feed).host))];
const LIMITS = [
  "It is the provider's own record: what the provider posted on its status page. Problems it did not post are not counted, and no one here monitors the service.",
  "Status pages with components (GitHub, Dropbox, Zoom, Jira, Confluence): each component's own status is followed, a major outage counted in full, a partial one at three tenths and degraded performance not at all; for a whole service, any component's outage counts. Google and Slack: the whole of each counted incident. A provider's agreement measures downtime in its own way and decides any credit by that.",
  "A provider lists only so many past incidents. A period that starts before its oldest listed incident is not measured.",
  "The target is the figure in the provider's published terms for its most redundant setup; other plans and setups have other figures.",
  `Services covered: ${COVERED}.`,
];
const kept = new Map<Provider, { at: number; incidents: Incident[]; oldest: number }>();

const at = (text: unknown) => Date.parse(String(text ?? ""));

/** The provider's list as incidents. A missing end means it is still going on. */
export function read(provider: Provider, body: any, now: number): { incidents: Incident[]; oldest: number } {
  const { kind, owner } = RECORD[provider];
  const list: any[] = kind === "statuspage" ? body?.incidents : body;
  if (!Array.isArray(list) || !list.length) throw upstreamError(`${owner} sent a status history in an unknown shape`);
  const incidents = list.flatMap((i): Incident | Incident[] => {
    if (kind === "statuspage") return githubStretches(i, now);
    if (kind === "slack") return { from: at(i.date_created), to: i.status === "resolved" ? at(i.date_updated) : now, parts: [], counted: i.type === "incident" || i.type === "outage" };
    // Google's Workspace dashboard lists ChromeOS too, which is not part of Workspace.
    const parts = (i.affected_products ?? []).map((p: any) => String(p.title)).filter((p: string) => provider !== "workspace" || p !== "ChromeOS");
    return { from: at(i.begin), to: at(i.end) || now, parts, counted: parts.length > 0 && (i.status_impact === "SERVICE_OUTAGE" || i.status_impact === "SERVICE_DISRUPTION") };
  });
  const listed = list.map((i) => at(kind === "statuspage" ? i.created_at : kind === "google" ? i.begin : i.date_created)).filter(Number.isFinite);
  return { incidents: incidents.filter((i) => Number.isFinite(i.from) && Number.isFinite(i.to)), oldest: Math.min(...listed) };
}

async function history(provider: Provider, env: Env) {
  const have = kept.get(provider);
  if (have && Date.now() - have.at < 300_000) return have;
  const res = await safeFetch(RECORD[provider].feed, { allow: HOSTS, timeoutMs: 8_000, maxBytes: 3_000_000, cacheTtl: 300, headers: { "user-agent": AGENT, accept: "application/json" }, fetcher: env.FETCHER });
  if (res.status !== 200) throw upstreamError(`${RECORD[provider].owner}'s status history answered ${res.status}`);
  let body: unknown;
  try {
    body = JSON.parse(res.text);
  } catch {
    throw upstreamError(`${RECORD[provider].owner}'s status history is not JSON`);
  }
  const entry = { at: Date.now(), ...read(provider, body, Date.now()) };
  kept.set(provider, entry);
  return entry;
}

const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const miner = createMiner<Env>({
  miner: "osuwon-sla",
  version: "1.0.0",
  intent: "SLA_COMPLIANCE_GENERAL",
  path: "/sla",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 12_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: HOSTS }),
  async answer(params, env) {
    const serviceText = requireText(params, "service", 200);
    const periodText = requireText(params, "period", 100);
    const service = serviceFrom(serviceText);
    const span = spanFrom(periodText);
    const inputs = { service: serviceText, period: periodText };
    const method = "Reads the provider's own status history, adds up the downtime it records in the period (overlaps once; a partial outage of a component at three tenths, as such status pages do), and sets it against the figure in its published terms where one is used. No language model.";
    const source = service ? [{ name: RECORD[service.provider].name, url: RECORD[service.provider].url, date: day(Date.now()), licence: `${RECORD[service.provider].owner}'s public status record` }] : [];
    const nothing = (why: string) => ({
      inputs, method, sources: source, limits: LIMITS,
      result: { answer: `No uptime figure is given: ${why}.`, service: service?.label ?? serviceText, uptime_pct: null, sla_target_pct: service?.target ?? null, compliant: null, period: periodText },
    });
    const why = service ? null : leftOut(serviceText);
    if (!service) return nothing(`"${serviceText}" is not a service measured here${why ? `: ${why}` : ""}. Covered: ${COVERED}`);
    if (!span) return nothing(`"${periodText}" does not name a period that has begun; for example "last 30 days", "November 2026" or "Q3 2026"`);
    const owner = RECORD[service.provider].owner;
    const { incidents, oldest } = await history(service.provider, env);
    if (oldest > span.from) return nothing(`${owner}'s list of past incidents begins on ${day(oldest)}, so a period from ${day(span.from)} cannot be measured`);
    const mine = incidents.filter((i) => touches(i.parts, service.part));
    const counted = mine.filter((i) => i.counted);
    const down = downtime(counted, span);
    // Incidents of the service that added no downtime.
    const lesser = downtime(mine.filter((i) => !i.counted && !counted.some((c) => i.id !== undefined && c.id === i.id)), span).count;
    const uptime = Math.round((100 - (100 * down.ms) / (span.to - span.from)) * 10_000) / 10_000;
    const minutes = Math.round(down.ms / 60_000);
    const compliant = service.target === null ? null : uptime >= service.target;
    const period = `${day(span.from)} to ${day(span.to - 1)}`;
    const { targetIs, noTarget } = RECORD[service.provider];
    const against = service.target === null ? `${noTarget}, so compliance is not judged.` : `${compliant ? "That meets" : "That is below"} the published target of ${service.target}%${targetIs ? `, ${targetIs}` : ""}.`;
    return {
      inputs, method, sources: source, limits: LIMITS,
      result: {
        answer: `${service.label} had ${uptime}% uptime from ${period}, by ${owner}'s own status record: ${down.count} counted incident${down.count === 1 ? "" : "s"}, ${minutes} minutes. ${against}`,
        service: service.label,
        uptime_pct: uptime,
        sla_target_pct: service.target,
        compliant,
        period,
        window_start: new Date(span.from).toISOString().slice(0, 19) + "Z",
        window_end: new Date(span.to).toISOString().slice(0, 19) + "Z",
        counted: RECORD[service.provider].counts,
        incidents: down.count,
        downtime_minutes: minutes,
        other_incidents_not_counted: lesser,
        record_begins: day(oldest),
      },
    };
  },
});

export default { fetch: miner.fetch };
