const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?";

export interface FoundDate {
  iso: string;
  text: string;
  index: number;
}

function iso(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

const DATE_PATTERNS: [RegExp, (m: RegExpMatchArray) => string | null][] = [
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+day)?(?:\\s+of)?\\s+${MONTH},?\\s+(\\d{4})\\b`, "gi"), (m) => iso(+m[3], monthNumber(m[2]), +m[1])],
  [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"), (m) => iso(+m[3], monthNumber(m[1]), +m[2])],
  [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => iso(+m[1], +m[2], +m[3])],
];
const monthNumber = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().slice(0, 3))) + 1;

/** Unambiguous written dates: "1 November 2026", "November 1, 2026" and "2026-11-01". At most 300 per kind. */
export function findDates(text: string): FoundDate[] {
  const found: FoundDate[] = [];
  for (const [re, make] of DATE_PATTERNS) {
    let count = 0;
    for (const m of text.matchAll(re)) {
      const value = make(m);
      if (value) found.push({ iso: value, text: m[0], index: m.index });
      if (++count === 300) break;
    }
  }
  let end = 0;
  return found.sort((a, b) => a.index - b.index || b.text.length - a.text.length).filter((d) => {
    if (d.index < end) return false;
    end = d.index + d.text.length;
    return true;
  });
}

/** Money amounts such as "USD 5,000", "$10.60" or "5,000 euros", as written. */
export function findMoney(text: string): string[] {
  // Digit runs are bounded: an unbounded one backtracks quadratically on text such as "1,1,1,1,...".
  const re = /(?:\b(?:USD|EUR|GBP|NGN|CAD|AUD|CHF|JPY)\s?|[$€£₦]\s?)\d[\d,]{0,30}(?:\.\d{1,8})?(?:\s?(?:million|billion|thousand|[mk]\b))?|\b\d[\d,]{0,30}(?:\.\d{1,8})?\s?(?:USD|EUR|GBP|NGN|dollars|euros|pounds|naira)\b/gi;
  return text.match(re) ?? [];
}

/** Lower-cased, single-spaced and with typographic quotes folded, for "does this appear in that" checks. */
export function normalise(text: string): string {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
}

const WORD = /[\p{L}\p{N}]/u;
const stripSeparators = (x: string) => x.replace(/(\d),(?=\d{3}\b)/g, "$1");
/** The source is normalised once however many values are checked against it. */
let cached = { source: "", plain: "", digits: null as string | null };

/** Whether `needle` occurs in `hay` without cutting a word or a number in half. */
function bounded(needle: string, hay: string): boolean {
  let tries = 0;
  for (let i = hay.indexOf(needle); i >= 0 && tries < 100; i = hay.indexOf(needle, i + 1), tries++) {
    const splits = (edge: string | undefined, next: string) => edge !== undefined && WORD.test(edge) && WORD.test(next);
    if (!splits(hay[i - 1], needle[0]) && !splits(hay[i + needle.length], needle[needle.length - 1])) return true;
  }
  return false;
}

/** True when a value is really in the source text (ignoring case, spacing and thousands separators). */
export function isGrounded(value: string, source: string): boolean {
  const v = normalise(value);
  if (!v) return false;
  if (source !== cached.source) cached = { source, plain: normalise(source), digits: null };
  if (bounded(v, cached.plain)) return true;
  return /\d/.test(v) && bounded(stripSeparators(v), (cached.digits ??= stripSeparators(cached.plain)));
}

const SKIPPED = new Set(["script", "style", "noscript", "svg", "head", "nav", "footer"]);
const BLOCKS = new Set(["p", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article"]);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|amp|lt|gt|quot|apos|nbsp);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()];
    const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });

/** Text with every tag removed, in one pass: each character is looked at a fixed number of times. */
function stripTags(html: string, lower: string): string {
  const out: string[] = [];
  const unclosed = new Set<string>();
  let i = 0;
  while (i < html.length) {
    const open = html.indexOf("<", i);
    if (open < 0) break;
    out.push(html.slice(i, open));
    if (html.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4);
      if (end < 0) return out.join("");
      out.push(" ");
      i = end + 3;
      continue;
    }
    const close = html.indexOf(">", open + 1);
    if (close < 0) {
      i = open;
      break;
    }
    const [, slash, name = ""] = /^<(\/?)([a-z][a-z0-9]{0,11})/.exec(lower.slice(open, open + 14)) ?? [];
    i = close + 1;
    if (!slash && SKIPPED.has(name) && !unclosed.has(name)) {
      const end = lower.indexOf(`</${name}`, i);
      const after = end < 0 ? -1 : lower.indexOf(">", end);
      if (after < 0) unclosed.add(name);
      else i = after + 1;
    }
    out.push(name === "br" || (slash && BLOCKS.has(name)) ? "\n" : " ");
  }
  out.push(html.slice(i));
  return out.join("");
}

function firstElement(html: string, lower: string, name: string): string {
  const open = lower.indexOf(`<${name}`);
  const start = open < 0 ? -1 : lower.indexOf(">", open);
  if (start < 0) return "";
  const end = lower.indexOf(`</${name}`, start);
  return end < 0 || end - start > 300 ? "" : html.slice(start + 1, end);
}

/** Readable text and title from HTML. Scripts, styles and tags are removed; common entities are decoded. */
export function htmlToText(html: string): { title: string; text: string } {
  // Lower-casing a few characters changes the length of a string; ASCII-only folding keeps positions aligned.
  const whole = html.toLowerCase();
  const lower = whole.length === html.length ? whole : html.replace(/[A-Z]+/g, (run) => run.toLowerCase());
  const title = firstElement(html, lower, "title") || firstElement(html, lower, "h1");
  return {
    title: decodeEntities(stripTags(title, title.toLowerCase())).replace(/\s+/g, " ").trim(),
    text: decodeEntities(stripTags(html, lower)).replace(/[ \t\f\v\r]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim(),
  };
}

/** Hosts a caller's link may point to: public text sources only. */
export const DOCUMENT_HOSTS = [
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
  "www.gutenberg.org",
  "en.wikipedia.org",
  "www.gov.uk",
  "www.federalregister.gov",
  "www.ecfr.gov",
] as const;

/** The URL when the whole parameter is one link, else null. */
export function soleUrl(value: string): string | null {
  const v = value.trim().replace(/^<|>$/g, "");
  return /^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(v) ? v : null;
}
