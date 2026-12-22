// Turns the private first result and the confirmations gathered afterwards into the file the miner serves.
// Only confirmed shops are named. Usage: node tools/rewind/publish.mjs <private folder>
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CRAWLS, CUTOFF } from "./run.mjs";

const ANNOUNCED = { "CC-MAIN-2026-43": "2026-10-21", "CC-MAIN-2026-47": "2026-11-23" };

export function summarise(result, confirmations) {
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
      if (!/^https:\/\//.test(c.url) || !(c.date >= "2026-12-10")) throw new Error("a confirmation needs a link and a date after the cut-off");
      const e = s.evidence ?? null;
      if (e && !(e.captured < CUTOFF && CRAWLS.includes(e.crawl))) throw new Error("evidence from after the cut-off");
      named.push({ shop: s.domain, group, usable: s.pages_read > 0, evidence: e && { crawl: e.crawl, captured: e.captured, url: e.url, host: e.hosts[0] }, confirmation: { by: c.by, url: c.url, date: c.date } });
    }
  }
  return { groups, named: named.sort((a, b) => a.group.localeCompare(b.group) || a.shop.localeCompare(b.shop)) };
}

function main(folder) {
  const raw = readFileSync(join(folder, "first-result.json"));
  const result = JSON.parse(raw);
  if (!result.finished) throw new Error("the run has not finished");
  const confirmations = JSON.parse(readFileSync(join(folder, "confirmations.json"), "utf8"));
  const { groups, named } = summarise(result, confirmations);
  const incident = {
    name: "Yotpo, December 2026",
    supplier: "Yotpo",
    aliases: ["yotpo"],
    cutoff: "2026-12-10T00:00:00Z",
    crawls: [...CRAWLS].reverse().map((id) => ({ id, published: ANNOUNCED[id] })),
    rules: "https://github.com/ace-coderr/osuwon/blob/main/tools/rewind/RULES.md",
    list_sha256: { blind: result.lists.blind.sha256, trial: result.lists.trial.sha256 },
    first_result_sha256: createHash("sha256").update(raw).digest("hex"),
    run_finished: result.finished,
    blind: groups.blind,
    trial: groups.trial,
    confirmed_shops: named,
  };
  const text = `${JSON.stringify({ incidents: { "yotpo-2026-12": incident } }, null, 1)}\n`;
  // Nothing that is not confirmed may be named.
  const allowed = new Set(named.map((s) => s.shop));
  const leaked = [...result.blind, ...result.trial].filter((s) => !allowed.has(s.domain) && text.includes(`"${s.domain}"`));
  if (leaked.length) throw new Error(`${leaked.length} unconfirmed shop(s) would be named`);
  writeFileSync(new URL("../../miners/osuwon-footing/src/rewind.json", import.meta.url), text);
  console.log(JSON.stringify(groups, null, 1));
}

if (process.argv[1]?.endsWith("publish.mjs") && process.argv[2]) main(process.argv[2]);
