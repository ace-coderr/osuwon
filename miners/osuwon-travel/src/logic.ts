// What a request names, and what the FAA's airport status feed says of it.
import { AIRPORTS } from "./airports.ts";

const NAMES = new Map(AIRPORTS.split("\n").map((l) => l.split("|") as [string, string]));
export const airportName = (code: string) => NAMES.get(code) ?? code;

/** Names and cities people use. A city with several airports means all of them. */
const ALIASES: Record<string, string> = {
  "new york": "JFK LGA EWR", "nyc": "JFK LGA EWR", kennedy: "JFK", jfk: "JFK", laguardia: "LGA", "la guardia": "LGA", newark: "EWR",
  atlanta: "ATL", hartsfield: "ATL", "chicago o'hare": "ORD", "o'hare": "ORD", ohare: "ORD", midway: "MDW", chicago: "ORD MDW",
  "los angeles": "LAX", "san francisco": "SFO", "san diego": "SAN", "san jose": "SJC", oakland: "OAK", sacramento: "SMF",
  "washington dulles": "IAD", dulles: "IAD", "reagan national": "DCA", "washington national": "DCA", "washington d.c.": "DCA IAD BWI", "washington dc": "DCA IAD BWI", baltimore: "BWI",
  "dallas love": "DAL", "love field": "DAL", "dallas fort worth": "DFW", "dallas-fort worth": "DFW", "fort worth": "DFW", dallas: "DFW DAL", "houston hobby": "HOU", hobby: "HOU", houston: "IAH HOU",
  miami: "MIA", "fort lauderdale": "FLL", orlando: "MCO", tampa: "TPA", "fort myers": "RSW", "palm beach": "PBI", jacksonville: "JAX",
  boston: "BOS", logan: "BOS", philadelphia: "PHL", pittsburgh: "PIT", "white plains": "HPN", buffalo: "BUF",
  seattle: "SEA", "sea-tac": "SEA", seatac: "SEA", portland: "PDX", denver: "DEN", aspen: "ASE", "salt lake city": "SLC", phoenix: "PHX", "las vegas": "LAS",
  charlotte: "CLT", raleigh: "RDU", nashville: "BNA", memphis: "MEM", detroit: "DTW", cleveland: "CLE", columbus: "CMH", cincinnati: "CVG", indianapolis: "IND",
  minneapolis: "MSP", milwaukee: "MKE", "st. louis": "STL", "st louis": "STL", "saint louis": "STL", "kansas city": "MCI", omaha: "OMA",
  "new orleans": "MSY", austin: "AUS", "san antonio": "SAT", albuquerque: "ABQ",
  honolulu: "HNL", maui: "OGG", anchorage: "ANC", "san juan": "SJU", guam: "GUM",
  "denver international": "DEN", "(dia)": "DEN", "sky harbor": "PHX", burbank: "BUR", "long beach": "LGB", "orange county": "SNA", "santa ana": "SNA", "palm springs": "PSP", tucson: "TUS", "el paso": "ELP",
  fresno: "FAT", reno: "RNO", boise: "BOI", spokane: "GEG", "oklahoma city": "OKC", tulsa: "TUL", "little rock": "LIT", wichita: "ICT", "des moines": "DSM", madison: "MSN", "grand rapids": "GRR",
  louisville: "SDF", dayton: "DAY", knoxville: "TYS", savannah: "SAV", "charleston": "CHS", "myrtle beach": "MYR", sarasota: "SRQ", "key west": "EYW", greensboro: "GSO", richmond: "RIC", norfolk: "ORF",
  hartford: "BDL", providence: "PVD", albany: "ALB", syracuse: "SYR", rochester: "ROC", teterboro: "TEB", westchester: "HPN",
};
/** Big airports' codes, read in small letters too; codes that are also words are left out. */
const SMALL = /\b(atl|jfk|lga|ewr|ord|mdw|lax|sfo|iad|dca|bwi|dfw|iah|mco|mia|fll|bos|phl|pdx|slc|phx|clt|dtw|msp|bna|stl|mci|msy|aus|sjc|oak|smf|hnl|rdu|tpa)\b/g;
const BY_LENGTH = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
/** Capitals in a sentence that are not meant as airport codes, though some are codes too. */
const NOT_CODES = new Set("FAA USA THE AND FOR ARE ANY GDP ATC ETA ETD UTC GMT EST EDT CST CDT MST MDT PST PDT NOW FLY AIR NOT ALL CAN NEW".split(" "));

export function airportsIn(asked: string, listed: ReadonlySet<string> = new Set()): string[] {
  const known = (code: string) => NAMES.has(code) || listed.has(code);
  const found: { at: number; code: string }[] = [];
  const add = (at: number, code: string) => { if (!found.some((f) => f.code === code)) found.push({ at, code }); };
  // A bare code or pair of codes may be written in small letters.
  const bare = /^\s*k?([a-z]{3})(?:\s*(?:-|–|→|\/|to)\s*k?([a-z]{3}))?\s*$/i.exec(asked);
  if (bare && [bare[1], bare[2]].filter(Boolean).every((c) => known(c!.toUpperCase()))) return [bare[1], bare[2]].filter(Boolean).map((c) => c!.toUpperCase());
  let text = asked.toLowerCase().replace(/’/g, "'");
  for (const name of BY_LENGTH) {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + name.length)) {
      if (/[a-z]/.test(text[at - 1] ?? "") || /[a-z]/.test(text[at + name.length] ?? "")) continue;
      ALIASES[name]!.split(" ").forEach((code, i) => add(at + i / 10, code));
      text = text.slice(0, at) + " ".repeat(name.length) + text.slice(at + name.length);
    }
  }
  for (const m of text.matchAll(SMALL)) add(m.index!, m[1]!.toUpperCase());
  for (const m of asked.matchAll(/\b(K?)([A-Z]{3})\b/g)) if (known(m[2]!) && !NOT_CODES.has(m[2]!)) add(m.index!, m[2]!);
  return found.sort((a, b) => a.at - b.at).map((f) => f.code).slice(0, 6);
}

/** A flight number, such as DL404 or "Delta flight 404", or null. */
export function flightIn(asked: string): string | null {
  const code = /\b(?!K[A-Z]{3}\b)([A-Z]{2}|[A-Z]\d|\d[A-Z])[ -]?(\d{1,4})\b/.exec(asked);
  if (code && !/^(?:I|US|SR)$/.test(code[1]!)) return `${code[1]}${code[2]}`;
  const named = /\b(delta|united|american|southwest|jetblue|alaska|spirit|frontier|hawaiian|allegiant|sun country|british airways|lufthansa|air france|emirates)(?: air ?lines?)?(?: flight)? (\d{1,4})\b/i.exec(asked) ?? /\bflight (?:number )?([a-z]{0,3} ?\d{1,4})\b/i.exec(asked);
  return named ? named.slice(1).join(" ") : null;
}

/** True when the question is about another day: the feed only says how things stand now. */
export const otherDay = (asked: string) => /\b(tomorrow|yesterday|next (week|month|mon|tues|wednes|thurs|fri|satur|sun)|last (week|month|night)|\d{4}-\d{2}-\d{2}|(on )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i.test(asked);

export interface Range { reason: string; min: number | null; max: number | null; trend: string }
export interface Airport {
  ground_stop?: { reason: string; until: string };
  ground_delay?: { reason: string; average_minutes: number | null; max_minutes: number | null };
  departure_delay?: Range;
  arrival_delay?: Range;
  closure?: { notice: string; since: string; reopens: string };
  /** A closure to one kind of traffic only, which airline passengers are not held up by. */
  restriction?: string;
}

export function minutes(text: string): number | null {
  const h = /(\d+) hours?/.exec(text), m = /(\d+) minutes?/.exec(text);
  return h || m ? Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0) : null;
}

const field = (part: string, name: string) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(part)?.[1]?.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&apos;/g, "'").replace(/&quot;/g, '"').trim() ?? "";
const blocks = (xml: string, list: string, item: string) => xml.split(`<${list}>`).slice(1).flatMap((part) => part.split(`</${list}>`)[0]!.split(`</${item}>`).filter((b) => b.includes("<ARPT>")));
const reason = (part: string) => field(part, "Reason").replace(/^[A-Z]+:/, "");

/** The feed as one entry an airport, and when the FAA last updated it. Null when it is not the feed. */
export function parse(xml: string): { updated: string; airports: Map<string, Airport> } | null {
  if (!xml.includes("<AIRPORT_STATUS_INFORMATION>")) return null;
  const airports = new Map<string, Airport>();
  const at = (code: string) => airports.get(code) ?? airports.set(code, {}).get(code)!;
  for (const b of blocks(xml, "Ground_Stop_List", "Program")) at(field(b, "ARPT")).ground_stop = { reason: reason(b), until: field(b, "End_Time") };
  for (const b of blocks(xml, "Ground_Delay_List", "Ground_Delay")) at(field(b, "ARPT")).ground_delay = { reason: reason(b), average_minutes: minutes(field(b, "Avg")), max_minutes: minutes(field(b, "Max")) };
  for (const b of blocks(xml, "Arrival_Departure_Delay_List", "Delay")) {
    for (const m of b.matchAll(/<Arrival_Departure Type="(\w+)">([\s\S]*?)<\/Arrival_Departure>/g)) {
      const range = { reason: reason(b), min: minutes(field(m[2]!, "Min")), max: minutes(field(m[2]!, "Max")), trend: field(m[2]!, "Trend").toLowerCase() };
      at(field(b, "ARPT"))[m[1] === "Arrival" ? "arrival_delay" : "departure_delay"] = range;
    }
  }
  for (const b of blocks(xml, "Airport_Closure_List", "Airport")) {
    const notice = field(b, "Reason");
    // "AD AP CLSD TO NON SKED TRANSIENT GA ACFT" closes an airport to private visitors, not to airlines.
    if (/CLSD\s+TO\b/.test(notice)) at(field(b, "ARPT")).restriction = notice.slice(0, 200);
    else at(field(b, "ARPT")).closure = { notice: notice.slice(0, 200), since: field(b, "Start"), reopens: field(b, "Reopen") };
  }
  const updated = Date.parse(field(xml, "Update_Time"));
  return { updated: Number.isNaN(updated) ? "" : new Date(updated).toISOString().slice(0, 19) + "Z", airports };
}

export const disruptedAt = (a: Airport | undefined) => Boolean(a && (a.ground_stop || a.ground_delay || a.departure_delay || a.arrival_delay || a.closure));
export const statusAt = (a: Airport | undefined) => (a?.closure ? "closed" : a?.ground_stop ? "ground stop" : a?.ground_delay ? "ground delay program" : a?.departure_delay || a?.arrival_delay ? "delays" : "no FAA delay reported");
