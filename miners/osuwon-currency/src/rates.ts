// The two central banks' rates: the ECB's euro reference rates, and the Polish central bank's mid rates against the złoty.
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";

const AGENT = "osuwon-currency/1.0 github.com/ace-coderr/osuwon";
const DAY = 86_400_000;
export const shift = (day: string, days: number) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

const kept = new Map<string, { at: number; text: string; status: number }>();
async function get(url: string, fetcher?: Fetcher): Promise<{ status: number; text: string }> {
  const hit = fetcher ? undefined : kept.get(url);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit;
  const host = new URL(url).hostname;
  let last: Error | null = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await safeFetch(url, { allow: [host], timeoutMs: 6_000, maxBytes: 150_000, headers: { "user-agent": AGENT }, cacheTtl: 1800, fetcher });
      if (res.status === 200 || res.status === 404) {
        if (kept.size > 200) kept.clear();
        if (!fetcher) kept.set(url, { at: Date.now(), text: res.text, status: res.status });
        return res;
      }
      last = new Error(`${host} answered ${res.status}`);
    } catch (error) {
      last = error as Error;
    }
  }
  throw last!;
}

export interface Rate {
  /** Units of `to` for one of `from`. */
  rate: number;
  date: string;
  /** For a figure from the Polish central bank: which of its tables dated it. */
  table?: "A" | "B";
}

/** The ECB's cross rate on its last publishing day up to `date`. Null when it does not quote both then. */
export async function ecbCross(from: string, to: string, date: string, fetcher?: Fetcher): Promise<Rate | null> {
  const series = [...new Set([from, to].filter((c) => c !== "EUR"))];
  if (!series.length) return { rate: 1, date };
  const url = `https://data-api.ecb.europa.eu/service/data/EXR/D.${series.join("+")}.EUR.SP00.A?startPeriod=${shift(date, -12)}&endPeriod=${date}&format=csvdata`;
  const { status, text } = await get(url, fetcher);
  if (status !== 200) return null;
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(",", 12));
  const [cur, day, value] = ["CURRENCY", "TIME_PERIOD", "OBS_VALUE"].map((h) => head!.indexOf(h)) as [number, number, number];
  if (cur < 0 || day < 0 || value < 0) return null;
  const days: Record<string, Record<string, number>> = {};
  for (const r of rows) if (Number(r[value]) > 0) (days[r[day]!] ??= {})[r[cur]!] = Number(r[value]);
  const last = Object.keys(days).sort().reverse().find((d) => series.every((s) => days[d]![s]));
  if (!last) return null;
  const per = (c: string) => (c === "EUR" ? 1 : days[last]![c]!);
  return { rate: per(to) / per(from), date: last };
}

interface Table { effectiveDate: string; rates: { code: string; mid: number }[] }

/** The last table of the Polish central bank's A or B up to `date`. */
export async function nbpTable(table: "A" | "B", date: string, fetcher?: Fetcher): Promise<Table | null> {
  const url = `https://api.nbp.pl/api/exchangerates/tables/${table}/${shift(date, -20)}/${date}/?format=json`;
  const { status, text } = await get(url, fetcher);
  if (status !== 200) return null;
  return (JSON.parse(text) as Table[]).at(-1) ?? null;
}

const mid = (code: string, ...tables: (Table | null)[]) => (code === "PLN" ? 1 : tables.flatMap((t) => t?.rates ?? []).find((r) => r.code === code)?.mid);

/** The Polish central bank's cross rate. A currency only in its weekly table B dates both sides to that table's day. */
export async function nbpCross(from: string, to: string, date: string, fetcher?: Fetcher): Promise<Rate | null> {
  let a = await nbpTable("A", date, fetcher);
  let b: Table | null = null;
  if (!mid(from, a) || !mid(to, a)) {
    b = await nbpTable("B", date, fetcher);
    if (!b) return null;
    if (mid(from, b) || mid(to, b)) a = await nbpTable("A", b.effectiveDate, fetcher);
  }
  const [x, y] = [mid(from, a, b), mid(to, a, b)];
  if (!x || !y) return null;
  return { rate: x / y, date: (b ?? a)!.effectiveDate, table: b ? "B" : "A" };
}
