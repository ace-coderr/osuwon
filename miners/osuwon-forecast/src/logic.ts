// The high, the low, the rain and one word for the sky over a window.
import { ahead, rainIn, round, type Step } from "../../../packages/geo/src/met.ts";

export interface Summary {
  temp_max_c: number | null;
  temp_min_c: number | null;
  precipitation_probability_pct: number | null;
  precipitation_mm: number;
  condition: string | null;
}

const SKY: Record<string, string> = { clearsky: "clear", fair: "mostly clear", partlycloudy: "partly cloudy", cloudy: "cloudy", fog: "fog" };

/** "lightrainshowers_day" is rain, "heavysnowandthunder" is snow. */
export function kindOf(symbol: string): { sky: string | null; wet: "rain" | "sleet" | "snow" | null; thunder: boolean } {
  const code = symbol.replace(/_(?:day|night|polartwilight)$/, "");
  const wet = code.includes("sleet") ? "sleet" : code.includes("snow") ? "snow" : code.includes("rain") ? "rain" : null;
  return { sky: SKY[code] ?? null, wet, thunder: code.includes("thunder") };
}

export function summarise(steps: readonly Step[]): Summary {
  const temps: number[] = [];
  const sky = new Map<string, number>(), wet = new Map<string, number>();
  let chance: number | null = null, rain = 0, thunder = false;
  for (const step of steps) {
    const t = step.data.instant?.details?.air_temperature;
    if (typeof t === "number") temps.push(t);
    // Six-hour steps carry their own high and low, which the single reading at their start can miss.
    if (step.length > 1) for (const x of [step.data.next_6_hours?.details?.air_temperature_max, step.data.next_6_hours?.details?.air_temperature_min]) if (typeof x === "number") temps.push(x);
    const block = ahead(step);
    const p = block?.details?.probability_of_precipitation;
    if (typeof p === "number") chance = Math.max(chance ?? 0, p);
    rain += rainIn(step);
    const symbol = block?.summary?.symbol_code;
    if (typeof symbol !== "string") continue;
    const kind = kindOf(symbol);
    thunder ||= kind.thunder;
    if (kind.wet) wet.set(kind.wet, (wet.get(kind.wet) ?? 0) + step.inside);
    else if (kind.sky) sky.set(kind.sky, (sky.get(kind.sky) ?? 0) + step.inside);
  }
  const most = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  // A wet window is called by its rain or snow; a dry one by the sky it mostly has.
  const falling = rain >= 1 ? most(wet) : null;
  const base = falling ?? most(sky) ?? most(wet);
  return {
    temp_max_c: temps.length ? Math.max(...temps) : null,
    temp_min_c: temps.length ? Math.min(...temps) : null,
    precipitation_probability_pct: chance,
    precipitation_mm: round(rain),
    condition: base === null ? null : thunder ? `${base} with thunder` : base,
  };
}
