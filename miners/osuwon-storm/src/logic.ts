// The scoring rule of SPEC.md, published before it was tried.
import { ahead, rainIn, round, type Step } from "../../../packages/geo/src/met.ts";

/** Straight lines from 0 through the four values that give 0.25, 0.5, 0.75 and 1. */
export function scale(value: number, marks: readonly [number, number, number, number]): number {
  let from = 0, score = 0;
  for (const [i, mark] of marks.entries()) {
    const to = 0.25 * (i + 1);
    if (value <= mark) return score + (to - score) * (value - from) / (mark - from);
    from = mark;
    score = to;
  }
  return 1;
}

export const WIND = [39, 62, 89, 118] as const;
export const GUST = [60, 90, 120, 160] as const;
export const RAIN = [20, 50, 100, 200] as const;

const EVENTS = /tornado|thunderstorm|hurricane|tropical|typhoon|storm|blizzard|wind|flood|gale|squall/i;
const SEVERITY: Record<string, number> = { Extreme: 0.9, Severe: 0.75, Moderate: 0.5, Minor: 0.25, Unknown: 0.25 };

export interface Alert {
  event: string;
  severity: string;
  starts: string | null;
  ends: string | null;
  headline: string | null;
  score: number;
}

/** The NWS alerts of a storm kind that overlap the window, strongest first. */
export function stormAlerts(features: any[], now: number, end: number): Alert[] {
  const out: Alert[] = [];
  for (const f of features) {
    const p = f?.properties ?? {};
    if (typeof p.event !== "string" || !EVENTS.test(p.event)) continue;
    const starts = p.onset ?? p.effective ?? null, ends = p.ends ?? p.expires ?? null;
    if ((starts && Date.parse(starts) >= end) || (ends && Date.parse(ends) <= now)) continue;
    const score = SEVERITY[p.severity] ?? 0.25;
    out.push({ event: p.event, severity: String(p.severity ?? "Unknown"), starts, ends, headline: p.headline ?? null, score: /\bwatch\b/i.test(p.event) ? Math.min(score, 0.6) : score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

export interface Measured {
  wind_kmh: number;
  gust_kmh: number | null;
  rain_total_mm: number;
  rain_24h_mm: number;
  thunder_pct: number | null;
}

export function measure(steps: readonly Step[]): Measured {
  let wind = 0, gust: number | null = null, total = 0, day = 0, thunder: number | null = null;
  for (const [i, step] of steps.entries()) {
    const now = step.data.instant?.details ?? {};
    if (typeof now.wind_speed === "number") wind = Math.max(wind, now.wind_speed * 3.6);
    if (typeof now.wind_speed_of_gust === "number") gust = Math.max(gust ?? 0, now.wind_speed_of_gust * 3.6);
    const chance = ahead(step)?.details?.probability_of_thunder;
    if (typeof chance === "number") thunder = Math.max(thunder ?? 0, chance);
    total += rainIn(step);
    let within = 0;
    for (let j = i; j < steps.length && steps[j]!.time < step.time + 24 * 3_600_000; j++) within += rainIn(steps[j]!);
    day = Math.max(day, within);
  }
  return { wind_kmh: round(wind), gust_kmh: gust === null ? null : round(gust), rain_total_mm: round(total), rain_24h_mm: round(day), thunder_pct: thunder === null ? null : round(thunder) };
}

export type Level = "LOW" | "MODERATE" | "HIGH" | "SEVERE";
export const levelOf = (score: number): Level => (score < 0.25 ? "LOW" : score < 0.5 ? "MODERATE" : score < 0.75 ? "HIGH" : "SEVERE");

export interface Scored {
  risk_score: number;
  risk_level: Level;
  components: Record<string, number | null>;
  /** The part that gave the score. */
  driver: string;
}

export function scoreStorm(m: Measured, alerts: readonly Alert[]): Scored {
  const components: Record<string, number | null> = {
    wind: scale(m.wind_kmh, WIND),
    gust: m.gust_kmh === null ? null : scale(m.gust_kmh, GUST),
    rain: scale(m.rain_24h_mm, RAIN),
    thunder: m.thunder_pct === null ? null : 0.5 * m.thunder_pct / 100,
    official_alerts: alerts.length ? Math.max(...alerts.map((a) => a.score)) : null,
  };
  let driver = "wind", top = 0;
  for (const [name, value] of Object.entries(components)) {
    if (value === null) continue;
    components[name] = round(value, 4);
    if (value > top) [driver, top] = [name, value];
  }
  const risk_score = round(top, 4);
  return { risk_score, risk_level: levelOf(risk_score), components, driver };
}
