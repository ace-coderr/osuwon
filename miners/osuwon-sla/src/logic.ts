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

/** The stretch of time named, up to now. Null when the words name none, or one that has not begun. */
export function spanFrom(text: string, now = Date.now()): Span | null {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim().replace(/^(the|over the|in|during|for) /, "");
  const d = new Date(now), y = d.getUTCFullYear(), m = d.getUTCMonth();
  const months = (year: number, month: number, count = 1): Span | null => {
    const from = Date.UTC(year, month, 1), to = Math.min(now, Date.UTC(year, month + count, 1));
    return from < to ? { from, to } : null;
  };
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
  if (/^(last|previous) month$/.test(t)) return months(y, m - 1);
  if (/^(this month|month to date)$/.test(t)) return months(y, m);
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
}

/** Time inside the span covered by the incidents, overlaps counted once, and how many touched it. */
export function downtime(incidents: Incident[], span: Span): { ms: number; count: number } {
  let ms = 0, count = 0, end = span.from;
  for (const i of [...incidents].sort((a, b) => a.from - b.from)) {
    if (i.to <= span.from || i.from >= span.to) continue;
    count++;
    const start = Math.max(i.from, end), stop = Math.min(i.to, span.to);
    if (stop > start) (ms += stop - start), (end = stop);
  }
  return { ms, count };
}
