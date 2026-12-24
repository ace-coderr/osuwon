// Turns the private first result and the confirmations gathered afterwards into the file the miner serves.
// Only confirmed shops are named. Usage: node tools/rewind/publish.mjs <private folder> [case]. Other cases already in the file
// are kept as they are.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CRAWLS, INCIDENTS } from "./run.mjs";

const CASES = {
  "yotpo-2026-12": { name: "Yotpo, December 2026", supplier: "Yotpo", aliases: ["yotpo"], rules: "RULES.md" },
  "bazaarvoice-2026-11": {
    name: "Bazaarvoice, November 2026", supplier: "Bazaarvoice", aliases: ["bazaarvoice"], rules: "RULES-bazaarvoice.md",
    // Looked at after the score, on the pages already read; neither the rule nor the score was changed for it.
    why_missed: { "noelleeming.co.nz": "Common Crawl held no product page of this shop before the cut-off: its 26 captures were category and other pages, and none of the ten read mentions Bazaarvoice. A widget added by the shop's tag manager would not show in a saved page." },
  },
};
const iso = (stamp) => `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}T00:00:00Z`;

const ANNOUNCED = { "CC-MAIN-2026-43": "2026-10-21", "CC-MAIN-2026-47": "2026-11-23" };

export function summarise(result, confirmations, stamp = INCIDENTS["yotpo-2026-12"].cutoff) {
  const after = iso(stamp).slice(0, 10);
  const stateOf = new Map(confirmations.map((c) => [c.domain, c]));
  const unknown = confirmations.filter((c) => ![...result.blind, ...result.trial].some((s) => s.domain === c.domain));
  if (unknown.length) throw new Error(`${unknown.length} confirmation(s) are for a shop on neither list`);
  const named = [];
  const groups = {};
  for (const group of ["blind", "trial"]) {
    const shops = result[group];
    const usable = shops.filter((s) => s.pages_read > 0);
    const seen_by_crawl = Object.fromEntries(CRAWLS.map((c) => [c, usable.filter((s) => s.evidence?.crawl === c).length]));
    const confirmed = shops.filter((s) => stateOf.get(s.domain)?.state === "confirmed");
    groups[group] = {
      shops: shops.length,
      usable: usable.length,
      seen_by_crawl,
      lookup_failures: shops.reduce((n, s) => n + (s.crawls ?? []).filter((c) => c.error).length, 0),
      confirmed: confirmed.length,
      found: confirmed.filter((s) => s.detected).length,
      missed: confirmed.filter((s) => s.pages_read > 0 && !s.detected).length,
      no_usable_pages: confirmed.filter((s) => s.pages_read === 0).length,
      stated_not_affected: shops.filter((s) => stateOf.get(s.domain)?.state === "not_affected").length,
    };
    for (const s of confirmed) {
      const c = stateOf.get(s.domain);
      // A page that shows no date keeps none: the day it was read stands in for the check, and is shown as that.
      if (!/^https:\/\//.test(c.url) || !((c.date ?? c.read) >= after)) throw new Error("a confirmation needs a link and a date after the cut-off");
      const e = s.evidence ?? null;
      if (e && !(e.captured < stamp && CRAWLS.includes(e.crawl))) throw new Error("evidence from after the cut-off");
      named.push({ shop: s.domain, group, usable: s.pages_read > 0, evidence: e && { crawl: e.crawl, captured: e.captured, url: e.url, host: e.hosts[0] }, confirmation: { by: c.by, url: c.url, date: c.date, ...(c.date_is && { date_is: c.date_is }), ...(c.read && { read: c.read }), ...(c.note && { note: c.note }) } });
    }
  }
  return { groups, named: named.sort((a, b) => a.group.localeCompare(b.group) || a.shop.localeCompare(b.shop)) };
}

function main(folder, id = "yotpo-2026-12") {
  const about = CASES[id];
  if (!about) throw new Error(`unknown case ${id}`);
  const raw = readFileSync(join(folder, "first-result.json"));
  const result = JSON.parse(raw);
  if (!result.finished) throw new Error("the run has not finished");
  const confirmations = JSON.parse(readFileSync(join(folder, "confirmations.json"), "utf8"));
  if (result.cutoff !== INCIDENTS[id].cutoff) throw new Error("this folder holds a run of another case");
  const { groups, named } = summarise(result, confirmations, result.cutoff);
  const incident = {
    name: about.name,
    supplier: about.supplier,
    aliases: about.aliases,
    cutoff: iso(result.cutoff),
    crawls: [...CRAWLS].reverse().map((id) => ({ id, published: ANNOUNCED[id] })),
    rules: `https://github.com/ace-coderr/osuwon/blob/main/tools/rewind/${about.rules}`,
    list_sha256: { blind: result.lists.blind.sha256, trial: result.lists.trial.sha256 },
    first_result_sha256: createHash("sha256").update(raw).digest("hex"),
    run_finished: result.finished,
    blind: groups.blind,
    trial: groups.trial,
    confirmed_shops: named.map((s) => (about.why_missed?.[s.shop] ? { ...s, why_missed: about.why_missed[s.shop] } : s)),
  };
  const file = new URL("../../miners/osuwon-footing/src/rewind.json", import.meta.url);
  const kept = JSON.parse(readFileSync(file, "utf8")).incidents;
  const text = `${JSON.stringify({ incidents: { ...kept, [id]: incident } }, null, 1)}\n`;
  // Nothing that is not confirmed may be named.
  const allowed = new Set(named.map((s) => s.shop));
  const mine = JSON.stringify(incident);
  const leaked = [...result.blind, ...result.trial].filter((s) => !allowed.has(s.domain) && mine.includes(`"${s.domain}"`));
  if (leaked.length) throw new Error(`${leaked.length} unconfirmed shop(s) would be named`);
  writeFileSync(file, text);
  console.log(JSON.stringify(groups, null, 1));
}

if (process.argv[1]?.endsWith("publish.mjs") && process.argv[2]) main(process.argv[2], process.argv[3]);
