import { upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { describe, HUBS, nodeIn, pacific, pacificSaid, prices, unzip, when, type Price } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** How long to wait before asking CAISO again; tests set it to nothing. */
  RETRY_MS?: number;
}

const HOST = "oasis.caiso.com";
const HOUR = 3_600_000;
const AGENT = "osuwon-gridprice/1.0 github.com/ace-coderr/osuwon";
const MARKET = "day-ahead";
/** The figure given when no node is named: the Southern California hub. */
const STATEWIDE = "TH_SP15_GEN-APND";
const LIMITS = [
  "CAISO's day-ahead market only: no real-time or five-minute prices.",
  "CAISO's nodes and hubs only; not ERCOT, PJM, other North American operators or Europe.",
  "A day's prices appear around 1 pm Pacific the day before. CAISO keeps about three years.",
  "A time written without an offset is read as UTC, unless the question says Pacific, PT, PST or PDT.",
  "A request for a whole day gives the simple average of its hours, not a load-weighted one.",
  "CAISO has no statewide price: a question naming only CAISO or California gets the SP15 hub's, and says so.",
];
const METHOD = "Asks CAISO's OASIS for PRC_LMP, day-ahead, for the node and hour, and reads the locational marginal price and its parts from the CSV it returns. No language model.";

const seen = new Map<string, { at: number; text: string }>();

/** CAISO's CSV for the nodes over the hours, or null when it holds none. It refuses a second request within five seconds. */
async function caiso(nodes: string[], start: number, hours: number, env: Env): Promise<{ csv: string | null; url: string }> {
  const stamp = (t: number) => new Date(t).toISOString().slice(0, 16).replace(/-/g, "") + "-0000";
  const url = `https://${HOST}/oasisapi/SingleZip?queryname=PRC_LMP&market_run_id=DAM&version=12&resultformat=6&node=${encodeURIComponent(nodes.join(","))}&startdatetime=${stamp(start)}&enddatetime=${stamp(start + hours * HOUR)}`;
  const kept = env.FETCHER ? undefined : seen.get(url);
  if (kept && Date.now() - kept.at < 6 * HOUR) return { csv: kept.text, url };
  const fetcher = env.FETCHER ?? ((u: string, init?: any) => fetch(u, init));
  for (let attempt = 1; ; attempt++) {
    let status = 0;
    try {
      const response = await fetcher(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(12_000), redirect: "manual" });
      status = response.status;
      if (status === 200) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length > 400_000) throw new Error("too large");
        const file = await unzip(bytes);
        if (file.name.endsWith(".csv")) {
          if (seen.size > 200) seen.clear();
          if (!env.FETCHER) seen.set(url, { at: Date.now(), text: file.text });
          return { csv: file.text, url };
        }
        // An XML file is CAISO's error report: code 1000 is "no data for that selection".
        if (/<m:ERR_CODE>1000</.test(file.text)) return { csv: null, url };
        throw new Error("CAISO reported an error");
      }
    } catch (error) {
      if (attempt === 3) throw upstreamError(`CAISO did not answer: ${(error as Error).message.slice(0, 80)}`);
    }
    if (attempt === 3) throw upstreamError(status === 429 ? "CAISO is limiting requests just now; ask again in a few seconds" : `CAISO answered ${status || "nothing"}`);
    await new Promise((r) => setTimeout(r, env.RETRY_MS ?? 5_200));
  }
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 19) + "Z";
const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toFixed(2)}`;
const mean = (rows: Price[], key: "lmp" | "energy" | "congestion" | "loss" | "ghg") => (rows.every((r) => r[key] !== null) ? Math.round((rows.reduce((a, r) => a + r[key]!, 0) / rows.length) * 1e6) / 1e6 : null);

export const miner = createMiner<Env>({
  miner: "osuwon-gridprice",
  version: "1.0.0",
  intent: "GRID_POWER_PRICE_GENERAL",
  path: "/gridprice",
  maxBodyBytes: 2_000,
  perMinute: 30,
  deadlineMs: 25_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: [HOST] }),
  async answer(params, env) {
    const asked = requireText(params, "node_or_zone", 300);
    const time = (params.interval_start ?? "").trim().slice(0, 120);
    const inputs = { node_or_zone: asked, ...(time ? { interval_start: time } : {}) };
    const nothing = (why: string, extra: Record<string, unknown> = {}) => ({
      inputs, method: METHOD, sources: [], limits: LIMITS,
      result: { answer: `No CAISO day-ahead price is given: ${why}.`, lmp_usd_per_mwh: null, node_or_zone: null, market: MARKET, interval_start: null, currency: "USD", ...extra },
    });
    const where = nodeIn(asked);
    if ("elsewhere" in where) return nothing(`only CAISO, California's market operator, is read, not ${where.elsewhere}`);
    if ("none" in where) return nothing(`${where.none}. Hubs: NP15, SP15, ZP26; load areas: PG&E, SCE, SDG&E`);
    // A time may be written in the question itself, when interval_start is left out.
    const now = Date.now();
    const at = time ? when(time, now, asked) : (when(asked, now) ?? when("", now));
    if (!at) return nothing(`"${time}" is not a time this reads; write it like 2026-12-20T18:00:00-08:00`);
    if (at.start > Date.now() + 34 * HOUR) return nothing(`day-ahead prices for ${pacific(at.start).text.slice(0, 10)} are not published yet; CAISO publishes a day's prices around 1 pm Pacific the day before`);

    const nodes = "all" in where ? HUBS : [where.node];
    const { csv, url } = await caiso(nodes, at.start, at.hours, env);
    const source = [{ name: "CAISO OASIS, day-ahead locational marginal prices", url, date: iso(Date.now()), licence: "CAISO API terms of use; California ISO credited" }];
    const local = pacific(at.start).text;
    const utc = iso(at.start).slice(0, 16).replace("T", " ");
    // The clock the question used comes first, so the hour it asked for is the hour it reads.
    const inPacific = (pacificSaid(time) ?? pacificSaid(asked)) !== null;
    const day = inPacific ? `${local.slice(0, 10)} (Pacific day)` : `${utc.slice(0, 10)} (UTC day)`;
    const span = at.hours === 1 ? `the hour starting ${inPacific ? `${local} Pacific (${utc.slice(11)} UTC)` : `${utc} UTC (${local} Pacific)`}` : `${day}, averaged over its ${at.hours} hours`;
    const realtime = /real[- ]?time|five[- ]minute|5[- ]min|spot|\brtm\b/i.test(asked) ? " You asked about real-time or spot: this is the day-ahead price, the only one read." : "";
    const none = () => nothing(`CAISO has no day-ahead price for ${nodes.join(", ")} for ${span}. It may not be published yet, be older than CAISO keeps, or the node id may not exist`);
    if (csv === null) return none();

    const statewide = "all" in where;
    const node = statewide ? STATEWIDE : where.node;
    const rows = prices(csv, node);
    if (!rows.length) return none();
    if (rows.length !== at.hours) return nothing(`CAISO returned ${rows.length} of the ${at.hours} hours of ${day}`);
    const hubs = statewide ? HUBS.map((h) => ({ node: h, rows: prices(csv, h) })).filter((x) => x.rows.length === at.hours).map((x) => ({ node: x.node, lmp_usd_per_mwh: mean(x.rows, "lmp")! })) : null;
    const others = hubs?.filter((h) => h.node !== STATEWIDE).map((h) => `${h.node.slice(3, 7)} ${money(h.lmp_usd_per_mwh)}`).join(" and ");
    const chosen = statewide ? ` CAISO has no single statewide price, so this is the SP15 hub's${others ? `; ${others} at the same time` : ""}.` : "";
    const lmp = mean(rows, "lmp")!;
    const [energy, congestion, loss, ghg] = [mean(rows, "energy"), mean(rows, "congestion"), mean(rows, "loss"), mean(rows, "ghg")];
    const parts = [["energy", energy], ["congestion", congestion], ["losses", loss], ["greenhouse gas", ghg]].filter(([, v]) => v !== null && v !== 0).map(([n, v]) => `${n} ${money(v as number)}`);
    return {
      inputs, method: METHOD, sources: source, limits: LIMITS,
      result: {
        answer: `The CAISO day-ahead price at ${node} (${describe(node)}) for ${span} was ${money(lmp)} per MWh${parts.length ? `: ${parts.join(", ")}` : ""}.${chosen}${at.assumed ? ` Note: ${at.assumed}.` : ""}${realtime} Source: California ISO.`,
        lmp_usd_per_mwh: lmp,
        node_or_zone: node,
        area: describe(node),
        market: MARKET,
        interval_start: iso(at.start),
        interval_end: iso(at.start + at.hours * HOUR),
        local_time: `${local} America/Los_Angeles`,
        hours: at.hours,
        currency: "USD",
        energy_usd_per_mwh: energy,
        congestion_usd_per_mwh: congestion,
        loss_usd_per_mwh: loss,
        ghg_usd_per_mwh: ghg,
        ...(hubs && { hubs }),
      },
    };
  },
});

export default { fetch: miner.fetch };
