// The Rewind page, built from the miner's saved results and cases. Only confirmed shops are in that file, so only they can be named.
const DAY = 86400000;
const long = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const before = (d) => new Date(Date.parse(d) - DAY).toISOString().slice(0, 10);

const slider = (id, first, last) => {
  const range = Math.round((Date.parse(last) - Date.parse(first)) / DAY);
  return `<div data-rewind data-start="${first}" hidden><p><label for="${id}">As of</label> <strong><output for="${id}"></output></strong></p><input id="${id}" class="slider" type="range" min="0" max="${range}" value="${range}" step="1"></div>`;
};

/** What a later reading of the home page and public DNS shows. A supplier not listed is unknown, never "removed". */
function stillNow(r) {
  if (!r) return "Unknown: not read";
  if (r.state === "seen") return r.signal === "html_resource" ? `Home page loads it (${r.strength} evidence)` : r.signal === "html_text" ? `Named in the home page's text (${r.strength} evidence)` : `Seen in public records (${r.strength} evidence)`;
  return r.state === "not seen on the home page" ? "Unknown: not on the home page" : "Unknown: the home page could not be read";
}

/** The scored case: which shops' pages loaded the supplier before the cut-off, against what was confirmed afterwards. */
function scored(id, incident, { esc, link, table, section }, still) {
  const cutoff = incident.cutoff.slice(0, 10);
  const slug = incident.supplier.toLowerCase();
  const first = "2026-10-01";
  const published = Object.fromEntries(incident.crawls.map((c) => [c.id, c.published]));
  const marks = [first, ...incident.crawls.map((c) => c.published).sort()];
  const b = incident.blind;
  const seenAt = (ids, g) => ids.reduce((n, c) => n + (g.seen_by_crawl[c] ?? 0), 0);
  const states = marks.map((from, i) => {
    const to = i + 1 < marks.length ? before(marks[i + 1]) : cutoff;
    const ids = incident.crawls.filter((c) => c.published <= from).map((c) => c.id);
    const words = ids.length === 0
      ? "None of the evidence used here had been published yet, so no shop could have been listed."
      : `${incident.supplier} could be seen on the pages of ${seenAt(ids, b)} of the ${b.shops} shops on the blind list${ids.length === incident.crawls.length ? "." : " (at least: shops first seen in a later crawl were not looked up in this one)."}`;
    return `<div data-window="${from} ${to}"><h3>${long(from)} to ${long(to)}</h3><p>${words}</p></div>`;
  }).join("");
  const rows = incident.confirmed_shops.map((s) => {
    const e = s.evidence;
    const day = e && published[e.crawl];
    const shown = !s.usable ? "No page captured before the cut-off"
      : !e ? "Not seen on the pages read (missed)"
        : `<span data-before="${day}" hidden>Not published yet</span><span data-since="${day}">${link(e.url, "Page")} captured ${long(`${e.captured.slice(0, 4)}-${e.captured.slice(4, 6)}-${e.captured.slice(6, 8)}`)}, loading <code>${esc(e.host)}</code></span>`;
    return [esc(s.shop), s.group === "trial" ? "Trial, not blind" : "Blind", shown, `${link(s.confirmation.url, esc(s.confirmation.by))}, ${s.confirmation.date ? `${s.confirmation.date_is === "updated" ? "updated " : ""}${long(s.confirmation.date)}` : `page undated, read ${long(s.confirmation.read)}`}`, esc(stillNow(still?.shops[id]?.[s.shop]))];
  });
  const seen = Object.values(b.seen_by_crawl).reduce((n, x) => n + x, 0);
  const t = incident.trial;
  const trialSeen = Object.values(t.seen_by_crawl).reduce((n, x) => n + x, 0);
  return `<div data-case id="${slug}">
${section(`${esc(incident.name)}: scored`, `<p>Which shops' pages loaded ${esc(incident.supplier)} before its incident was announced, using only what was published then. The shop list and the rules were fixed before the run.</p>${slider(`asof-${slug}`, first, cutoff)}${states}<p class="note">The cut-off is ${long(cutoff)}. Evidence is pages in ${link("https://commoncrawl.org/", "Common Crawl")}, counted from the day each crawl was published. A supplier's widget on a page shows that the shop used the supplier then, not that the shop was breached.</p>`)}
${section("Score", `${table(["Blind list", "Shops"], [
    ["On the list", b.shops], ["With at least one page read", b.usable], [`${esc(incident.supplier)} seen on a page`, seen],
    ["Seen but not confirmed: unknown", seen - b.found], ["Confirmed affected afterwards", b.confirmed], ["Of those, found", b.found], ["Of those, missed", b.missed], ["Of those, no usable page", b.no_usable_pages], ["Stated not affected", b.stated_not_affected],
  ], { cls: "nums count" })}<p>${b.found + b.missed ? `Of the ${b.found + b.missed} confirmed shops with pages to read, ${b.found} ${b.found === 1 ? "was" : "were"} found.` : "No confirmed shop on the blind list had a page to read, so there is nothing to score."}${b.found + b.missed && b.found + b.missed < 10 ? ` <strong>${b.found + b.missed} is too few to say how well this works.</strong>` : ""} Unknown shops are not counted as right or wrong.${b.stated_not_affected >= 20 ? "" : " No precision score is given: too few shops are stated not affected."}</p><p class="note">The trial list of ${t.shops} shops had been looked at before the rules were fixed, so it is not blind and not in the score: ${trialSeen} showed ${esc(incident.supplier)}, ${t.confirmed} were confirmed, of which ${t.found} were found.</p>`, `${slug}-score`)}
${section("Shops confirmed afterwards", `<details class="more"><summary>${rows.length ? `Show the ${rows.length} confirmed shop${rows.length === 1 ? "" : "s"} and what could be seen` : "Show what is known"}</summary>${rows.length ? table(["Shop", "List", "What could be seen", "Confirmed later", "Still there now"], rows) : "<p>No shop on either list has been confirmed by a public source.</p>"}${rows.length && still ? `<p class="note">“Still there now” was read on ${long(still.read)} by the ${link(`${still.url}${incident.confirmed_shops[0].shop}`, "Truvian lookup")} of MrNetwork, from each shop's home page and public DNS. It is not part of the score above. A review widget often loads only on product pages, so unknown does not mean removed.</p>` : ""}<p class="note">Only confirmed shops are named. The ${b.shops + t.shops - rows.length} others on the two lists are not: using a supplier is not being breached.</p></details>`)}
${section("How to check it", `<details class="more"><summary>Show the rules, the failed lookups and the hashes</summary><ul class="plain"><li>${link(incident.rules, "Rules, committed before the run")}</li><li>Crawl lookups that failed during the run: ${b.lookup_failures ?? 0} on the blind list, ${t.lookup_failures ?? 0} on the trial list. A shop could have been missed because of one.</li><li>SHA-256 of the blind list<code class="hash">${incident.list_sha256.blind}</code></li><li>SHA-256 of the first result<code class="hash">${incident.first_result_sha256}</code></li><li>Ask the miner<code class="hash">/footing?incident=${id}&amp;as_of=${cutoff}</code></li></ul></details>`)}
</div>`;
}

/** A change with its sign, to two places. */
const signed = (n, unit) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(2)}${unit}`;

/** The unscored case: recorded links published before the attack, and what each company reported afterwards. */
function linked(id, found, result, { esc, link, table, section }, price) {
  const cutoff = found.cutoff.slice(0, 10);
  const rows = [...result.relies_on_it, ...result.sells_to_it];
  const first = "2025-01-01";
  const last = before(cutoff);
  const cells = rows.map((r) => {
    const later = r.reported_later === "unknown" ? "Unknown: no later report found"
      : `${r.reported_later.quotes.map((q) => `“${esc(q)}”`).join(" ")} ${link(r.reported_later.url, esc(r.reported_later.by))}, ${long(r.reported_later.date)}`;
    const show = (inner) => `<span data-before="${r.document_date}" hidden>Not published yet</span><span data-since="${r.document_date}">${inner}</span>`;
    return [esc(r.reads), show(esc(r.supplies)), show(`${link(r.source_url, long(r.document_date))}: “${esc(r.quote)}”`), later];
  });
  const c = result.disrupted_company_reported;
  return `<div data-case id="woolworths">
${section(`${esc(found.name)}: not scored`, `<p><strong>${esc(found.label)}</strong></p><p>Recorded links whose documents were public before the attack, and what each company reported afterwards. No accuracy score is given.</p>${slider("asof-woolworths", first, last)}${table(["Link", "What is supplied", "Published before", "Reported afterwards"], cells, { cls: "answers" })}<p class="note">${esc(found.cutoff_basis)} A link does not show that a disruption reaches the other side.</p><p>${link("../map/?company=Woolworths", "See Woolworths on the supplier map")}. The map shows the links held today, not only those published before the attack.</p>`)}
${price ? section("Share price, as context", `<p>Daily closes from ${long(price.notice.date)}, the date of ${link(price.notice.url, "Woolworths’ first notice to the ASX")}, as answered by MrNetwork's ${link(price.miner.url, esc(price.miner.name))} miner (Telegraph ${price.miner.registration}). Change is counted from the close of ${long(price.answer.base.date)}, A$${price.answer.base.close_aud.toFixed(2)}.</p>${table(["Date", "Close", "Change", "ASX 200", "Against the ASX 200"], price.answer.days.map((d) => [long(d.date), `A$${d.close_aud.toFixed(2)}`, signed(d.change_pct, "%"), signed(d.index_pct, "%"), signed(d.against_index, " points")]), { cls: "answers" })}<p><strong>A price move does not prove a cause.</strong> Other news on the same days can move a share too.</p><p class="note">We could not confirm the time of day of the notice, so the close of ${long(price.notice.date)} may have come before it was public. The 20th trading day had not been reached when asked, on ${long(price.call.asked_at.slice(0, 10))}. Closes are from ${esc(price.answer.sources.join(" and "))}, which the miner found in agreement. Paid ${price.call.cost_usdc} test USDC in epoch ${price.call.epoch}. Receipt<code class="hash">${price.call.receipt_hash}</code></p>`) : ""}
${section("Sales and earnings, kept apart", `<p><strong>Sales, reported by ${esc(c.by)}:</strong> “${esc(c.quote)}” ${link(c.url, "Announcement")}, ${long(c.date)}.${c.also_listed ? ` MrNetwork's Truvian Filings (Telegraph miner 6479) also lists a Woolworths announcement of that date, titled “${esc(c.also_listed.title)}” (read ${long(c.also_listed.read)}). That confirms ${esc(c.also_listed.confirms)}.` : ""}</p><p><strong>Earnings, estimated by Inghams:</strong> the quotation is in the table above. The two are different measures, from different companies, and are not added or compared.</p><p class="note">Ask the miner<code class="hash">/footing?incident=${id}</code></p>`)}
</div>`;
}

/** The blind tests taken together, with each miss named. Trial lists are not in it. */
function together(incidents, { esc, section }) {
  const found = incidents.reduce((n, [, i]) => n + i.blind.found, 0);
  const confirmed = incidents.reduce((n, [, i]) => n + i.blind.found + i.blind.missed, 0);
  if (!confirmed) return "";
  const misses = incidents.flatMap(([, i]) => i.confirmed_shops.filter((s) => s.group === "blind" && s.usable && !s.evidence).map((s) => `<li><strong>Missed: ${esc(s.shop)}</strong> (${esc(i.supplier)}).${s.why_missed ? ` ${esc(s.why_missed)}` : ""}</li>`));
  return section("The blind tests together", `<p><strong>${found} of ${confirmed} confirmed shops found across ${incidents.length === 2 ? "two" : incidents.length} incidents${confirmed < 10 ? "; still too few to judge" : ""}.</strong></p>${misses.length ? `<ul class="plain">${misses.join("")}</ul>` : ""}`, "together");
}

export function rewindPage({ incidents, cases, still, price }, helpers) {
  const { head, link } = helpers;
  return {
    title: "Rewind: what could have been seen before an incident",
    description: "Past incidents at suppliers: what public evidence showed beforehand, what was reported afterwards, and a score only where the test was blind.",
    script: "rewind.js",
    body: `${head("Rewind", "Go back to before an incident, list who relied on the affected company using only what was public then, and compare that with what was reported afterwards.")}
${together(incidents, helpers)}
<div data-pagetabs><nav class="wrap onpage" aria-label="Incidents">${incidents.map(([, i]) => `<a href="#${i.supplier.toLowerCase()}">${helpers.esc(i.supplier)}, scored</a>`).join("")}<a href="#woolworths">Woolworths, not scored</a></nav>
${incidents.map(([id, incident]) => scored(id, incident, helpers, still)).join("\n")}
${cases.map(([id, found, result]) => linked(id, found, result, helpers, price)).join("\n")}</div>`,
  };
}
