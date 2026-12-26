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

/** Said when the date asked is not past the cut-off, so a reader knows why nothing later is there. It names nothing hidden. */
const laterHint = (asOf: string, cutoff: string) => (asOf <= cutoff ? ` Nothing published after ${asOf} is shown: ask again without as_of for everything known today.` : "");

/**
 * What could have been said before the cut-off, and how it compares with what was confirmed afterwards.
 *
 * With no date (null), everything known today is given: every confirmation and the score. With a date, nothing published
 * after it is shown: a shop's confirmation is a report like any other, and one with no date on it counts from the day it
 * was read. Evidence stops at the cut-off either way. The field names are read by other projects: keep them.
 */
export function rewind(id: string, incident: Incident, asOf: string | null) {
  const cutoff = incident.cutoff.slice(0, 10);
  const day = asOf === null || asOf > cutoff ? cutoff : asOf;
  const published = incident.crawls.filter((c) => c.published <= day).map((c) => c.id);
  const all = published.length === incident.crawls.length;
  const seen = (g: Group) => published.reduce((n, c) => n + (g.seen_by_crawl[c] ?? 0), 0);
  const known = incident.confirmed_shops.filter((s) => asOf === null || (s.confirmation.date ?? s.confirmation.read!) <= asOf);
  const shops = known.map((s) => ({
    shop: s.shop,
    group: s.group === "trial" ? "trial, not blind" : "blind",
    evidence: s.evidence && published.includes(s.evidence.crawl) ? s.evidence : null,
    confirmed_later: s.confirmation,
  }));
  const b = incident.blind;
  // Counted from the confirmations shown, with the evidence published by then.
  const blind = known.filter((s) => s.group === "blind");
  const hit = blind.filter((s) => s.usable && s.evidence && published.includes(s.evidence.crawl)).length;
  const withPages = blind.filter((s) => s.usable).length;
  const all_known = known.length === incident.confirmed_shops.length;
  const score = {
    of: "blind list only; confirmed shops with at least one page read",
    confirmed_with_pages: withPages,
    found: hit,
    missed: withPages - hit,
    confirmed_without_usable_pages: blind.length - withPages,
    stated_not_affected: all_known ? b.stated_not_affected : 0,
    supplier_seen_across_list: `${seen(b)} of ${b.usable} shops with a page read`,
    precision: all_known && b.stated_not_affected >= 20 ? "see the rules" : "not scored: too few shops are stated not affected",
  };
  const few = withPages < 10 ? ` ${withPages} is too few to say how well this works.` : "";
  const words = published.length === 0
    ? `As of ${day}, none of the evidence used had been published, so no shop could have been listed.`
    : `As of ${day}, the supplier could be seen at ${seen(b)} of the ${b.shops} shops on the blind list${all ? "" : " (at least: shops first seen in a later crawl were not looked up in this one)"}. ` +
      (withPages
        ? `Of the shops confirmed ${asOf === null ? "afterwards" : `by ${asOf}`} that had pages to read, ${hit} of ${withPages} were found using everything published ${day === cutoff ? `before ${cutoff}` : `by ${day}`}.${few}`
        : `No shop on the blind list that was confirmed ${asOf === null ? "afterwards" : `by ${asOf}`} had a page to read, so there is nothing to score.`);
  return {
    query: "rewind" as const,
    reason: `${incident.name}. ${words}${asOf === null ? "" : laterHint(asOf, cutoff)} ${WIDGET_NOTE}`,
    rewind: {
      incident: id,
      name: incident.name,
      supplier: incident.supplier,
      available: true,
      as_of: day,
      ...(asOf !== null && asOf > cutoff && { note: `Evidence stops at the cut-off, ${cutoff}; confirmations published up to ${asOf} are shown.` }),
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

/**
 * The case's links published before the cut-off, each with what its company reported later, or "unknown". With no date
 * (null), every report, notice and update known today is given; with a date, none published after it.
 */
export function linkCase(id: string, found: LinkCase, asOf: string | null, data: Dataset = DATASET) {
  const cutoff = found.cutoff.slice(0, 10);
  const day = asOf === null || asOf > cutoff ? cutoff : asOf;
  const known = (l: Link) => l.status !== "historical" && l.document_date !== null && l.document_date <= day && l.document_date < cutoff;
  const reportedBy = (date: string) => asOf === null || date <= asOf;
  const notice = reportedBy(found.company_reported.date) ? found.company_reported : null;
  const also = notice?.also_listed && reportedBy(notice.also_listed.date) ? notice.also_listed : undefined;
  const updates = (found.company_updates ?? []).filter((u) => reportedBy(u.date));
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
      reported_later: (found.later_reports[l.id] && reportedBy(found.later_reports[l.id]!.date) ? found.later_reports[l.id]! : "unknown") as LaterReport | "unknown",
    };
  };
  const held = data.links.filter((l) => (l.supplier === found.organisation || l.customer === found.organisation) && known(l));
  const relies = held.filter((l) => l.supplier === found.organisation).map(row);
  const sells = held.filter((l) => l.customer === found.organisation).map(row);
  const all = [...relies, ...sells];
  const reported = all.flatMap((r) => (r.reported_later === "unknown" ? [] : [`${r.organisation} (${r.reported_later.reported}, ${r.reported_later.date})`]));
  const unknown = all.filter((r) => r.reported_later === "unknown").map((r) => r.organisation);
  const list = (rows: typeof all) => (rows.length ? `${rows.length} (${rows.map((r) => r.organisation).join(", ")})` : "none");
  const notFound = asOf === null ? "No later report was found" : asOf > cutoff ? `No report published by ${asOf} was found` : null;
  const later = `${reported.length ? ` Reported afterwards: ${reported.join("; ")}.` : ""}${unknown.length && notFound ? ` ${notFound} for ${unknown.join(", ")}: unknown.` : ""}`;
  return {
    query: "rewind" as const,
    reason: `${found.name}. ${found.label} As of ${day}, documents already public recorded these relying on ${found.organisation}: ${list(relies)}; and selling to it: ${list(sells)}.${later}${asOf === null ? "" : laterHint(asOf, cutoff)} No accuracy score.`,
    rewind: {
      incident: id,
      name: found.name,
      available: true,
      label: found.label,
      scored: false,
      not_scored: "The links were collected after the attack, so finding them says nothing about how complete or accurate this method is.",
      as_of: day,
      ...(asOf !== null && asOf > cutoff && { note: `Links are listed as of the cut-off, ${cutoff}; reports published up to ${asOf} are shown.` }),
      cutoff: found.cutoff,
      // It rests on the company's own notice, so it waits for that notice.
      cutoff_basis: notice ? found.cutoff_basis : null,
      relies_on_it: relies,
      sells_to_it: sells,
      disrupted_company_reported: notice && { ...notice, also_listed: also },
      ...(found.company_updates && { disrupted_company_updates: updates }),
      later_reports_checked: found.later_reports_checked,
    },
  };
}
