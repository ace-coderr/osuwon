// Which CAISO node and which hour a request means, and the price rows out of CAISO's zipped CSV.

export const HUBS = ["TH_NP15_GEN-APND", "TH_SP15_GEN-APND", "TH_ZP26_GEN-APND"];
const NAMED: Record<string, string> = {
  "TH_NP15_GEN-APND": "NP15 trading hub, Northern California", "TH_SP15_GEN-APND": "SP15 trading hub, Southern California", "TH_ZP26_GEN-APND": "ZP26 trading hub, central California",
  "DLAP_PGAE-APND": "PG&E load area", "DLAP_SCE-APND": "Southern California Edison load area", "DLAP_SDGE-APND": "San Diego Gas & Electric load area",
};
export const describe = (node: string) => NAMED[node] ?? "pricing node";

const ALIASES: [RegExp, string][] = [
  [/\bsdg ?& ?e\b|\bsdge\b|san diego/, "DLAP_SDGE-APND"],
  [/southern california edison|\bsce\b/, "DLAP_SCE-APND"],
  [/pg ?& ?e\b|\bpge\b|\bpgae\b|pacific gas|san francisco|bay area|oakland|san jose/, "DLAP_PGAE-APND"],
  [/\bnp[- ]?15\b|north(ern)? (california|ca\b)|\bnorcal\b|north of path 15/, "TH_NP15_GEN-APND"],
  [/\bsp[- ]?15\b|south(ern)? (california|ca\b)|\bsocal\b|south of path 15/, "TH_SP15_GEN-APND"],
  [/\bzp[- ]?26\b|central california/, "TH_ZP26_GEN-APND"],
];
/** Operators and regions this does not read. */
const ELSEWHERE = /\b(ercot|pjm|miso|nyiso|iso[- ]?ne|isone|spp|ieso|aeso|nord ?pool|epex|entso-?e|aemo|houston|texas|new york|new england|ontario|alberta|germany|france|spain|italy|poland|netherlands|united kingdom|britain|england|wales|india|japan|australia|nigeria|brazil|europe(an)?)\b/i;

export type Node = { node: string } | { elsewhere: string } | { all: true } | { none: string };

export function nodeIn(text: string): Node {
  const t = text.toLowerCase();
  const id = /\b(?:th|dlap)_[a-z0-9_]+-apnd\b/i.exec(text)?.[0];
  if (id) return { node: id.toUpperCase() };
  // A hub or load area written as an id without its ending.
  const short = /\b(?:th_(np15|sp15|zp26)(?:_gen)?|dlap_(pgae|sce|sdge))\b/i.exec(text);
  if (short) return { node: short[1] ? `TH_${short[1].toUpperCase()}_GEN-APND` : `DLAP_${short[2]!.toUpperCase()}-APND` };
  const away = ELSEWHERE.exec(text)?.[0];
  if (away) return { elsewhere: away };
  for (const [words, node] of ALIASES) if (words.test(t)) return { node };
  if (/\bus-ca\b/.test(t)) return { all: true };
  if (/\blos angeles\b|\bladwp\b/.test(t)) return { none: "Los Angeles itself is served by LADWP, which balances its own area; ask for SCE or SP15" };
  // Any other CAISO node id, as CAISO writes them: capitals, digits and underscores.
  const other = /\b[A-Z0-9]{2,}(?:_[A-Z0-9]+)+(?:-APND)?\b/.exec(text)?.[0];
  if (other && other.length <= 40) return { node: other };
  if (/\bcaiso\b|\bcalifornia\b|\bcal ?iso\b/.test(t)) return { all: true };
  return { none: `no CAISO node is named in "${text.slice(0, 120)}"` };
}

const ZONE = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Pacific wall-clock parts of an instant. */
export function pacific(at: number): { y: number; m: number; d: number; h: number; min: number; text: string } {
  const p = Object.fromEntries(ZONE.formatToParts(at).map((x) => [x.type, x.value]));
  return { y: +p.year!, m: +p.month!, d: +p.day!, h: +p.hour!, min: +p.minute!, text: `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` };
}

/** The instant at which Pacific clocks read this. */
export function fromPacific(y: number, m: number, d: number, h = 0, min = 0): number {
  const wanted = Date.UTC(y, m - 1, d, h, min);
  let at = wanted + 8 * 3_600_000;
  for (let i = 0; i < 2; i++) {
    const p = pacific(at);
    at += wanted - Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
  }
  return at;
}

const HOUR = 3_600_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const real = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d && y >= 2000 && y <= 2100;

export interface When {
  start: number;
  hours: number;
  /** What had to be assumed, for the answer to say. */
  assumed: string;
}

/** How a question asks for Pacific time: by name, or by one of its two offsets. Null when it does not. */
export function pacificSaid(text: string): "local" | "pst" | "pdt" | null {
  // PG&E's full name is no time zone.
  const t = text.toLowerCase().replace(/pacific (gas|dc)/g, "");
  if (/\bpst\b/.test(t)) return "pst";
  if (/\bpdt\b/.test(t)) return "pdt";
  return /\bpacific\b|\bpt\b|america\/los_angeles/.test(t) ? "local" : null;
}

/**
 * The hour, or the whole day, a text means. A time with no offset is UTC, as a datetime is read, unless the text or the
 * rest of the question says Pacific, PT, PST or PDT. Null when it is not a time.
 */
export function when(text: string, now = Date.now(), question = ""): When | null {
  const t = text.trim().toLowerCase();
  const hourOf = (at: number, assumed = ""): When => ({ start: Math.floor(at / HOUR) * HOUR, hours: 1, assumed });
  const said = pacificSaid(t) ?? pacificSaid(question);
  /** The instant at which the clocks meant read this. */
  const at = (y: number, m: number, d: number, h: number) => (said === "local" ? fromPacific(y, m, d, h) : Date.UTC(y, m - 1, d, h + (said === "pst" ? 8 : said === "pdt" ? 7 : 0)));
  const dayOf = (y: number, m: number, d: number, assumed = ""): When => {
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    const start = at(y, m, d, 0);
    return { start, hours: Math.round((at(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), 0) - start) / HOUR), assumed };
  };
  const today = () => (said ? pacific(now) : { y: new Date(now).getUTCFullYear(), m: new Date(now).getUTCMonth() + 1, d: new Date(now).getUTCDate() });
  if (!t || t === "now" || t === "current") return hourOf(now, "no time was given, so this is the current hour");
  if (/^1\d{9}$/.test(t)) return hourOf(Number(t) * 1000);
  // The compact form CAISO itself writes: 20261225T1800Z, 20261225T18:00-0000.
  const compact = /^(\d{4})(\d{2})(\d{2})t(\d{2}):?(\d{2})(?::?\d{2})? ?(z|[+-]\d{2}:?\d{2})?$/.exec(t);
  if (compact) return when(`${compact[1]}-${compact[2]}-${compact[3]}T${compact[4]}:${compact[5]}${compact[6] ?? ""}`, now, question);

  const zoned = /(\d{4}-\d{2}-\d{2})[t ](\d{2}(?::\d{2}(?::\d{2}(?:\.\d+)?)?)?) ?(z|utc|gmt|[+-]\d{2}:?\d{2})/.exec(t);
  if (zoned) {
    const [, date, time, zone] = zoned;
    const full = time!.length === 2 ? `${time}:00` : time!;
    const instant = Date.parse(`${date}T${full}${/^[+-]/.test(zone!) ? zone!.replace(/^([+-]\d{2})(\d{2})$/, "$1:$2") : "Z"}`);
    return Number.isNaN(instant) ? null : hourOf(instant);
  }

  // The hour, if one is written: "17:00", "6pm", "hour ending 18".
  // CAISO numbers hours by their end: hour 18 is 17:00 to 18:00.
  const ending = /\b(?:he|hour(?: ending)?) ?(\d{1,2})\b/.exec(t);
  const clock = /(?<![\d-])(\d{1,2})(?::(\d{2}))? ?(a\.?m\.?|p\.?m\.?)(?![a-z])/.exec(t) ?? /(?:^|[t ,]|at )(\d{1,2}):(\d{2})(?!\d)/.exec(t);
  let hour: number | null = null;
  if (ending) hour = Number(ending[1]) - 1;
  else if (clock) {
    hour = Number(clock[1]);
    if (clock[3]) hour = hour < 1 || hour > 12 ? -1 : (hour % 12) + (clock[3].startsWith("p") ? 12 : 0);
  } else if (/\bnoon\b/.test(t)) hour = 12;
  else if (/\bmidnight\b/.test(t)) hour = 0;
  if (hour !== null && (hour < 0 || hour > 23)) return null;
  const utcSaid = /\b(utc|gmt)\b/.test(t);

  let date: [number, number, number] | null = null;
  let noted = "";
  const iso = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/.exec(t);
  const slashed = /(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4})(?!\d)/.exec(t);
  const yearless = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?(?![\d:]| ?[ap]\.?m)/.exec(t);
  const named = /\b(\d{1,2})(?:st|nd|rd|th)? (?:of )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,? (\d{4})\b/.exec(t);
  const american = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})\b/.exec(t);
  if (iso) date = [+iso[1]!, +iso[2]!, +iso[3]!];
  else if (named) date = [+named[3]!, MONTHS.indexOf(named[2]!) + 1, +named[1]!];
  else if (american) date = [+american[3]!, MONTHS.indexOf(american[1]!) + 1, +american[2]!];
  else if (slashed) date = [+slashed[3]!, +slashed[1]!, +slashed[2]!];
  else if (yearless) {
    // The latest such day that can have a price.
    const year = today().y, month = MONTHS.indexOf(yearless[1]!) + 1, day = +yearless[2]!;
    date = [Date.UTC(year, month - 1, day) > now + 2 * 86_400_000 ? year - 1 : year, month, day];
    noted = `no year was written, so this is ${date[0]}`;
  } else {
    const shift = /\byesterday\b/.test(t) ? -1 : /\btomorrow\b/.test(t) ? 1 : /\btoday\b|\btonight\b/.test(t) ? 0 : null;
    if (shift !== null) {
      const p = today(), day = new Date(Date.UTC(p.y, p.m - 1, p.d + shift));
      date = [day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate()];
    } else if (/\b(right now|now|current(ly)?|latest)\b/.test(t)) return hourOf(now, "this is the current hour");
  }
  if (!date || !real(...date)) return null;
  if (slashed && !iso) noted = "the date was read month first";
  const told = (...more: string[]) => [noted, ...more].filter(Boolean).join("; ");
  if (hour === null) return dayOf(...date, told(`no hour was given, so this is the average over that ${said ? "Pacific" : "UTC"} day`));
  const hourEnding = ending ? "the hour was read as hour ending" : "";
  if (utcSaid) return hourOf(Date.UTC(date[0], date[1] - 1, date[2], hour), told(hourEnding));
  return hourOf(at(...date, hour), told(said ? "" : "no time zone was written, so the time was read as UTC", hourEnding));
}

export interface Price {
  start: number;
  lmp: number;
  energy: number | null;
  congestion: number | null;
  loss: number | null;
  ghg: number | null;
}

/** One row an hour from CAISO's CSV, for the node asked. */
export function prices(csv: string, node: string): Price[] {
  const [head, ...rows] = csv.trim().split(/\r?\n/).map((l) => l.split(","));
  const at = (name: string) => head!.indexOf(name);
  const [time, id, type, value] = [at("INTERVALSTARTTIME_GMT"), at("NODE"), at("LMP_TYPE"), at("MW")];
  if (time < 0 || id < 0 || type < 0 || value < 0) return [];
  const byHour = new Map<number, Partial<Record<string, number>>>();
  for (const row of rows) {
    if (row[id] !== node) continue;
    const start = Date.parse(row[time]!), n = Number(row[value]);
    if (Number.isNaN(start) || !Number.isFinite(n)) continue;
    (byHour.get(start) ?? byHour.set(start, {}).get(start)!)[row[type]!] = n;
  }
  return [...byHour].sort((a, b) => a[0] - b[0]).flatMap(([start, p]) => (p.LMP === undefined ? [] : [{ start, lmp: p.LMP, energy: p.MCE ?? null, congestion: p.MCC ?? null, loss: p.MCL ?? null, ghg: p.MGHG ?? null }]));
}

/** The one file in CAISO's zip. Its sizes are only in the directory at the end. */
export async function unzip(bytes: Uint8Array): Promise<{ name: string; text: string }> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip");
  const dir = v.getUint32(end + 16, true);
  const method = v.getUint16(dir + 10, true), size = v.getUint32(dir + 20, true), local = v.getUint32(dir + 42, true);
  const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
  const name = new TextDecoder().decode(bytes.subarray(dir + 46, dir + 46 + v.getUint16(dir + 28, true)));
  const data = bytes.slice(from, from + size);
  if (method !== 8) return { name, text: new TextDecoder().decode(data) };
  const plain = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return { name, text: await new Response(plain).text() };
}
