// Builds docs/cascade-pack.json and docs/cascade-pack.md from the data the Footing miner serves (links.json, cases.json,
// rewind.json). audit.json says what was read to check each claim; a source that is not in it stops the build.
// Usage: node tools/cascade/build-pack.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const root = new URL("../../", import.meta.url);
const read = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
const SRC = "miners/osuwon-footing/src";
const BLOB = "https://github.com/ace-coderr/osuwon/blob/main";
export const RAW_PACK = "https://raw.githubusercontent.com/ace-coderr/osuwon/main/docs/cascade-pack.json";
const WOOLWORTHS = "woolworths-2026-12";

export const inputs = () => ({
  links: read(`${SRC}/links.json`),
  cases: read(`${SRC}/cases.json`),
  rewind: read(`${SRC}/rewind.json`),
  audit: read("tools/cascade/audit.json"),
});

const later = (a, b) => (!b || a > b ? a : b);

export function build({ links, cases, rewind, audit }) {
  const checked = audit.checked;
  const source = (url) => {
    const found = audit.sources[url];
    if (!found) throw new Error(`not audited: ${url}`);
    return found;
  };
  /** The day a source can be replayed from: never earlier than the last change seen on it. */
  const dated = (url, recorded) => {
    const { published, basis, first_published } = source(url);
    return { published: later(published, recorded), date_basis: basis, ...(first_published && { first_published }) };
  };
  const records = [];
  const add = (r) => records.push(r);

  const found = cases[WOOLWORTHS];
  const org = found.organisation;
  const cutoff = found.cutoff.slice(0, 10);
  const direct = links.links.filter((l) => (l.customer === org || l.supplier === org) && l.document_date && l.document_date < cutoff);
  for (const l of direct) {
    const sells = l.customer === org;
    const other = sells ? l.supplier : l.customer;
    const base = { incident: WOOLWORTHS, order: 1, organisation: other, relation: `${sells ? "sells to" : "relies on"} ${org}` };
    add({
      id: `${WOOLWORTHS}:link:${l.id}`, ...base, kind: "link",
      claim: audit.wording[`link:${l.id}`] ?? `${other} ${sells ? "sells to" : "relies on"} ${org}: ${l.supplies}.`,
      claim_type: "fact", quote: l.quote, source_type: l.source_type, source_url: l.url, ...dated(l.url, l.document_date), checked,
    });
    const report = found.later_reports[l.id];
    if (report) {
      report.quotes.forEach((quote, i) => {
        const id = `report:${l.id}:${i + 1}`;
        const said = audit.wording[id];
        if (!said) throw new Error(`no wording for ${id}`);
        add({ id: `${WOOLWORTHS}:${id}`, ...base, kind: "report", ...said, quote, source_url: report.url, ...dated(report.url, report.date), checked });
      });
    } else {
      add({
        id: `${WOOLWORTHS}:no-report:${l.id}`, ...base, kind: "no_report",
        claim: `No report of an effect on ${other} was found in our search of ${audit.no_report_searched}. Effect unknown.`,
        claim_type: "unknown", source_url: `${BLOB}/${SRC}/cases.json`, published: audit.no_report_searched,
        date_basis: "the day of the search", checked: audit.no_report_searched,
      });
    }
  }
  // Suppliers of those suppliers, two and three steps up. Each says only that one sells to another: no report
  // about them was searched for, so they carry no effect and no "not found" record.
  let level = new Map(direct.filter((l) => l.customer === org && l.status !== "historical").map((l) => [l.supplier, [org]]));
  const reached = new Set([org, ...level.keys()]);
  for (const order of [2, 3]) {
    const next = new Map();
    for (const l of links.links) {
      const through = level.get(l.customer);
      if (!through || reached.has(l.supplier) || l.status === "historical" || !l.document_date || l.document_date >= cutoff) continue;
      reached.add(l.supplier);
      next.set(l.supplier, [l.customer, ...through]);
      add({
        id: `${WOOLWORTHS}:link:${l.id}`, incident: WOOLWORTHS, order, organisation: l.supplier, relation: `sells to ${l.customer}`,
        through: [l.customer, ...through.slice(0, -1)], kind: "link", claim: `${l.supplier} sells to ${l.customer}: ${l.supplies}.`,
        claim_type: "fact", quote: l.quote, source_type: l.source_type, source_url: l.url, ...dated(l.url, l.document_date), checked,
      });
    }
    level = next;
  }
  const own = found.company_reported;
  // Later notices from the organisation itself: each sentence is its own dated statement.
  const updates = (found.company_updates ?? []).flatMap((u) => u.quotes.map((quote, i) => {
    const key = `statement:${u.date}:${i + 1}`;
    const said = audit.wording[key];
    if (!said) throw new Error(`no wording for ${key}`);
    return { id: `${WOOLWORTHS}:${key}`, organisation: org, ...said, quote, source_url: u.url, ...dated(u.url, u.date), checked };
  }));
  const incidents = [{
    id: WOOLWORTHS, name: found.name, organisation: org, cutoff: found.cutoff, cutoff_basis: found.cutoff_basis, label: found.label,
    statements: [{
      id: `${WOOLWORTHS}:statement:sales`, organisation: org, ...audit.wording["statement:sales"], quote: own.quote,
      source_url: own.url, ...dated(own.url, own.date), checked,
    }, ...updates],
  }];

  for (const [id, incident] of Object.entries(rewind.incidents)) {
    const { supplier } = incident;
    const run = incident.run_finished.slice(0, 10);
    for (const s of incident.confirmed_shops) {
      const base = { incident: id, order: 1, organisation: s.shop, relation: `relies on ${supplier}`, list: s.group };
      const e = s.evidence;
      if (e) {
        const key = `${s.shop}|${e.crawl}|${e.captured}`;
        const warc = audit.captures[key];
        if (!warc) throw new Error(`capture not audited: ${key}`);
        const day = `${e.captured.slice(0, 4)}-${e.captured.slice(4, 6)}-${e.captured.slice(6, 8)}`;
        add({
          id: `${id}:evidence:${s.shop}`, ...base, kind: "evidence",
          claim: `A page of ${s.shop} saved by Common Crawl on ${day} loads from ${e.host} (${supplier}).`,
          claim_type: "fact", source_url: `https://data.commoncrawl.org/${warc.file}`,
          archive: { crawl: e.crawl, captured: e.captured, page_url: e.url, host: e.host, offset: warc.offset, length: warc.length },
          published: incident.crawls.find((c) => c.id === e.crawl).published, date_basis: "the day the crawl holding the page was published", checked,
        });
      } else {
        add({
          id: `${id}:miss:${s.shop}`, ...base, kind: "miss",
          claim: s.usable
            ? `Our run found no ${supplier} host in the pages of ${s.shop} it read from before the cut-off: a miss.`
            : `Our run could read no page of ${s.shop} from before the cut-off, so it could not look.`,
          claim_type: "unknown", ...(s.why_missed && { note: s.why_missed }),
          source_url: `${BLOB}/${SRC}/rewind.json`, published: run, date_basis: "the day the run finished", checked: run,
        });
      }
      const c = s.confirmation;
      const own_notice = c.by === "The shop's own notice";
      add({
        id: `${id}:confirmation:${s.shop}`, ...base, kind: "confirmation",
        claim: audit.wording[`confirmation:${s.shop}`] ?? (own_notice
          ? `${s.shop}'s own notice says customer information was involved in the ${supplier} incident.`
          : `${c.by} listed ${s.shop} among retailers affected by the ${supplier} incident.`),
        claim_type: "fact", confirmed_by: own_notice ? "the shop" : c.by, source_url: c.url, ...dated(c.url, c.date ?? c.read), checked,
      });
    }
    const score = (g) => ({ confirmed: g.confirmed, found: g.found, missed: g.missed, no_usable_pages: g.no_usable_pages });
    incidents.push({
      id, name: incident.name, organisation: supplier, cutoff: incident.cutoff,
      label: "Shops are listed only because they were confirmed afterwards. Only the blind list is scored; it is too small to say how well the method works.",
      rules: incident.rules, run_finished: incident.run_finished, score: { blind: score(incident.blind), trial_not_blind: score(incident.trial) },
      statements: [],
    });
  }

  const count = (key) => records.reduce((out, r) => ({ ...out, [r[key]]: (out[r[key]] ?? 0) + 1 }), {});
  return {
    pack: "osuwon-cascade-pack",
    checked,
    built_from: [`${SRC}/links.json`, `${SRC}/cases.json`, `${SRC}/rewind.json`, "tools/cascade/audit.json"],
    licence: {
      our_wording: "MIT (see LICENSE in the repository)",
      sources: "Quotations and linked pages keep their owners' terms. Common Crawl records are used under Common Crawl's terms of use.",
    },
    fields: {
      order: "Links away from the organisation the incident happened to: 1 is direct; 2 and 3 are suppliers of suppliers, held for Woolworths only, with through naming the organisations between. An order 2 or 3 record says only that one sells to another: nothing says the attack reached it.",
      claim_type: "fact: the source states it. estimate: the source gives an approximate or forecast figure. unknown: no source says.",
      published: "The day the claim can be replayed from: the latest publication or update date seen on the source.",
      replay: "For a date D, use only records and incident statements with published <= D. Incident names, cut-offs, labels and scores are written with hindsight; do not feed them into a replay.",
    },
    identifiers: Object.fromEntries(Object.entries(links.lei ?? {}).map(([name, v]) => [name, { lei: v.code, legal_name: v.legal_name, registration: v.registration }])),
    counts: { records: records.length, statements: incidents.reduce((n, i) => n + i.statements.length, 0), incidents: incidents.length, by_incident: count("incident"), by_kind: count("kind"), by_claim_type: count("claim_type") },
    incidents,
    records,
    // Every link held, for any incident: not part of the records above.
    links: links.links.map((l) => ({
      id: l.id, supplier: l.supplier, customer: l.customer, supplies: l.supplies, status: l.status, published: l.document_date,
      source_type: l.source_type, source_url: l.url, quote: l.quote, checked: l.checked,
    })),
  };
}

export function page(pack) {
  const woolworths = pack.records.filter((r) => r.incident === WOOLWORTHS);
  const [money, ...updates] = pack.incidents[0].statements;
  const link = (text, url) => `[${text}](${url.replaceAll(" ", "%20")})`;
  const further = woolworths.filter((r) => r.kind === "link" && r.order > 1)
    .map((l) => `| ${l.order} | ${l.organisation} | ${[l.relation, ...l.through.slice(1).map((n) => `which sells to ${n}`), "which sells to Woolworths Group"].join(", ")} | ${link(l.published, l.source_url)} |`);
  const cell = (text) => String(text).replaceAll("|", "/");
  const all = pack.links.map((l) => `| ${l.supplier} | ${l.customer} | ${cell(l.supplies)} | ${l.status} | ${link(l.published ?? "undated", l.source_url)} |`);
  const rows = woolworths.filter((r) => r.kind === "link" && r.order === 1).map((l) => {
    const after = woolworths.filter((r) => r.organisation === l.organisation && r.kind !== "link");
    const said = after.map((r) => (r.kind === "no_report" ? "effect unknown" : `${r.measure}: ${link(r.published, r.source_url)}`)).join("; ");
    return `| ${l.organisation} | ${l.relation} | ${link(l.published, l.source_url)} | ${said} |`;
  });
  const shops = pack.incidents.slice(1).map((i) => {
    const mine = pack.records.filter((r) => r.incident === i.id);
    const n = (kind) => mine.filter((r) => r.kind === kind).length;
    const { blind, trial_not_blind: trial } = i.score;
    const misses = mine.filter((r) => r.kind === "miss").map((r) => `${r.organisation}${r.claim.includes("could read no page") ? " (no page to read)" : ""}`);
    return `## ${i.name}

${n("confirmation")} confirmed shops, ${n("evidence")} with an archived page from before the cut-off.

| List | Confirmed | Found | Missed | No page to read |
|---|---|---|---|---|
| blind | ${blind.confirmed} | ${blind.found} | ${blind.missed} | ${blind.no_usable_pages} |
| trial (not blind) | ${trial.confirmed} | ${trial.found} | ${trial.missed} | ${trial.no_usable_pages} |

Without an archived page: ${misses.join(", ")}.`;
  });
  return `# Cascade case pack

Three incidents, each claim with its source and the date it can be replayed from, for any app builder to use. Checked against the sources on ${pack.checked}. Built by \`tools/cascade/build-pack.mjs\`; do not edit by hand.

Raw JSON: ${RAW_PACK}

${pack.counts.records} records and ${pack.counts.statements} incident statements. Records: ${Object.entries(pack.counts.by_kind).map(([k, v]) => `${v} ${k.replace("_", " ")}`).join(", ")}.

## Using it

- Each record has \`id\`, \`incident\`, \`order\`, \`organisation\`, \`relation\`, \`claim\`, \`claim_type\`, \`published\`, \`source_url\` and \`checked\`.
- **Order.** ${pack.fields.order}
- **Claim type.** ${pack.fields.claim_type}
- **Replay.** ${pack.fields.replay} \`published\` is ${pack.fields.published.replace("The day", "the day")}
- A shop's archived page shows it used the supplier when the page was saved, not that it was breached. The shop lists hold only shops confirmed afterwards, so this pack cannot be used to score a detector.

## Woolworths, December 2026

Not blind: the links were collected after the attack, from documents published before it.

Woolworths' own figure is for **sales** (an estimate): ${money.claim} ${link("Announcement", money.source_url)}, ${money.published}.

${updates.length ? `Its ${link("notice of " + updates[0].published, updates[0].source_url)} gives no sales or earnings figure. It says:

${updates.map((u) => `- ${u.claim}`).join("\n")}

` : ""}| Organisation | Link | Document before the attack | Reported afterwards |
|---|---|---|---|
${rows.join("\n")}

Sales, earnings and "no material financial impact" are different measures; do not add or compare them.

### Further up the chain

Suppliers of Woolworths' suppliers, from documents published before the attack. Each step says only that one sells to another; no source says the attack reached any of them.

| Step | Organisation | Chain | Document |
|---|---|---|---|
${further.join("\n")}

${shops.join("\n\n")}

## Every link held

All ${pack.links.length} supplier and customer links the Footing miner serves, for use outside these three incidents. The quote behind each is in the JSON.

| Supplier | Customer | What is supplied | Status | Document |
|---|---|---|---|---|
${all.join("\n")}

## Limits

The link list is far from complete: a missing link does not mean no dependency, and a link does not show that a disruption passes along it. "No report found" means our search found none, not that there was no effect. A miss is our run's own result and was not run again. A page can change after it was read.

## Licence

Our own wording is MIT ([LICENSE](../LICENSE)). ${pack.licence.sources}
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const pack = build(inputs());
  writeFileSync(new URL("docs/cascade-pack.json", root), `${JSON.stringify(pack, null, 1)}\n`);
  writeFileSync(new URL("docs/cascade-pack.md", root), page(pack));
  console.log(JSON.stringify(pack.counts));
}
