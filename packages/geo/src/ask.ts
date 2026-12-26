// Reading what a caller typed: the place inside a whole question, everyday names for cities, and how far ahead is meant.
import { invalidInput } from "../../core/src/errors.ts";

const EVERYDAY: Record<string, string> = {
  nyc: "New York", "new york city": "New York", "the big apple": "New York", sf: "San Francisco", "san fran": "San Francisco", la: "Los Angeles",
  dc: "Washington, District of Columbia", "washington dc": "Washington, District of Columbia", vegas: "Las Vegas", philly: "Philadelphia", nola: "New Orleans",
  joburg: "Johannesburg", jozi: "Johannesburg", bombay: "Mumbai", calcutta: "Kolkata", madras: "Chennai", peking: "Beijing", saigon: "Ho Chi Minh City",
};
/** "nyc" is New York and "joburg" Johannesburg; any other name is left as it is. */
export const everydayName = (name: string): string => EVERYDAY[name.toLowerCase().replace(/\./g, "")] ?? name;
const WHEN = /\b(?:(?:over|in|for|during|within) )?(?:the )?(?:next|coming) (?:\d+ |few )?(?:hours?|days?|weeks?)\b|\b(?:this|next) (?:week(?:end)?|evening|morning|afternoon)\b|\b(?:right now|today|tonight|tomorrow(?: (?:morning|afternoon|evening|night))?|later|now|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b|\b\d+[- ](?:hour|day)s?\b/gi;
const ASKING = /\?|^(?:what|how|will|is|are|do|does|can|should|any|tell|give|show|storm|weather|forecast|hurricane|high|low|temperature|rain)\b/i;
const FILLER = /\b(?:what|whats|what's|how|is|are|will|there|be|a|an|the|any|of|and|to|it|do|i|need|storm|storms|weather|forecast|risk|alerts?|hurricane|warning|high|low|highs|lows|temperature|rain|chance|expected|umbrella|please|tell|me|give|show|snow)\b/gi;

/** The place a question names: what follows its last "in", "at", "near", "for" or "around", without the time words. */
export function placeFromText(text: string): string {
  let t = text.replace(/\s+/g, " ").trim();
  const asking = ASKING.test(t);
  t = t.replace(WHEN, " ").replace(/[?!.]+\s*$/g, "").replace(/\s+/g, " ").replace(/[ ,]+$/g, "").trim();
  if (asking) {
    const after = /^.*\b(?:in|at|near|for|around)\s+(.+)$/i.exec(t);
    t = after ? after[1]! : t.replace(FILLER, " ").replace(/\s+/g, " ").trim();
  }
  t = t.replace(/^(?:the )?(?:city|town) of /i, "").replace(/^the /i, "").replace(/^[,\s]+|[,\s]+$/g, "");
  return everydayName(t);
}

export const MAX_HOURS = 240;

/** The `window_hours` given, or what the question's own words say, or 24. Counted from the current hour. */
export function windowHours(given: string | undefined, text: string, now = new Date()): number {
  if (given !== undefined && given.trim() !== "") {
    const n = Number(given);
    if (!Number.isInteger(n) || n < 1 || n > MAX_HOURS) throw invalidInput(`window_hours must be a whole number from 1 to ${MAX_HOURS}`);
    return n;
  }
  const count = /\b(?:next|coming) (\d+) (hour|day)/i.exec(text) ?? /\b(\d+)[- ](hour|day)/i.exec(text);
  if (count) return Math.min(MAX_HOURS, Math.max(1, Number(count[1]) * (count[2]!.toLowerCase() === "day" ? 24 : 1)));
  if (/\b(?:this|next|coming) week\b/i.test(text)) return 168;
  if (/\bweekend\b/i.test(text)) {
    const toMonday = ((8 - now.getUTCDay()) % 7 || 7) * 24 - now.getUTCHours();
    return Math.min(MAX_HOURS, Math.max(24, toMonday));
  }
  return /\btomorrow\b/i.test(text) ? 48 : 24;
}
