// Reading a question about a company, and choosing among GLEIF's records without guessing.
import COUNTRIES from "./countries.json" with { type: "json" };

/** English country names, plain, to current codes; made from Intl.DisplayNames. */
const countries = new Map(Object.entries(COUNTRIES));

export interface Entity {
  lei: string;
  legal_name: string;
  other_names: string[];
  jurisdiction: string | null;
  /** GLEIF's entity status: ACTIVE, INACTIVE or NULL. */
  entity_status: string | null;
  /** The LEI record's own status: ISSUED, LAPSED, RETIRED, DUPLICATE and so on. */
  lei_status: string;
  registry_number: string | null;
  registry_authority: string | null;
  registered_address: string | null;
  headquarters_address: string | null;
  incorporated: string | null;
  last_updated: string | null;
  /** GLEIF files a company's foreign branch as a record of its own, often under the company's name. */
  branch: boolean;
}

const address = (a: any): string | null => (a ? [...(a.addressLines ?? []), a.city, a.region, a.postalCode, a.country].filter(Boolean).join(", ") || null : null);

export function readRecord(d: any): Entity {
  const e = d?.attributes?.entity ?? {};
  const r = d?.attributes?.registration ?? {};
  return {
    lei: String(d?.id ?? d?.attributes?.lei ?? ""),
    legal_name: String(e.legalName?.name ?? ""),
    other_names: [...(e.otherNames ?? []), ...(e.transliteratedOtherNames ?? [])].map((n: any) => String(n?.name ?? "")).filter(Boolean),
    jurisdiction: e.jurisdiction ?? null,
    entity_status: e.status ?? null,
    lei_status: String(r.status ?? "UNKNOWN"),
    registry_number: e.registeredAs ?? null,
    registry_authority: e.registeredAt?.id ?? null,
    registered_address: address(e.legalAddress),
    headquarters_address: address(e.headquartersAddress),
    incorporated: e.creationDate ? String(e.creationDate).slice(0, 10) : null,
    last_updated: r.lastUpdateDate ? String(r.lastUpdateDate).slice(0, 10) : null,
    branch: e.category === "BRANCH",
  };
}

/** A name with case, accents and punctuation removed. Nothing else is forgiven. */
export const plainName = (s: string) =>
  s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/&/g, " and ").replace(/[.'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** A Legal Entity Identifier with correct check digits (ISO 17442, mod 97). */
export function isLei(text: string): boolean {
  if (!/^[A-Z0-9]{18}\d{2}$/.test(text)) return false;
  let rest = 0;
  for (const c of text) {
    const v = parseInt(c, 36);
    rest = (rest * (v > 9 ? 100 : 10) + v) % 97;
  }
  return rest === 1;
}

/** Text shaped like a company register number: mostly digits, with at most a short prefix. */
export const isRegisterNumber = (text: string) => /^[A-Z]{0,4}[ -]?\d[\d .\/-]{3,}[A-Z]?$/i.test(text) && (text.match(/\d/g)?.length ?? 0) >= 4;

const US_STATES = "alabama:AL,alaska:AK,arizona:AZ,arkansas:AR,california:CA,colorado:CO,connecticut:CT,delaware:DE,florida:FL,georgia:GA,hawaii:HI,idaho:ID,illinois:IL,indiana:IN,iowa:IA,kansas:KS,kentucky:KY,louisiana:LA,maine:ME,maryland:MD,massachusetts:MA,michigan:MI,minnesota:MN,mississippi:MS,missouri:MO,montana:MT,nebraska:NE,nevada:NV,new hampshire:NH,new jersey:NJ,new mexico:NM,new york:NY,north carolina:NC,north dakota:ND,ohio:OH,oklahoma:OK,oregon:OR,pennsylvania:PA,rhode island:RI,south carolina:SC,south dakota:SD,tennessee:TN,texas:TX,utah:UT,vermont:VT,virginia:VA,washington:WA,west virginia:WV,wisconsin:WI,wyoming:WY,district of columbia:DC";
const ALIASES: Record<string, string> = {
  uk: "GB", "great britain": "GB", britain: "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB", "england and wales": "GB",
  usa: "US", "united states of america": "US", america: "US", "south korea": "KR", korea: "KR", russia: "RU", "czech republic": "CZ", holland: "NL",
  "the netherlands": "NL", turkey: "TR", uae: "AE", "hong kong": "HK", "ivory coast": "CI", vietnam: "VN", "cayman islands": "KY", "british virgin islands": "VG",
};

/** A jurisdiction as GLEIF writes it ("GB", "US-DE"), from a code or an English name; null when it is not recognised. */
export function jurisdictionCode(text: string): string | null {
  const t = text.trim();
  // The nations of the United Kingdom have codes of their own, but GLEIF writes their companies as GB.
  if (/^GB-(ENG|SCT|WLS|NIR)$/i.test(t)) return "GB";
  if (/^[A-Za-z]{2}-[A-Za-z0-9]{1,3}$/.test(t)) return t.toUpperCase();
  const k = plainName(t);
  if (ALIASES[k]) return ALIASES[k];
  const state = US_STATES.split(",").find((s) => s.startsWith(`${k}:`));
  // "Georgia" is a country and a US state; the country wins, and the state is asked for as US-GA.
  if (state && !countries.has(k)) return `US-${state.slice(-2)}`;
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
  return countries.get(k) ?? null;
}

export const inJurisdiction = (entity: Entity, asked: string | null) =>
  !asked || entity.jurisdiction === asked || (asked.length === 2 && (entity.jurisdiction ?? "").startsWith(`${asked}-`));

/** Ways of writing the legal form that ends a name: the form compared, and the other spelling to search for. */
const FORMS: Record<string, [string, string]> = {
  ltd: ["limited", "Limited"], limited: ["limited", "Ltd"], inc: ["incorporated", "Incorporated"], incorporated: ["incorporated", "Inc"],
  corp: ["corporation", "Corporation"], corporation: ["corporation", "Corp"], co: ["company", "Company"], company: ["company", "Co"],
  ag: ["aktiengesellschaft", "Aktiengesellschaft"], aktiengesellschaft: ["aktiengesellschaft", "AG"], sa: ["sa", "S.A."], nv: ["nv", "N.V."], spa: ["spa", "S.p.A."], se: ["se", "SE"],
};

/** A name as compared: plain, with "Ltd" and "Limited" and the like counted as one. */
export const sameName = (s: string) => plainName(s).replace(/[\p{L}]+$/u, (last) => FORMS[last]?.[0] ?? last);

/** The same name with its legal form written the other way, for a search that takes text literally; null when there is none. */
export function otherSpelling(name: string): string | null {
  const m = /^(.*\S)\s+(\S+)$/.exec(name.trim());
  if (!m) return null;
  const written = m[2]!.replace(/[.,]/g, "").toLowerCase();
  const form = FORMS[written];
  // "SA" is searched as "S.A.", and "S.A." as "SA".
  const other = form && (form[1].replace(/[.]/g, "").toLowerCase() === written && m[2]!.includes(".") ? written.toUpperCase() : form[1]);
  return other && other !== m[2] ? `${m[1]} ${other}` : null;
}

/** Legal forms as GLEIF names carry them, most familiar first. Compared with their punctuation removed. */
const SUFFIXES = ["Inc", "Incorporated", "Aktiengesellschaft", "Public Limited Company", "Aktiebolag", "Corporation", "Corp", "Limited", "Ltd", "PLC", "LLC", "AG", "GmbH", "SA", "S.A.", "SE", "NV", "N.V.", "AB", "AS", "ASA", "A/S", "Oyj", "SpA", "S.p.A.", "BV", "B.V.", "SAS", "SARL", "SRL", "KK", "LP", "LLP", "Company", "Co", "Pty Ltd", "Co Ltd"];
const suffixes = SUFFIXES.map((s) => plainName(s));

/** The asked name followed by each legal form, to search for; null when the name already ends in one. */
export function withForms(asked: string): string[] | null {
  const name = asked.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const plain = plainName(name);
  return !plain || suffixes.some((f) => plain.endsWith(` ${f}`)) ? null : SUFFIXES.map((f) => `${name} ${f}`);
}

/** Records named as asked plus a legal form and nothing else: "Apple" meets "Apple Inc.", not "Apple Inn". */
function formMatches(asked: string, here: Entity[]): Entity[] {
  const want = plainName(asked);
  const place = (e: Entity) => suffixes.indexOf(plainName(e.legal_name).slice(want.length + 1));
  return here
    .filter((e) => !e.branch && plainName(e.legal_name).startsWith(`${want} `) && place(e) >= 0)
    .sort((a, b) => standing(b) - standing(a) || Number(b.lei_status === "ISSUED") - Number(a.lei_status === "ISSUED") || place(a) - place(b));
}

export interface Choice {
  match: "exact_name" | "similar_only" | "none";
  chosen: Entity | null;
  ambiguous: boolean;
  candidates: Entity[];
  /** Candidates that are the asked name with a legal form; listed first, never chosen. */
  with_form?: Entity[];
  /** How many records are named exactly as asked, when those with a legal form stand beside them. */
  literal?: number;
}

/** Records GLEIF itself marks as copies or mistakes never stand for a company. */
const usable = (e: Entity) => !["DUPLICATE", "ANNULLED"].includes(e.lei_status);
/** Only whether the company still exists separates two records of one name; how fresh the LEI is does not. */
const standing = (e: Entity) => (e.entity_status === "ACTIVE" ? 1 : 0);

export function choose(asked: string, found: Entity[], jurisdiction: string | null): Choice {
  const want = sameName(asked);
  const here = found.filter((e) => usable(e) && inJurisdiction(e, jurisdiction));
  const byLegal = here.filter((e) => sameName(e.legal_name) === want);
  const named = byLegal.length ? byLegal : here.filter((e) => e.other_names.some((n) => sameName(n) === want));
  // A branch is not the company: it is chosen only when no record of the company itself has the name.
  const exact = named.some((e) => !e.branch) ? named.filter((e) => !e.branch) : named;
  const formed = withForms(asked) ? formMatches(asked, here).slice(0, 10) : [];
  // A bare name with a live namesake carrying a legal form is not settled by a record that is literally so named.
  if (exact.length && formed.some((e) => standing(e) && !exact.includes(e))) {
    const others = exact.filter((e) => !formed.includes(e)).slice(0, 5);
    return { match: "exact_name", chosen: null, ambiguous: true, candidates: [...formed, ...others], with_form: formed, literal: exact.length };
  }
  if (exact.length) {
    const best = Math.max(...exact.map(standing));
    const top = exact.filter((e) => standing(e) === best);
    return top.length === 1
      ? { match: "exact_name", chosen: top[0]!, ambiguous: false, candidates: exact.filter((e) => e !== top[0]).slice(0, 5) }
      : { match: "exact_name", chosen: null, ambiguous: true, candidates: top.slice(0, 5) };
  }
  const words = plainName(asked).split(" ");
  const near = here
    .filter((e) => [e.legal_name, ...e.other_names].some((n) => { const p = ` ${plainName(n)} `; return words.every((w) => p.includes(` ${w} `)); }))
    .sort((a, b) => standing(b) - standing(a) || a.legal_name.length - b.legal_name.length || (b.lei_status === "ISSUED" ? 1 : 0) - (a.lei_status === "ISSUED" ? 1 : 0))
    .slice(0, 5);
  const candidates = [...formed, ...near.filter((e) => !formed.some((f) => f.lei === e.lei))].slice(0, Math.max(5, formed.length));
  return { match: candidates.length ? "similar_only" : "none", chosen: null, ambiguous: formed.length > 1, candidates, with_form: formed };
}
