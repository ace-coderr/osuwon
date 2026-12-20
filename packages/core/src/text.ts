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

/** Unambiguous written dates: "1 November 2026", "November 1, 2026" and "2026-11-01". */
export function findDates(text: string): FoundDate[] {
  const out: FoundDate[] = [];
  const month = (name: string) => MONTHS.findIndex((m) => m.startsWith(name.toLowerCase().slice(0, 3))) + 1;
  const patterns: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+day)?(?:\\s+of)?\\s+${MONTH},?\\s+(\\d{4})\\b`, "gi"), (m) => iso(+m[3], month(m[2]), +m[1])],
    [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"), (m) => iso(+m[3], month(m[1]), +m[2])],
    [/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => iso(+m[1], +m[2], +m[3])],
  ];
  for (const [re, make] of patterns) {
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const value = make(m);
      if (value && !out.some((d) => m!.index >= d.index && m!.index < d.index + d.text.length)) {
        out.push({ iso: value, text: m[0], index: m.index });
      }
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** Money amounts such as "USD 5,000", "$10.60" or "5,000 euros", as written. */
export function findMoney(text: string): string[] {
  const re = /(?:\b(?:USD|EUR|GBP|NGN|CAD|AUD|CHF|JPY)\s?|[$€£₦]\s?)\d[\d,]*(?:\.\d+)?(?:\s?(?:million|billion|thousand|[mk]\b))?|\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|NGN|dollars|euros|pounds|naira)\b/gi;
  return text.match(re) ?? [];
}

/** Lower-cased, single-spaced and with typographic quotes folded, for "does this appear in that" checks. */
export function normalise(text: string): string {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
}

/** True when a value is really in the source text (ignoring case, spacing and thousands separators). */
export function isGrounded(value: string, source: string): boolean {
  const v = normalise(value);
  if (!v) return false;
  const s = normalise(source);
  const bounded = (needle: string, hay: string) => {
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + 1)) {
      const before = hay[i - 1] ?? " ";
      const after = hay[i + needle.length] ?? " ";
      const splits = (edge: string, next: string) => /[\p{L}\p{N}]/u.test(edge) && /[\p{L}\p{N}]/u.test(next);
      if (!splits(needle[0], before) && !splits(needle[needle.length - 1], after)) return true;
    }
    return false;
  };
  if (bounded(v, s)) return true;
  const digits = (x: string) => x.replace(/(\d),(?=\d{3}\b)/g, "$1");
  return /\d/.test(v) && bounded(digits(v), digits(s));
}

/** Readable text and title from HTML. Scripts, styles and tags are removed; common entities are decoded. */
export function htmlToText(html: string): { title: string; text: string } {
  const decode = (s: string) =>
    s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi, (all, e: string) => {
      if (e[0] === "#") {
        const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return code <= 0x10ffff ? String.fromCodePoint(code) : all;
      }
      return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " } as Record<string, string>)[e.toLowerCase()];
    });
  const title = /<title[^>]*>([\s\S]{0,300}?)<\/title>/i.exec(html)?.[1] ?? /<h1[^>]*>([\s\S]{0,300}?)<\/h1>/i.exec(html)?.[1] ?? "";
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|head|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|section|article)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  return {
    title: decode(title.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim(),
    text: decode(body).replace(/[ \t\f\v\r]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim(),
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
