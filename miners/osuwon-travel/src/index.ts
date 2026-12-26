import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { airportName, airportsIn, disruptedAt, flightIn, otherDay, parse, statusAt, type Airport } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const HOST = "nasstatus.faa.gov";
const URL_ = `https://${HOST}/api/airport-status-information`;
const COVERAGE = "airports of the United States and its territories in the FAA's National Airspace System, and any foreign airport the FAA lists in a program";
const LIMITS = [
  `Covers ${COVERAGE}. No other country.`,
  "Airport-level only: the FAA publishes no status, delay or cancellation for single flights or routes, and none is given.",
  "Current status only: no forecast and no history.",
  "No delay listed means the FAA reports no ground stop, delay program, general delay or closure: a flight can still be late for the airline's own reasons.",
  "Gate changes, security queues, rail and road are not covered.",
];
const METHOD = "Reads the FAA's airport status feed and reports the ground stops, ground delay programs, arrival and departure delays and closures it lists for the airports named. A closure to one class of aircraft only is shown as a restriction, not a disruption. No language model.";

let kept: { at: number; xml: string } | null = null;
async function feed(env: Env): Promise<string> {
  if (!env.FETCHER && kept && Date.now() - kept.at < 60_000) return kept.xml;
  let why = "";
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await safeFetch(URL_, { allow: [HOST], timeoutMs: 4_000, maxBytes: 600_000, headers: { "user-agent": "osuwon-travel/1.0 github.com/ace-coderr/osuwon", accept: "application/xml" }, cacheTtl: 60, fetcher: env.FETCHER });
      if (res.status === 200 && res.text.includes("<AIRPORT_STATUS_INFORMATION>")) {
        if (!env.FETCHER) kept = { at: Date.now(), xml: res.text };
        return res.text;
      }
      why = `it answered ${res.status}`;
    } catch (error) {
      why = (error as Error).message;
    }
    if (attempt < 3 && !env.FETCHER) await new Promise((r) => setTimeout(r, 400 * attempt));
  }
  // An answer carries the FAA's own update time, so one a few minutes old can be given and says how old it is.
  if (kept && Date.now() - kept.at < 10 * 60_000) return kept.xml;
  throw upstreamError(`the FAA's status feed did not answer: ${why.slice(0, 80)}`);
}

const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);

/** One airport's state as a sentence. */
function told(code: string, a: Airport | undefined): string {
  const who = `${airportName(code)} (${code})`;
  const parts: string[] = [];
  if (a?.closure) parts.push(`closed${a.closure.reopens ? `, reopening ${a.closure.reopens.replace(/\.$/, "")}` : ""}`);
  if (a?.ground_stop) parts.push(`a ground stop${a.ground_stop.until ? ` until ${a.ground_stop.until}` : ""} (${a.ground_stop.reason})`);
  if (a?.ground_delay) parts.push(`a ground delay program${a.ground_delay.average_minutes !== null ? ` averaging ${span(a.ground_delay.average_minutes)}` : ""}${a.ground_delay.max_minutes !== null ? `, at most ${span(a.ground_delay.max_minutes)}` : ""} (${a.ground_delay.reason})`);
  for (const [way, d] of [["departure", a?.departure_delay], ["arrival", a?.arrival_delay]] as const) {
    if (d) parts.push(`${way} delays of ${d.min ?? "?"} to ${d.max ?? "?"} minutes${d.trend ? `, ${d.trend}` : ""} (${d.reason})`);
  }
  const limited = a?.restriction ? " A notice closes it to some private or special aircraft, which does not stop airline flights." : "";
  return parts.length ? `${who}: ${parts.join("; ")}.${limited}` : `${who}: no ground stop, delay or closure reported.${limited}`;
}

export const miner = createMiner<Env>({
  miner: "osuwon-travel",
  version: "1.0.0",
  intent: "TRAVEL_DISRUPTION_GENERAL",
  path: "/travel",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 15_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: [HOST] }),
  async answer(params, env) {
    const asked = requireText(params, "route_or_flight", 300);
    const inputs = { route_or_flight: asked };
    const flight = flightIn(asked);
    const nothing = (why: string, status: string) => ({
      inputs, method: METHOD, sources: [], limits: LIMITS,
      result: { answer: why, route_or_flight: asked, disrupted: null, status, delay_minutes: null, reason: null, airports: [], checked_at: null, covers: COVERAGE },
    });
    if (otherDay(asked)) return nothing("No status is given: the FAA's feed says how airports stand now, not on another day.", "not known for that day");
    // Codes of airports the feed itself lists count as known, so a foreign one in a program is read.
    const named = airportsIn(asked);
    if (!named.length && !/\b[A-Z]{3}\b/.test(asked)) {
      if (flight) return nothing(`The status of flight ${flight} is not known: the FAA publishes nothing about single flights. Ask the airline, or name the airport.`, "flight status not published by the FAA");
      return nothing(`No US airport is named in "${asked.slice(0, 100)}". This reads the FAA, which covers ${COVERAGE}. Give an airport code such as ATL, or a US city.`, "not covered");
    }
    const xml = await feed(env);
    const read = parse(xml)!;
    const codes = airportsIn(asked, new Set(read.airports.keys()));
    if (!codes.length) {
      if (flight) return nothing(`The status of flight ${flight} is not known: the FAA publishes nothing about single flights. Ask the airline, or name the airport.`, "flight status not published by the FAA");
      return nothing(`No airport the FAA covers is named in "${asked.slice(0, 100)}". It covers ${COVERAGE}.`, "not covered");
    }

    const rows = codes.map((code) => {
      const a = read.airports.get(code);
      return { code, name: airportName(code), disrupted: disruptedAt(a), status: statusAt(a), ...a };
    });
    const any = rows.some((r) => r.disrupted);
    // A disrupted airport is worth reporting for a flight; a clear one says nothing about that flight.
    const disrupted = flight ? (any ? true : null) : any;
    const delays = rows.flatMap((r) => [r.ground_delay?.average_minutes, r.departure_delay?.min, r.arrival_delay?.min]).filter((n): n is number => typeof n === "number");
    const reasons = rows.flatMap((r) => [r.ground_stop?.reason, r.ground_delay?.reason, r.departure_delay?.reason, r.arrival_delay?.reason, r.closure ? "airport closed by notice" : undefined].filter(Boolean).map((why) => `${r.code}: ${why}`));
    const worst = ["closed", "ground stop", "ground delay program", "delays"].find((s) => rows.some((r) => r.status === s)) ?? "no FAA delay reported";
    const when = read.updated ? ` FAA status as of ${read.updated.slice(11, 16)} UTC on ${read.updated.slice(0, 10)}.` : "";
    const lead = flight
      ? `The FAA publishes nothing about single flights, so whether ${flight} itself is delayed is not known: ask the airline. At the airport${rows.length > 1 ? "s" : ""} you named: `
      : any ? "Yes, disrupted. " : "No disruption reported. ";
    const caveat = flight || any ? "" : " This is airport-level: it does not say that every flight is on time.";
    const gates = /\bgate/i.test(asked) ? " Gate changes are not in the FAA's feed." : "";
    return {
      inputs, method: METHOD, limits: LIMITS,
      sources: [{ name: "FAA National Airspace System status", url: URL_, date: read.updated || new Date().toISOString().slice(0, 19) + "Z", licence: "a work of the United States government" }],
      result: {
        answer: `${lead}${rows.map((r) => told(r.code, read.airports.get(r.code))).join(" ")}${caveat}${gates}${when}`,
        route_or_flight: asked,
        disrupted,
        status: flight && !any ? "flight status not published by the FAA" : worst,
        delay_minutes: delays.length ? Math.max(...delays) : null,
        reason: reasons.length ? reasons.join("; ") : null,
        flight,
        airports: rows,
        checked_at: read.updated || null,
        covers: COVERAGE,
      },
    };
  },
});

export default { fetch: miner.fetch };
