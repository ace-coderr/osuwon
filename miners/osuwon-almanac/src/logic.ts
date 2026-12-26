export { otherwiseNamed, parseCoordinates, pickPlaces, wholeRegion, type Place } from "../../../packages/geo/src/place.ts";

/** The step of a MET Norway series closest to now that has a temperature. */
export function nearest(series: any[], now: number): { time: string; temperature: number } | null {
  let best: { time: string; temperature: number } | null = null;
  for (const s of series.slice(0, 12)) {
    const temperature = s?.data?.instant?.details?.air_temperature;
    if (typeof temperature !== "number" || typeof s.time !== "string") continue;
    if (!best || Math.abs(Date.parse(s.time) - now) < Math.abs(Date.parse(best.time) - now)) best = { time: s.time, temperature };
  }
  return best;
}

export const fahrenheit = (c: number) => Math.round((c * 9 / 5 + 32) * 10) / 10;
