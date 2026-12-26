// Which service and which stretch of time a question means, and how much of that time the provider posted an outage.

export type Provider = "github" | "google" | "slack";
export interface Service {
  provider: Provider;
  /** The name as the provider's list uses it; null for the whole of GitHub or Slack. */
  part: string | null;
  label: string;
  /** The uptime the provider's own agreement states, or null where it states no figure. */
  target: number | null;
}

const GITHUB_PARTS: [RegExp, string][] = [
  [/\bactions\b/, "Actions"], [/\bpages\b/, "Pages"], [/\bissues\b/, "Issues"], [/\bpull requests?\b/, "Pull Requests"], [/\bgit operations?\b|\bgit\b/, "Git Operations"],
  [/\bweb ?hooks?\b/, "Webhooks"], [/\bapi\b/, "API Requests"], [/\bpackages\b/, "Packages"], [/\bcopilot\b/, "Copilot"],
];
const GOOGLE: [RegExp, string, number][] = [
  [/\bcompute engine\b|\bgce\b/, "Google Compute Engine", 99.99], [/\bcloud storage\b|\bgcs\b/, "Google Cloud Storage", 99.95], [/\bcloud sql\b/, "Google Cloud SQL", 99.99],
  [/\bbig ?query\b/, "Google BigQuery", 99.99], [/\bcloud run\b/, "Cloud Run", 99.95], [/\bkubernetes engine\b|\bgke\b/, "Google Kubernetes Engine", 99.95],
];
export const COVERED = "GitHub (and its Actions, Pages, Issues, Pull Requests, Git Operations, Webhooks, API Requests, Packages and Copilot), Slack, and Google Cloud's Compute Engine, Cloud Storage, Cloud SQL, BigQuery, Cloud Run and Kubernetes Engine";

/** The service named, or null. A part of GitHub that is not on its list is not taken for the whole. */
export function serviceFrom(text: string): Service | null {
  const t = text.toLowerCase().replace(/[’']s\b/g, "").replace(/\s+/g, " ").trim();
  if (/\b(github|gh)\b/.test(t)) {
    const part = GITHUB_PARTS.find(([re]) => re.test(t))?.[1] ?? null;
    const rest = t.replace(/\b(github|gh|the|service|platform|uptime|status|sla|overall|as a whole|com)\b|\.com/g, "").replace(/[^a-z0-9]+/g, "");
    return part === null && rest ? null : { provider: "github", part, label: part ? `GitHub ${part}` : "GitHub", target: 99.9 };
  }
  if (/\bslack\b/.test(t)) return { provider: "slack", part: null, label: "Slack", target: null };
  if (/\b(aws|amazon|azure|microsoft|oracle|alibaba|cloudflare)\b/.test(t)) return null;
  const google = GOOGLE.find(([re]) => re.test(t));
  return google ? { provider: "google", part: google[1], label: google[1].startsWith("Google") ? google[1] : `Google ${google[1]}`, target: google[2] } : null;
}

export interface Span {
  from: number;
  to: number;
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAY = 86_400_000;
const WORDS: Record<string, number> = { seven: 7, fourteen: 14, thirty: 30, sixty: 60, ninety: 90 };

/** The stretch of time named, up to now. Null when the words name none, or one that has not begun. */
export function spanFrom(text: string, now = Date.now()): Span | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim().replace(/^(over the|the|in|during|for|over) /, "").replace(/\b(seven|fourteen|thirty|sixty|ninety)\b/g, (w) => String(WORDS[w]));
  const d = new Date(now), y = d.getUTCFullYear(), m = d.getUTCMonth();
  const months = (year: number, month: number, count = 1): Span | null => {
    const from = Date.UTC(year, month, 1), to = Math.min(now, Date.UTC(year, month + count, 1));
    return from < to ? { from, to } : null;
  };
  // Two dates, the last day included; or everything since one.
  const range = /^(?:from |between )?(\d{4}-\d\d-\d\d) (?:to|and|until|through|-) (\d{4}-\d\d-\d\d)$/.exec(t);
  const since = /^since (\d{4}-\d\d-\d\d)$/.exec(t);
  if (range || since) {
    const from = Date.parse((range ?? since)![1]!), to = range ? Math.min(now, Date.parse(range[2]!) + DAY) : now;
    return from < to ? { from, to } : null;
  }
  // A month named without a year is the latest one that has begun.
  const alone = MONTHS.indexOf(t);
  if (alone >= 0) return months(alone <= m ? y : y - 1, alone);
  const rolling = /^(?:last|past|previous|trailing) (\d{1,4}) ?(hour|day|week|month|d)s?$/.exec(t) ?? /^(\d{1,4}) ?(hour|day|week|month|d)s?$/.exec(t);
  if (rolling) {
    const n = Number(rolling[1]), unit = rolling[2]!;
    const length = n * (unit === "hour" ? DAY / 24 : unit === "week" ? 7 * DAY : unit === "month" ? 30 * DAY : DAY);
    return n > 0 ? { from: now - length, to: now } : null;
  }
  if (/^(last|past) 24 ?h(ours)?$|^past day$|^last day$/.test(t)) return { from: now - DAY, to: now };
  if (/^past week$|^last week$/.test(t)) return { from: now - 7 * DAY, to: now };
  if (/^past month$/.test(t)) return { from: now - 30 * DAY, to: now };
  if (/^past year$/.test(t)) return { from: now - 365 * DAY, to: now };
  if (/^(last|previous)( calendar)? month$/.test(t)) return months(y, m - 1);
  if (/^((this|current)( calendar)? month|month to date)$/.test(t)) return months(y, m);
  if (/^(last|previous) quarter$/.test(t)) return months(y, Math.floor(m / 3) * 3 - 3, 3);
  if (/^this quarter$/.test(t)) return months(y, Math.floor(m / 3) * 3, 3);
  if (/^(this year|year to date|ytd)$/.test(t)) return months(y, 0, 12);
  if (/^last year$/.test(t)) return months(y - 1, 0, 12);
  const quarter = /^q([1-4]) (\d{4})$/.exec(t) ?? null;
  if (quarter) return months(Number(quarter[2]), (Number(quarter[1]) - 1) * 3, 3);
  const named = /^([a-z]{3,9})\.? (\d{4})$/.exec(t);
  const month = named ? MONTHS.findIndex((x) => x === named[1] || x.slice(0, 3) === named[1]) : -1;
  if (named && month >= 0) return months(Number(named[2]), month);
  const iso = /^(\d{4})-(\d{2})$/.exec(t);
  if (iso && +iso[2]! >= 1 && +iso[2]! <= 12) return months(+iso[1]!, +iso[2]! - 1);
  return /^\d{4}$/.test(t) ? months(Number(t), 0, 12) : null;
}

export interface Incident {
  from: number;
  to: number;
  parts: string[];
  counted: boolean;
  /** How much of this time is downtime: 1 unless a provider's own count says less. */
  weight?: number;
  /** The provider's incident, where it is given in several stretches. */
  id?: string;
}

/** How GitHub's status page counts a component's time: a major outage in full, a partial one at three tenths, "degraded" at nothing. */
const GITHUB_WEIGHT: Record<string, number> = { major_outage: 1, partial_outage: 0.3 };

/**
 * One GitHub incident as stretches of downtime, from the status each component had between the incident's updates. An
 * incident that gives no component status is counted whole when GitHub calls it major or critical, for GitHub as a whole.
 */
export function githubStretches(incident: any, now: number): Incident[] {
  const id = String(incident.id ?? incident.created_at);
  const end = Date.parse(incident.resolved_at ?? "") || now;
  const severe = incident.impact === "major" || incident.impact === "critical";
  const found: Incident[] = [];
  const held = new Map<string, { status: string; at: number }>();
  const named = new Set<string>((incident.components ?? []).map((c: any) => String(c.name)));
  const close = (part: string, to: number) => {
    const was = held.get(part);
    const weight = was && GITHUB_WEIGHT[was.status];
    if (weight && to > was.at) found.push({ from: was.at, to, parts: [part], counted: true, weight, id });
  };
  let stated = false;
  const updates = [...(incident.incident_updates ?? [])].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  for (const update of updates) {
    for (const component of update.affected_components ?? []) {
      const part = String(component.name), at = Date.parse(update.created_at);
      stated = true;
      named.add(part);
      close(part, at);
      held.set(part, { status: String(component.new_status), at });
    }
  }
  for (const part of held.keys()) close(part, end);
  const from = Date.parse(incident.started_at ?? incident.created_at ?? "");
  if (!stated && severe) return [{ from, to: end, parts: [...named], counted: true, weight: 1, id }];
  // A service the incident names without any outage is kept, to be said as an incident that was not counted.
  const without = [...named].filter((part) => !found.some((f) => f.parts.includes(part)));
  if (without.length || !named.size) found.push({ from, to: end, parts: without, counted: false, id });
  return found;
}

/** Time inside the span covered by the incidents and how many touched it. Where stretches overlap, the heaviest counts once. */
export function downtime(incidents: Incident[], span: Span): { ms: number; count: number } {
  const live = incidents.filter((i) => i.to > span.from && i.from < span.to);
  const edges = [...new Set(live.flatMap((i) => [Math.max(i.from, span.from), Math.min(i.to, span.to)]))].sort((a, b) => a - b);
  let ms = 0;
  for (let k = 1; k < edges.length; k++) {
    let heaviest = 0;
    for (const i of live) if (i.from <= edges[k - 1]! && i.to >= edges[k]!) heaviest = Math.max(heaviest, i.weight ?? 1);
    ms += heaviest * (edges[k]! - edges[k - 1]!);
  }
  return { ms, count: new Set(live.map((i, n) => i.id ?? n)).size };
}
