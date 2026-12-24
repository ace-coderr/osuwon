// Rewind: saved results only. Who could be seen relying on a supplier, from evidence published before its incident was announced.
import cases from "./cases.json" with { type: "json" };
import { DATASET, type Dataset, type Link } from "./impact.ts";
import saved from "./rewind.json" with { type: "json" };

export interface Shop {
  shop: string;
  /** "blind" shops count in the score; "trial" shops had been seen before the rules were fixed. */
  group: "blind" | "trial";
  /** Null where no page captured before the cut-off showed the supplier. */
  evidence: { crawl: string; captured: string; url: string; host: string } | null;
  usable: boolean;
  /** `date` is null where the page shows none; `read` is then the day it was read. `date_is` marks a last-updated date. */
  confirmation: { by: string; url: string; date: string | null; date_is?: "updated"; read?: string; note?: string };
}
export interface Group {
  shops: number;
  usable: number;
  /** Shops with the supplier on a page, counted in the newest crawl it was seen in. */
  seen_by_crawl: Record<string, number>;
  lookup_failures?: number;
  confirmed: number;
  found: number;
  missed: number;
  no_usable_pages: number;
  stated_not_affected: number;
}
export interface Incident {
  name: string;
  supplier: string;
  aliases: string[];
  cutoff: string;
  crawls: { id: string; published: string }[];
  rules: string;
  list_sha256: { blind: string; trial: string };
  first_result_sha256: string;
  run_finished: string;
  blind: Group;
  trial: Group;
  /** Confirmed shops only. No other shop is named. */
  confirmed_shops: Shop[];
}
export const SAVED = saved as unknown as { incidents: Record<string, Incident> };

export const WIDGET_NOTE = "A supplier's widget on a page shows the shop used the supplier when the page was captured. It does not show the shop was breached.";
export const RELEASE_NOTE = "Evidence counts from the day its crawl was published, not the day the page was captured.";

export function findIncident(asked: string, data = SAVED): [string, Incident] | null {
  const key = asked.trim().toLowerCase();
  return Object.entries(data.incidents).find(([id, i]) => id === key || i.aliases.includes(key)) ?? null;
}

/** What could have been said on a date, and how it compares with what was confirmed afterwards. */
export function rewind(id: string, incident: Incident, asOf: string) {
  const cutoff = incident.cutoff.slice(0, 10);
  const day = asOf > cutoff ? cutoff : asOf;
  const published = incident.crawls.filter((c) => c.published <= day).map((c) => c.id);
  const all = published.length === incident.crawls.length;
  const seen = (g: Group) => published.reduce((n, c) => n + (g.seen_by_crawl[c] ?? 0), 0);
  const shops = incident.confirmed_shops.map((s) => ({
    shop: s.shop,
    group: s.group === "trial" ? "trial, not blind" : "blind",
    evidence: s.evidence && published.includes(s.evidence.crawl) ? s.evidence : null,
    confirmed_later: s.confirmation,
  }));
  const b = incident.blind;
  const score = {
    of: "blind list only; confirmed shops with at least one page read",
    confirmed_with_pages: b.found + b.missed,
    found: b.found,
    missed: b.missed,
    confirmed_without_usable_pages: b.no_usable_pages,
    stated_not_affected: b.stated_not_affected,
    supplier_seen_across_list: `${Object.values(b.seen_by_crawl).reduce((n, x) => n + x, 0)} of ${b.usable} shops with a page read`,
    precision: b.stated_not_affected >= 20 ? "see the rules" : "not scored: too few shops are stated not affected",
  };
  const few = b.found + b.missed < 10 ? ` ${b.found + b.missed} is too few to say how well this works.` : "";
  const words = published.length === 0
    ? `As of ${day}, none of the evidence used had been published, so no shop could have been listed.`
    : `As of ${day}, the supplier could be seen at ${seen(b)} of the ${b.shops} shops on the blind list${all ? "" : " (at least: shops first seen in a later crawl were not looked up in this one)"}. ` +
      (b.found + b.missed
        ? `Of the shops confirmed afterwards that had pages to read, ${b.found} of ${b.found + b.missed} were found using everything published before ${cutoff}.${few}`
        : "No shop on the blind list that was confirmed afterwards had a page to read, so there is nothing to score.");
  return {
    query: "rewind" as const,
    reason: `${incident.name}. ${words} ${WIDGET_NOTE}`,
    rewind: {
      incident: id,
      name: incident.name,
      supplier: incident.supplier,
      available: true,
      as_of: day,
      ...(asOf > cutoff && { note: `Nothing published after the cut-off is used, so ${asOf} is read as ${cutoff}.` }),
      cutoff: incident.cutoff,
      evidence_published: published,
      seen: { blind: { shops: b.shops, seen: seen(b) }, trial: { shops: incident.trial.shops, seen: seen(incident.trial) } },
      confirmed_shops: shops,
      score,
      list_sha256: incident.list_sha256,
      first_result_sha256: incident.first_result_sha256,
    },
  };
}

// ---------- link cases: what recorded links showed before an incident, and what was reported afterwards. Never scored.

export interface LaterReport {
  by: string;
  date: string;
  reported: string;
  measure?: string;
  quotes: string[];
  url: string;
}
export interface LinkCase {
  name: string;
  organisation: string;
  label: string;
  aliases: string[];
  cutoff: string;
  cutoff_basis: string;
  company_reported: {
    by: string; date: string; measure: string; quote: string; url: string;
    /** A second listing of the same notice, for what it confirms and no more. */
    also_listed?: { by: string; title: string; date: string; read: string; confirms: string };
  };
  /** Later notices from the organisation itself that give no figure to set beside a link. */
  company_updates?: { by: string; date: string; title: string; gives: string; quotes: string[]; url: string }[];
  /** By link id. A link with none here is unknown. */
  later_reports: Partial<Record<string, LaterReport>>;
  later_reports_checked: string;
}
export const CASES = cases as unknown as Record<string, LinkCase>;

export function findCase(asked: string, data = CASES): [string, LinkCase] | null {
  const key = asked.trim().toLowerCase();
  return Object.entries(data).find(([id, c]) => id === key || c.aliases.includes(key)) ?? null;
}

/** The case's links published by a date and before the cut-off, each with what its company reported later, or "unknown". */
export function linkCase(id: string, found: LinkCase, asOf: string, data: Dataset = DATASET) {
  const cutoff = found.cutoff.slice(0, 10);
  const day = asOf > cutoff ? cutoff : asOf;
  const known = (l: Link) => l.status !== "historical" && l.document_date !== null && l.document_date <= day && l.document_date < cutoff;
  const row = (l: Link) => {
    const down = l.supplier === found.organisation;
    const organisation = down ? l.customer : l.supplier;
    return {
      organisation,
      reads: down ? `${l.customer} relies on ${l.supplier}` : `${l.supplier} sells to ${l.customer}`,
      supplies: l.supplies,
      document_date: l.document_date,
      quote: l.quote,
      source_url: l.url,
      reported_later: found.later_reports[l.id] ?? ("unknown" as const),
    };
  };
  const held = data.links.filter((l) => (l.supplier === found.organisation || l.customer === found.organisation) && known(l));
  const relies = held.filter((l) => l.supplier === found.organisation).map(row);
  const sells = held.filter((l) => l.customer === found.organisation).map(row);
  const all = [...relies, ...sells];
  const reported = all.flatMap((r) => (r.reported_later === "unknown" ? [] : [`${r.organisation} (${r.reported_later.reported}, ${r.reported_later.date})`]));
  const unknown = all.filter((r) => r.reported_later === "unknown").map((r) => r.organisation);
  const list = (rows: typeof all) => (rows.length ? `${rows.length} (${rows.map((r) => r.organisation).join(", ")})` : "none");
  const later = `${reported.length ? ` Reported afterwards: ${reported.join("; ")}.` : ""}${unknown.length ? ` No later report was found for ${unknown.join(", ")}: unknown.` : ""}`;
  return {
    query: "rewind" as const,
    reason: `${found.name}. ${found.label} As of ${day}, documents already public recorded these relying on ${found.organisation}: ${list(relies)}; and selling to it: ${list(sells)}.${later} No accuracy score.`,
    rewind: {
      incident: id,
      name: found.name,
      available: true,
      label: found.label,
      scored: false,
      not_scored: "The links were collected after the attack, so finding them says nothing about how complete or accurate this method is.",
      as_of: day,
      ...(asOf > cutoff && { note: `Nothing published after the cut-off is used to list a link, so ${asOf} is read as ${cutoff}.` }),
      cutoff: found.cutoff,
      cutoff_basis: found.cutoff_basis,
      relies_on_it: relies,
      sells_to_it: sells,
      disrupted_company_reported: found.company_reported,
      ...(found.company_updates && { disrupted_company_updates: found.company_updates }),
      later_reports_checked: found.later_reports_checked,
    },
  };
}
