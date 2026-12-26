// The console: asks the miners that use no model, shows recorded receipts of the others, and recomputes each receipt's hash.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ticket = $("[data-ticket]"), empty = $("[data-empty]");
  let recorded = null;
  const { el, weigher } = window.Receipt;
  const receipt = weigher(ticket);

  const list = (title, items) => { if (!items.length) return []; const u = el("ul"); u.append(...items.map((t) => { const li = el("li"); li.append(...[].concat(t)); return li; })); return [el("h3", title), u]; };

  const HEAD = {
    threat: (r) => [r.malicious ? "Reported as malicious" : "Not reported as malicious", r.reason],
    url: (r) => [r.safe ? "No check flagged this link" : "Unsafe", r.reason],
    cve: (r) => [r.cvss_score == null ? "No published score" : `${r.cvss_score} ${r.severity || ""}`, r.cvss_score == null ? r.description : `CVSS ${r.cvss_version}, set by ${r.score_source}. ${r.note || ""}`],
    covenant: (r) => [r.verdict, r.summary],
    extract: () => ["Fields found", ""],
    classify: (r) => [r.category, `${r.reason} Confidence ${r.confidence}.`],
    cert: (r) => [r.certificate_valid ? "Certificate is valid" : "Certificate is not valid", r.reason],
    krona: (r) => [`1 US dollar = ${r.rate} Swedish kronor`, r.reason],
    registry: (r) => [r.found ? `${r.legal_name}${r.active === false ? " is not active" : r.active ? " is active" : ""}` : r.ambiguous ? "More than one company" : "No company of that name", r.reason],
    almanac: (r) => [r.temperature_c == null ? "No temperature" : `${r.temperature_c} °C`, r.reason],
    citation: (r) => [r.found ? `${r.dois.length} paper${r.dois.length === 1 ? "" : "s"}` : "Nothing found", r.brief],
    mailguard: (r) => [r.lookup_ok ? "The lookup succeeded" : "The lookup found no such domain", r.reason],
    storm: (r) => [r.risk_score == null ? "No score" : `${r.risk_level}: ${r.risk_score} of 1`, r.answer],
    forecast: (r) => [r.temp_max_c == null ? "No forecast" : `${r.temp_max_c} °C to ${r.temp_min_c} °C`, r.answer],
    screening: (r) => [r.matched ? "Exact list match" : "No exact match", r.answer],
    unemployment: (r) => [r.rate_pct == null ? "No figure" : `${r.rate_pct}% in ${r.year_used}`, r.answer],
    filings: (r) => [r.filing_count == null ? "No count" : `${r.filing_count} filings`, r.answer],
    footing: (r) => [{ record: r.has_record ? "The record exists" : "No such record", footing: "Providers seen", provider: "Who depends on it", outage: "Simulated outage", impact: r.recognised ? "Who sells to it and who relies on it" : "Not in the list" }[r.query], r.reason],
  };
  const mapLink = (name) => { const p = el("p"), a = el("a", `See ${name} on the supplier map`); a.href = `/osuwon/map/?company=${encodeURIComponent(name)}`; p.append(a); return p; };
  const BODY = {
    threat: (r) => list("What each source said", r.evidence.map((e) => `${e.source}: ${e.checked ? e.detail : "not checked"}`)),
    url: (r) => list("Checks", r.checks.map((c) => `${c.check}: ${c.ran ? c.detail : "did not run"}`)),
    cve: (r) => [el("p", r.cvss_score == null ? "" : r.description)],
    covenant: (r) => [...list("Obligations", r.obligations), ...list("Clauses", r.clauses)],
    extract: (r) => list("Fields", Object.entries(r.fields).map(([k, v]) => `${k}: ${v ?? "not in the document"}`)),
    classify: () => [],
    cert: (r) => {
      const c = r.certificate;
      const facts = c ? [`Issued by ${c.issuer_organisation || c.issuer || "an unnamed issuer"}`, `Valid from ${c.not_before.slice(0, 10)} to ${c.not_after.slice(0, 10)}`, `Days to expiry: ${c.days_to_expiry}`, `Names: ${c.names.slice(0, 5).join(", ")}${c.names_total > 5 ? ` and ${c.names_total - 5} more` : ""}`] : [`Not read: ${r.certificate_note}`];
      return [...list("Certificate", facts), ...list("Checks", r.checks.map((k) => `${k.check}: ${k.detail}`))];
    },
    footing: (r) => [
      ...(r.query === "impact" && r.recognised ? [mapLink(r.name)] : []),
      ...list("Similar names, not assumed to be the same", r.query === "impact" ? r.similar_names : []),
      ...list("By domain", (r.organisations || []).map((o) => `${o.domain}: ${o.services ? o.services.map((s) => `${s.service}${s.hostname && s.hostname !== o.domain ? ` at ${s.hostname}` : ""} ${s.exposure}`).join(", ")
        : ([...new Set(r.map.links.filter((l) => l.from === `org:${o.domain}`).map((l) => r.map.nodes.find((n) => n.id === l.to)?.name))].join(", ") || "no known provider seen")}`)),
      ...list("Shared by more than one", (r.shared || []).map((s) => `${s.provider}: ${s.domains.join(", ")} (${s.strength})`)),
      ...list("Relies on it", (r.relies_on_it || []).map((d) => `Step ${d.order}: ${d.path[d.path.length - 1].reads} (${d.supplies}). Effect ${d.effect}.`)),
      ...list("Sells to it", (r.sells_to_it || []).map((d) => `Step ${d.order}: ${d.path[d.path.length - 1].reads} (${d.supplies}). Effect ${d.effect}.`)),
      ...list("Records", (r.records || []).map(String)),
    ],
    registry: (r) => [
      ...list("Record", r.found ? [`LEI ${r.registration_id}`, `Register number: ${r.registry_number || "not stated"}`, `Jurisdiction: ${r.jurisdiction || "not stated"}`, `Registered address: ${r.registered_address || "not stated"}`] : []),
      ...list("Candidates", r.candidates.map((c) => `${c.legal_name}, ${c.jurisdiction || "?"}, LEI ${c.registration_id}`)),
    ],
    almanac: (r) => list("Other places of that name", r.other_places.map((p) => [p.name, p.region, p.country].filter(Boolean).join(", "))),
    citation: (r) => list("Papers", r.papers.map((p) => `${p.retracted ? "RETRACTED. " : ""}${p.title} (${p.year || "no year"}), doi:${p.doi}${p.label ? ` [${p.label}]` : ""}`)),
    storm: (r) => [...list("Parts of the score", Object.entries(r.components || {}).map(([k, v]) => `${k.replace(/_/g, " ")}: ${v ?? "not given"}`)), ...list("Official alerts", (r.official_alerts || []).map((a) => `${a.event} (${a.severity})`))],
    forecast: (r) => list("Forecast", r.temp_max_c == null ? [] : [`Window: ${r.when}`, `Sky: ${r.condition}`, `Precipitation: ${r.precipitation_mm} mm`, `Chance of precipitation: ${r.precipitation_probability_pct == null ? "not given" : `${r.precipitation_probability_pct}%`}`]),
    screening: (r) => list("Entries", r.matches.map((m) => `${m.match}: ${m.name}, ${m.list} entry ${m.entry}, list of ${m.list_date} (${m.why})`)),
    unemployment: () => [],
    filings: (r) => list("Filings, newest first", r.filings),
    mailguard: (r) => list("Records", [`SPF: ${r.spf.record || "none"}`, `DMARC: ${r.dmarc.record || "none"}`, `MX: ${r.mx.hosts.map((h) => h.host).join(", ") || "none"}`, `DKIM: ${r.dkim.reason}`]),
    krona: (r) => list("Both banks", [r.riksbank ? `Riksbank, ${r.riksbank.date}: ${r.riksbank.rate}` : "Riksbank: not available", r.ecb ? `ECB, ${r.ecb.date}: ${r.ecb.rate}` : "ECB: not available"]),
  };

  function show(miner, r, from) {
    // Most miners put the answer under `result`; the newer ones put its fields at the top.
    const result = r.result ?? r;
    const [answer, why] = HEAD[miner](result);
    $("[data-from]").textContent = from;
    $("[data-answer]").textContent = answer;
    $("[data-why]").textContent = why || "";
    const sources = (r.sources || []).map((s) => {
      const ok = /^https:\/\//.test(s.url || ""), name = ok ? el("a", s.name) : el("span", s.name);
      if (ok) name.href = s.url;
      return [name, el("span", `${s.licence}${s.date ? `. Dated ${s.date.slice(0, 16).replace("T", " ")}` : ""}`, "sub")];
    });
    const details = BODY[miner](result);
    $("[data-rows]").replaceChildren(...(details.length ? details : [el("p", "There is nothing more than the answer above.")]));
    $("[data-sources]").replaceChildren(...(sources.length ? [list("Sources", sources)[1]] : [el("p", "Only the text that was sent, read by rule. No model was used.")]));
    $("[data-limits]").replaceChildren(...((r.limits || []).length ? [list("Limits", r.limits)[1]] : [el("p", "None listed with this answer.")]));
    empty.hidden = true; ticket.hidden = false;
    $("[data-tabs]", ticket).dispatchEvent(new Event("first"));
    // The top of the card is kept short. Anything it had to cut is given in full under Details.
    for (const top of [$("[data-why]"), $("[data-answer]")]) if (top.scrollHeight > top.clientHeight + 1) $("[data-rows]").prepend(el("p", top.textContent));
    receipt.show(r);
  }
  const say = (text) => { receipt.stop(); ticket.hidden = true; empty.hidden = false; empty.replaceChildren(el("p", text)); };

  function open(key) {
    if (!$(`[data-tab="${key}"]`)) key = "threat";
    for (const t of $$("[data-tab]")) t.setAttribute("aria-pressed", String(t.dataset.tab === key));
    for (const p of $$("[data-miner]")) p.hidden = p.dataset.miner !== key;
    for (const b of $$("[data-row]")) b.removeAttribute("aria-pressed");
    say($(`form[data-miner="${key}"]`) ? "Ask a question and the receipt appears here." : "Choose a recorded question and its receipt appears here.");
  }
  for (const t of $$("[data-tab]")) t.addEventListener("click", () => { history.replaceState(null, "", `#${t.dataset.tab}`); open(t.dataset.tab); });
  addEventListener("hashchange", () => { if ($(`[data-tab="${location.hash.slice(1)}"]`)) open(location.hash.slice(1)); });

  let asking = 0;
  for (const f of $$("form[data-miner]")) {
    f.addEventListener("submit", async (event) => {
      event.preventDefault();
      const mine = ++asking, button = $("button.button", f), key = f.dataset.miner;
      button.disabled = true;
      say("Asking the miner.");
      const still = () => mine === asking && !f.hidden;
      try {
        const res = await fetch(`${f.dataset.url}?${new URLSearchParams({ [f.dataset.param]: f.elements.q.value.trim(), ...JSON.parse(f.dataset.fixed || "{}") })}`, { signal: AbortSignal.timeout(20000) });
        const body = await res.json();
        if (still()) { if (body.result || (body.answer && !body.error)) show(key, body, `Answered live, ${body.generated_at.slice(0, 16).replace("T", " ")} UTC`); else say(`The miner did not answer: ${body.error?.message || `error ${res.status}`}`); }
      } catch (e) { if (still()) say(e.name === "TimeoutError" ? "The miner did not answer within 20 seconds. Ask again." : "The miner could not be reached. Check your connection and ask again."); }
      button.disabled = false;
    });
    for (const b of $$("[data-example]", f)) b.addEventListener("click", () => { f.elements.q.value = b.textContent; f.requestSubmit(); });
    // Two kinds of question: the choice changes what is sent, the label and the examples.
    for (const c of $$("[data-label]", f)) c.addEventListener("change", () => {
      f.dataset.param = c.value;
      $(`label[for="${f.elements.q.id}"]`, f).textContent = c.dataset.label;
      for (const e of $$("[data-for]", f)) e.hidden = e.dataset.for !== c.value;
      f.elements.q.value = $(`[data-for="${c.value}"] [data-example]`, f).textContent;
      asking++;
      $("button.button", f).disabled = false;
      say("Ask a question and the receipt appears here.");
    });
  }
  for (const b of $$("[data-row]")) b.addEventListener("click", async () => {
    const panel = b.closest("[data-miner]"), key = panel.dataset.miner;
    for (const o of $$("[data-row]")) o.setAttribute("aria-pressed", String(o === b));
    try { recorded ||= await (await fetch("/osuwon/data/recorded.json")).json(); } catch { return say("The recorded answers could not be loaded. Try again."); }
    const row = recorded[key][Number(b.dataset.row)];
    if (panel.hidden) return;
    show(key, row.receipt, `Recorded ${row.receipt.generated_at.slice(0, 16).replace("T", " ")} UTC`);
    const asked = el("details"); asked.append(el("summary", "What was sent"), el("pre", Object.entries(row.params).map(([k, v]) => `${k}: ${v}`).join("\n\n")));
    $("[data-rows]").prepend(asked);
  });
  open(location.hash.slice(1) || "threat");
})();
