// Which company, which period, and the filings of SEC's submission record that fall in it.

export interface Period {
  from: string;
  to: string;
  /** Set when the words were not understood and the default was used. */
  assumed: boolean;
}

const day = (t: number) => new Date(t).toISOString().slice(0, 10);
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const NUMBERS: Record<string, number> = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, nine: 9, twelve: 12, eighteen: 18 };

/** "last 12 months", "past 30 days", "Q3 2026", "2025", "since March 2026", two dates, and the like. Dates are inclusive. */
export function readPeriod(text: string, now = new Date()): Period {
  const t = text.toLowerCase().replace(/\s+/g, " ").trim();
  const y = now.getUTCFullYear(), m = now.getUTCMonth(), d = now.getUTCDate();
  const today = day(Date.UTC(y, m, d));
  const of = (from: string, to = today, assumed = false): Period => ({ from, to, assumed });
  const back = (months: number) => day(Date.UTC(y, m - months, d));
  const dates = t.match(/\d{4}-\d{2}-\d{2}/g);
  if (dates && !Number.isNaN(Date.parse(dates[0]!))) return of(dates[0]!, dates[1] && !Number.isNaN(Date.parse(dates[1])) ? dates[1] : /since|from|after/.test(t) ? today : dates[0]!);
  const counted = /\b(?:last|past|previous|recent|trailing) (\d+|a|one|two|three|four|five|six|nine|twelve|eighteen) (day|week|month|quarter|year)s?\b/.exec(t) ?? /\b(\d+) (day|week|month|quarter|year)s?\b/.exec(t);
  if (counted) {
    const n = NUMBERS[counted[1]!] ?? Number(counted[1]), unit = counted[2]!;
    if (unit === "day") return of(day(Date.UTC(y, m, d - n)));
    if (unit === "week") return of(day(Date.UTC(y, m, d - 7 * n)));
    return of(back(unit === "month" ? n : unit === "quarter" ? 3 * n : 12 * n));
  }
  const quarter = Math.floor(m / 3) * 3;
  if (/\b(?:last|previous) quarter\b/.test(t)) return of(day(Date.UTC(y, quarter - 3, 1)), day(Date.UTC(y, quarter, 0)));
  if (/\b(?:this|current) quarter\b/.test(t)) return of(day(Date.UTC(y, quarter, 1)));
  const named = /\bq([1-4])\s*(?:of )?((?:19|20)\d\d)\b/.exec(t);
  if (named) return of(day(Date.UTC(Number(named[2]), (Number(named[1]) - 1) * 3, 1)), day(Date.UTC(Number(named[2]), Number(named[1]) * 3, 0)));
  if (/\b(?:last|previous) month\b/.test(t)) return of(day(Date.UTC(y, m - 1, 1)), day(Date.UTC(y, m, 0)));
  if (/\bthis month\b/.test(t)) return of(day(Date.UTC(y, m, 1)));
  if (/\b(?:last|past) week\b/.test(t)) return of(day(Date.UTC(y, m, d - 7)));
  if (/\btoday\b/.test(t)) return of(today);
  if (/\byesterday\b/.test(t)) return of(day(Date.UTC(y, m, d - 1)), day(Date.UTC(y, m, d - 1)));
  if (/\bpast year\b|\btrailing year\b|\bpast twelve months\b/.test(t)) return of(back(12));
  if (/\blast year\b|\bprevious year\b/.test(t)) return of(`${y - 1}-01-01`, `${y - 1}-12-31`);
  if (/\bthis year\b|\bytd\b|\byear to date\b/.test(t)) return of(`${y}-01-01`);
  const month = new RegExp(`\\b(${MONTHS.join("|")}) ((?:19|20)\\d\\d)\\b`).exec(t);
  const year = /\b((?:19|20)\d\d)\b/.exec(t);
  const since = /\b(?:since|from|after)\b/.test(t);
  if (month) {
    const at = MONTHS.indexOf(month[1]!), yy = Number(month[2]);
    return of(day(Date.UTC(yy, at, 1)), since ? today : day(Date.UTC(yy, at + 1, 0)));
  }
  if (year) return of(`${year[1]}-01-01`, since ? today : `${year[1]}-12-31`);
  return of(back(12), today, true);
}

/** The company a question names: "Did Boeing file anything?" asks about Boeing. */
export function companyFromText(text: string): string {
  let t = text.replace(/\s+/g, " ").trim().replace(/[?.!]+$/, "");
  const asked = /\b(?:did|has|have|does|do|by|for|from|of)\s+(.+?)(?:'s)?\s+(?:fil(?:e|ed|es|ing|ings)|report(?:ed|s)?|submit(?:ted|s)?|disclos\w+)\b/i.exec(t);
  if (asked) t = asked[1]!;
  return t.replace(/^(?:the |list |show |what |all )+/i, "").replace(/\b(?:sec|edgar|regulatory)\b/gi, "").replace(/(?:'s)?\s+(?:filings?|reports?)\b.*$/i, "").replace(/\s+/g, " ").trim();
}

const SUFFIXES = new Set(["inc", "incorporated", "corp", "corporation", "co", "company", "ltd", "limited", "plc", "llc", "lp", "sa", "nv", "ag", "se", "com", "holdings", "holding", "group", "the", "class", "adr", "ads", "de", "new"]);
/** A company's name without legal endings and punctuation. */
export function bare(name: string): string {
  const all = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\/[a-z]+\/?/g, " ").replace(/&/g, " and ").replace(/['’.]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const kept = all.filter((w, i) => !SUFFIXES.has(w) && !(w === "and" && i === all.length - 1));
  while (kept.at(-1) === "and") kept.pop();
  return (kept.length ? kept : all).join(" ");
}

/** Names people use for companies SEC lists under another. */
export const KNOWN_AS: Record<string, string> = {
  google: "alphabet", facebook: "meta platforms", meta: "meta platforms", "jp morgan": "jpmorgan chase", jpmorgan: "jpmorgan chase", "jp morgan chase": "jpmorgan chase",
  berkshire: "berkshire hathaway", exxon: "exxon mobil", exxonmobil: "exxon mobil", coke: "coca cola", ibm: "international business machines", att: "at and t",
};

export interface Company {
  cik: number;
  ticker: string;
  title: string;
}

const ENTRY = /\{"cik_str":(\d+),"ticker":"([^"]*)","title":"((?:[^"\\]|\\.)*)"\}/g;

/**
 * The registrant of SEC's company list that is meant, or null. The list (about 800 KB, largest companies first) is searched as
 * text: parsing all of it would cost more CPU than a request has.
 */
export function findCompany(list: string, asked: string): Company | null {
  const read = (m: RegExpExecArray): Company => ({ cik: Number(m[1]), ticker: m[2]!, title: JSON.parse(`"${m[3]}"`) as string });
  const around = (at: number) => {
    ENTRY.lastIndex = list.lastIndexOf("{", at);
    const m = ENTRY.exec(list);
    return m && read(m);
  };
  const want = KNOWN_AS[bare(asked)] ?? bare(asked);
  if (!want) return null;
  // A ticker written in capitals is taken as one.
  if (/^[A-Z][A-Z.\-]{0,6}$/.test(asked.trim())) {
    const at = list.indexOf(`"ticker":"${asked.trim().replace(".", "-")}"`);
    if (at >= 0) return around(at);
  }
  const first = want.split(" ")[0]!;
  const titles = new RegExp(`"title":"[^"]*\\b${first.replace(/[^a-z0-9]/g, "")}[^"]*"`, "gi");
  let starts: Company | null = null;
  for (let m = titles.exec(list); m; m = titles.exec(list)) {
    const company = around(m.index);
    if (!company) continue;
    const name = bare(company.title);
    if (name === want) return company;
    if (!starts && name.startsWith(`${want} `) && want.length >= 5) starts = company;
  }
  return starts;
}

/** The text between the brackets of one column of the submission record, or "" when there is none. */
function column(record: string, from: number, key: string): string {
  const at = record.indexOf(`"${key}":[`, from);
  if (at < 0) return "";
  const open = at + key.length + 4;
  return record.slice(open, record.indexOf("]", open));
}

export interface Filing {
  date: string;
  form: string;
  accession: string;
  document: string;
  report: string;
}

export interface Read {
  count: number;
  /** The newest of them, at most `keep`. */
  filings: Filing[];
  forms: Map<string, number>;
}

const items = (text: string) => (text ? (JSON.parse(`[${text}]`) as string[]) : []);

/**
 * The filings dated within the period in one record: the `recent` block of a company's submissions, or one of its older files.
 * The columns are read one at a time from the text, as a large company's record is several megabytes.
 */
export function readRecord(record: string, from: string, to: string, keep: number): Read {
  const start = Math.max(0, record.indexOf('"recent":'));
  const dates = items(column(record, start, "filingDate"));
  const forms = items(column(record, start, "form"));
  const inside: number[] = [];
  for (let i = 0; i < dates.length; i++) if (dates[i]! >= from && dates[i]! <= to) inside.push(i);
  const byForm = new Map<string, number>();
  for (const i of inside) byForm.set(forms[i] ?? "?", (byForm.get(forms[i] ?? "?") ?? 0) + 1);
  if (!inside.length) return { count: 0, filings: [], forms: byForm };
  const accession = items(column(record, start, "accessionNumber")), report = items(column(record, start, "reportDate")), document = items(column(record, start, "primaryDocument"));
  const newest = [...inside].sort((a, b) => dates[b]!.localeCompare(dates[a]!) || a - b).slice(0, keep);
  return { count: inside.length, filings: newest.map((i) => ({ date: dates[i]!, form: forms[i] ?? "?", accession: accession[i] ?? "", document: document[i] ?? "", report: report[i] ?? "" })), forms: byForm };
}

export interface OlderFile {
  name: string;
  filingCount: number;
  filingFrom: string;
  filingTo: string;
}

/** The older files a company's record lists. */
export function olderFiles(record: string): OlderFile[] {
  const at = record.indexOf('"files":[');
  if (at < 0) return [];
  return JSON.parse(record.slice(at + 8, record.indexOf("]", at) + 1)) as OlderFile[];
}

const FORMS: Record<string, string> = { "10-K": "annual report", "10-Q": "quarterly report", "8-K": "current report", "4": "insider trade", "3": "new insider", "5": "insider annual statement", "144": "notice of proposed sale", "DEF 14A": "proxy statement", "20-F": "annual report of a foreign company", "6-K": "report of a foreign company", "S-1": "registration statement", "S-8": "employee share registration", "424B2": "prospectus", "13F-HR": "institutional holdings", "SC 13G": "large holding", "SCHEDULE 13G": "large holding" };

export const titleOf = (f: Filing) => `${f.form}${FORMS[f.form.replace(/\/A$/, "")] ? ` (${FORMS[f.form.replace(/\/A$/, "")]}${f.form.endsWith("/A") ? ", amended" : ""})` : ""} filed ${f.date}${f.report && f.report !== f.date ? `, for ${f.report}` : ""}`;

export const urlOf = (cik: number, f: Filing) => `https://www.sec.gov/Archives/edgar/data/${cik}/${f.accession.replace(/-/g, "")}/${f.document || `${f.accession}-index.htm`}`;
