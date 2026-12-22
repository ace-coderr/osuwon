import { findDates, findMoney, isGrounded, normalise } from "../../../packages/core/src/text.ts";

/** "merchant, date and total amount" -> ["merchant", "date", "total amount"] */
export function parseFields(fields: string): string[] {
  const parts = fields
    .split(/[,;|\n]|\band\b|&/i)
    .map((f) => f.replace(/^\s*(?:the|a|an)\s+/i, "").replace(/["'.]+/g, "").replace(/\s+/g, " ").trim())
    .filter((f) => f && f.length <= 60 && f !== "__proto__");
  return [...new Map(parts.map((p) => [p.toLowerCase(), p])).values()].slice(0, 12);
}

/**
 * The node may put a whole request in `content` ("Receipt text: '...'. Extract the ..."). Use the quoted
 * document when the rest is clearly a request, else the content as sent.
 */
export function documentIn(content: string): string {
  // The pattern below backtracks, so it only runs when a request verb is near the end.
  if (!/\b(?:extract|pull|get|list|find|return)\b/i.test(content.slice(-260))) return content;
  const m = /^[^'"“]{0,80}?(?:['"“])([\s\S]{20,})(?:['"”])\s*[.:]?\s*(?:extract|pull|get|list|find|return)\b[\s\S]{0,200}$/i.exec(content);
  return m ? m[1].trim() : content;
}

const DATE_LIKE = /\b(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})\b/;
const EMAIL = /\b[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}\b/g;
const URL_RE = /\bhttps?:\/\/[^\s"'<>)\]]+/g;
const PERCENT = /\b\d{1,12}(?:\.\d{1,8})?\s?%/g;
// A number with a "+" keeps its country code whatever the grouping ("+233 24 555 0183"); one without it needs the usual 3 + 3-4 grouping.
const PHONE = /(?<![\w\/.-])(?:\+\d{1,3}[ -]?(?:\(\d{1,4}\)[ -]?)?\d{2,4}(?:[ -]\d{2,4}){1,3}|\d{1,3}[ -]?(?:\(\d{2,4}\)[ -]?)?\d{3}[ -]\d{3,4}(?:[ -]\d{2,4})?)(?![\w\/-])/g;
const AMOUNT = "([$€£₦]?\\s?\\d[\\d,]{0,30}(?:\\.\\d{1,2})?)";

const firstDate = (doc: string) => {
  const written = findDates(doc)[0];
  const numeric = DATE_LIKE.exec(doc);
  if (written && (!numeric || written.index < numeric.index)) return written.text;
  return numeric?.[1] ?? null;
};

const labelled = (doc: string, label: string) =>
  new RegExp(`(?<![\\w-])(?:${label})\\b\\s{0,20}(?:no\\b\\.?|number\\b|#)?\\s{0,20}[:=#-]?\\s{1,20}${AMOUNT}`, "i").exec(doc)?.[1]?.trim() ?? null;

// A tax is often written with its rate and its amount: "VAT 7.5% = 13,500", "VAT (7.5%): N13,500". The amount is the value;
// the rate is kept apart (taxRate).
const TAX_LABEL = "tax|vat|sales tax";
const RATE = "\\(?\\s?(\\d{1,3}(?:\\.\\d{1,4})?\\s?%)\\s?\\)?";
const TAX_AMOUNT = "((?:USD|EUR|GBP|NGN|KES|GHS|ZAR|N)?\\s?[$€£₦]?\\s?\\d[\\d,]{0,30}(?:\\.\\d{1,2})?)";
const taxWithRate = (doc: string) =>
  new RegExp(`(?<![\\w-])(?:${TAX_LABEL})\\b\\s{0,20}(?:@\\s?)?${RATE}\\s{0,20}(?:=|:|-|is|of)?\\s{0,20}${TAX_AMOUNT}`, "i").exec(doc);

/** The rate behind a tax amount ("7.5%"), when the text gives both, so it can be reported next to the amount. */
export function taxRate(field: string, doc: string): string | null {
  if (!/\btax|\bvat\b/i.test(field) || /id|number/i.test(field)) return null;
  const m = taxWithRate(doc);
  return m && /\d/.test(m[2] ?? "") ? m[1].replace(/\s/g, "") : null;
}

/** Values that rules can find more reliably than a model: labelled amounts, dates, addresses. */
export function ruleValue(field: string, doc: string): string | null {
  const f = field.toLowerCase();
  if (/\b(sub ?total)\b/.test(f)) return labelled(doc, "sub ?total");
  if (/\btax|\bvat\b/.test(f) && !/id|number/.test(f)) {
    const withRate = taxWithRate(doc);
    return (withRate && /\d/.test(withRate[2] ?? "") ? withRate[2].trim() : null) ?? labelled(doc, TAX_LABEL);
  }
  if (/\btotal\b|amount due|grand total/.test(f)) {
    return labelled(doc, "grand total|total due|amount due|balance due") ?? labelled(doc, "total(?: amount)?");
  }
  if (/due date|date due|deadline/.test(f)) {
    const m = /(?:due(?: date| on| by)?|deadline)\s{0,20}[:=]?\s{0,20}([^\n;]{4,30})/i.exec(doc);
    return m ? firstDate(m[1]) : null;
  }
  if (/^(?:invoice |order |receipt |purchase )?date$/.test(f)) return firstDate(doc);
  if (/e-?mail/.test(f)) return doc.match(EMAIL)?.[0] ?? null;
  if (/phone|telephone/.test(f)) return doc.match(PHONE)?.[0] ?? null;
  if (/invoice (?:no|number|id|#)|order (?:no|number|id|#)/.test(f)) {
    return /\b(?:invoice|order)\b\s{0,20}(?:no\b\.?|number\b|id\b|#)\s{0,20}[:=#]?\s{0,20}((?=[A-Z\/-]{0,30}\d)[A-Z0-9][A-Z0-9\/-]{2,40})/i.exec(doc)?.[1] ?? null;
  }
  return labelledLine(doc, field);
}

const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * "Vendor: NORTHGATE PRINT LTD" on a line of its own: the field name, or the name with "name", "no", "number" or "id" after it,
 * then a colon and the rest of the line. The value is the text itself, so it is grounded by construction.
 */
export function labelledLine(doc: string, field: string): string | null {
  const name = field.trim().replace(/\s+/g, "\\s+");
  if (!/\w/.test(name) || field.length > 60) return null;
  const m = new RegExp(`(?:^|\\n)[ \\t]*${escapeRe(field.trim()).replace(/\\ /g, "\\s+")}(?:\\s+(?:name|no\\.?|number|id))?[ \\t]*[:=][ \\t]*([^\\n]{1,160}?)[ \\t]*(?=\\n|$)`, "i").exec(doc);
  const value = m?.[1]?.trim().replace(/[.,;]+$/, "");
  return value && !/^(?:n\/a|none|null|-+)$/i.test(value) ? value : null;
}

/** A field that asks for a kind of name (organizations, people, places): the only fields entities from the model help with. */
export const wantsEntities = (field: string) => ENTITY_FIELDS.some(([re]) => re.test(field));

export function ruleEntities(doc: string): string[] {
  const out: string[] = [];
  const add = (type: string, values: string[]) => {
    for (const v of values.slice(0, 25)) out.push(`${type}: ${v.trim().replace(/[.,;:]+$/, "")}`);
  };
  add("date", [...findDates(doc).map((d) => d.text), ...(doc.match(new RegExp(DATE_LIKE, "g")) ?? [])]);
  add("amount", findMoney(doc));
  add("email", doc.match(EMAIL) ?? []);
  add("url", doc.match(URL_RE) ?? []);
  add("percent", doc.match(PERCENT) ?? []);
  add("phone", doc.match(PHONE) ?? []);
  return [...new Set(out)];
}

/** Merge the model's values with the rule values, keeping only what is really in the document. */
export function resolveFields(requested: string[], model: Record<string, unknown>, doc: string): Record<string, string | null> {
  const byName = new Map(Object.entries(model).map(([k, v]) => [normalise(k), v]));
  const out: Record<string, string | null> = {};
  for (const field of requested) {
    const raw = byName.get(normalise(field));
    const candidate = Array.isArray(raw) ? raw.join("; ") : typeof raw === "string" || typeof raw === "number" ? String(raw).trim() : "";
    let grounded: string | null = candidate && candidate.length <= 500 && candidate.split("; ").slice(0, 20).every((v) => isGrounded(v, doc)) ? candidate : null;
    if (!grounded && candidate) {
      // A list written as one string ("A, B and C") is accepted only if every item is in the document.
      const items = candidate.slice(0, 501).split(/(?:;|,|\band\b)/).map((s) => s.trim()).filter(Boolean);
      if (candidate.length <= 500 && items.length > 1 && items.length <= 20 && items.every((v) => isGrounded(v, doc))) grounded = items.join("; ");
    }
    out[field] = ruleValue(field, doc) ?? grounded;
  }
  return out;
}

const ENTITY_FIELDS: [field: RegExp, type: string][] = [
  [/organi[sz]ations?|compan(?:y|ies)/i, "organization"],
  [/^(?:people|persons?|names of people)$/i, "person"],
  [/^(?:locations?|places?|cities|countries)$/i, "location"],
];

/** A field asking for a kind of name is filled from the grounded entities of that kind when it came back empty. */
export function fillFromEntities(values: Record<string, string | null>, entities: string[]): Record<string, string | null> {
  for (const [field, value] of Object.entries(values)) {
    const type = value === null && ENTITY_FIELDS.find(([re]) => re.test(field))?.[1];
    if (!type) continue;
    const found = entities.filter((e) => e.startsWith(`${type}: `)).map((e) => e.slice(type.length + 2));
    if (found.length) values[field] = found.join("; ");
  }
  return values;
}

/** "name: value" pairs in the order asked, never longer than `max` characters and never cutting a value. */
export function brief(values: Record<string, string | null>, max = 80): string | null {
  const found = Object.entries(values).filter((e): e is [string, string] => e[1] !== null);
  if (!found.length) return null;
  const short = (name: string) => name.replace(/\s+(?:name|amount|number)$/i, "");
  for (const rename of [(n: string) => n, short]) {
    const line = found.map(([k, v]) => `${rename(k)}: ${v}`).join(", ");
    if (line.length <= max) return line;
  }
  let line = "";
  for (const [k, v] of found) {
    const next = line ? `${line}, ${short(k)}: ${v}` : `${short(k)}: ${v}`;
    if (next.length <= max) line = next;
  }
  return line || `${short(found[0][0])}: ${found[0][1]}`.slice(0, max);
}
