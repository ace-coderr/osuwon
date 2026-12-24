import { invalidInput } from "../../../packages/core/src/errors.ts";

export interface Place {
  name: string;
  region: string | null;
  country: string | null;
  country_code: string | null;
  latitude: number;
  longitude: number;
}

/** "51.5,-0.12" and the like. Numbers out of range are refused; anything else is a place name. */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const m = /^\s*(-?\d{1,3}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return null;
  const latitude = Number(m[1]), longitude = Number(m[2]);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw invalidInput("latitude must be -90 to 90 and longitude -180 to 180");
  return { latitude, longitude };
}

const plain = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const SETTLEMENT = new Set(["city", "town", "village", "municipality", "hamlet"]);
const SHORT: Record<string, string> = { uk: "gb", usa: "us", america: "us", "d c": "district of columbia", dc: "district of columbia" };
const US_STATES = "al:alabama,ak:alaska,az:arizona,ar:arkansas,ca:california,co:colorado,ct:connecticut,de:delaware,fl:florida,ga:georgia,hi:hawaii,id:idaho,il:illinois,in:indiana,ia:iowa,ks:kansas,ky:kentucky,la:louisiana,me:maine,md:maryland,ma:massachusetts,mi:michigan,mn:minnesota,ms:mississippi,mo:missouri,mt:montana,ne:nebraska,nv:nevada,nh:new hampshire,nj:new jersey,nm:new mexico,ny:new york,nc:north carolina,nd:north dakota,oh:ohio,ok:oklahoma,or:oregon,pa:pennsylvania,ri:rhode island,sc:south carolina,sd:south dakota,tn:tennessee,tx:texas,ut:utah,vt:vermont,va:virginia,wa:washington,wv:west virginia,wi:wisconsin,wy:wyoming";
const stateName = new Map(US_STATES.split(",").map((s) => s.split(":") as [string, string]));

/** Whether "Texas", "TX", "UK" or "France" describes where this result lies. */
function within(q: string, p: any): boolean {
  const around = [p.state, p.county, p.country, p.countrycode, p.city].map((x) => plain(String(x ?? "")));
  const state = plain(String(p.countrycode ?? "")) === "us" ? stateName.get(q) : undefined;
  // A short qualifier is a code and must match whole: "il" is not part of "Brazil".
  return around.some((a) => a && (a === q || a === SHORT[q] || (state !== undefined && a === state) || (q.length > 3 && a.includes(q))));
}

const isTown = (f: any) => ["city", "town", "municipality"].includes(f.properties.osm_value);

/**
 * A country or state of the name asked, with no town or city of that name: there is no one temperature to give.
 * Returns what it is, so that the answer can say so; hamlets that happen to share the name are not used instead.
 */
export function wholeRegion(asked: string, features: any[]): "country" | "state" | null {
  if (asked.includes(",")) return null;
  const same = features.filter((f) => plain(String(f?.properties?.name ?? "")) === plain(asked));
  const kind = same[0]?.properties.type;
  return (kind === "country" || kind === "state") && !same.some(isTown) ? kind : null;
}

/** The search's own first choice, when it is a city or town known under another name ("München" is listed as "Munich"). */
export function otherwiseNamed(asked: string, features: any[]): any | null {
  const top = features[0];
  const name = plain(asked.split(",")[0]!);
  return top && !asked.includes(",") && isTown(top) && plain(String(top.properties.name ?? "")) !== name ? top : null;
}

/**
 * The places a search found that really are called what was asked: settlements first, in the search's own order of
 * importance. "Paris, Texas" must be called Paris and lie in Texas.
 */
export function pickPlaces(asked: string, features: any[]): Place[] {
  const [first, ...rest] = asked.split(",").map(plain).filter(Boolean);
  if (!first) return [];
  const matches = features.filter((f) => {
    const p = f?.properties ?? {};
    const name = plain(String(p.name ?? ""));
    // "New York City" is asked of "New York" and the other way round; nothing looser.
    if (name !== first && `${name} city` !== first && name !== `${first} city`) return false;
    return rest.every((q) => within(q, p));
  });
  const settled = matches.filter((f) => f.properties.type === "city" || SETTLEMENT.has(f.properties.osm_value));
  const out: Place[] = [];
  for (const f of settled.length ? settled : matches.filter((m) => ["district", "locality", "state", "county"].includes(m.properties.type))) {
    const p = f.properties;
    const [longitude, latitude] = f.geometry?.coordinates ?? [];
    if (typeof latitude !== "number" || typeof longitude !== "number") continue;
    // The same town often appears twice, as a point and as a boundary.
    if (out.some((o) => Math.abs(o.latitude - latitude) < 0.2 && Math.abs(o.longitude - longitude) < 0.2)) continue;
    out.push({ name: String(p.name), region: p.state ?? p.county ?? null, country: p.country ?? null, country_code: p.countrycode ?? null, latitude: Math.round(latitude * 1e4) / 1e4, longitude: Math.round(longitude * 1e4) / 1e4 });
  }
  return out;
}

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
