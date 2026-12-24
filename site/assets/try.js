// The console: asks the miners that use no model, shows recorded receipts of the others, and recomputes each receipt's hash.
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const ticket = $("[data-ticket]"), empty = $("[data-empty]");
  let recorded = null, receipt = null, tampered = false, turn = 0;

  /** The same rule the miners use: sorted keys, no spaces. */
  const canonical = (v) => v === null || typeof v !== "object" ? JSON.stringify(v)
    : Array.isArray(v) ? `[${v.map((x) => canonical(x ?? null)).join(",")}]`
    : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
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
    footing: (r) => [{ record: r.has_record ? "The record exists" : "No such record", footing: "Providers seen", provider: "Who depends on it", outage: "Simulated outage", impact: "Who is exposed" }[r.query], r.reason],
  };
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
    mailguard: (r) => list("Records", [`SPF: ${r.spf.record || "none"}`, `DMARC: ${r.dmarc.record || "none"}`, `MX: ${r.mx.hosts.map((h) => h.host).join(", ") || "none"}`, `DKIM: ${r.dkim.reason}`]),
    krona: (r) => list("Both banks", [r.riksbank ? `Riksbank, ${r.riksbank.date}: ${r.riksbank.rate}` : "Riksbank: not available", r.ecb ? `ECB, ${r.ecb.date}: ${r.ecb.rate}` : "ECB: not available"]),
  };

  /** A SHA-256 drawn as 8 by 8 cells, one per hex digit. Cells that differ from the other hash are outlined. */
  function draw(box, hex, other) {
    box.textContent = "";
    if (!/^[0-9a-f]{64}$/.test(hex)) return;
    const paths = ["", "", "", ""];
    let differ = "";
    for (let i = 0; i < 64; i++) {
      const d = `M${(i % 8) * 10} ${Math.floor(i / 8) * 10}h9v9h-9z`;
      paths[parseInt(hex[i], 16) >> 2] += d;
      if (other && other[i] !== hex[i]) differ += d;
    }
    const make = (tag, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
    const svg = make("svg", { class: "hashcells", viewBox: "0 0 79 79", "aria-hidden": "true" });
    svg.append(...paths.map((d, i) => make("path", { class: `l${i}`, d })), make("path", { class: "differ", d: differ }));
    box.append(svg);
  }

  async function weigh() {
    const mine = ++turn;
    const { sha256: claimed, ...rest } = receipt;
    if (tampered) rest.method = rest.method.replace(/\S+/, "Altered");
    const worked = await sha256(canonical(rest));
    if (mine !== turn) return;
    const same = worked === claimed, v = $("[data-verdict]");
    $("[data-claimed]").textContent = claimed;
    $("[data-worked]").textContent = worked;
    draw($('[data-grid="claimed"]'), claimed);
    draw($('[data-grid="worked"]'), worked, claimed);
    v.textContent = same ? "Yes. The two hashes are the same." : "No. The content no longer matches its hash.";
    v.className = same ? "ok" : "bad";
    $("[data-tamper]").textContent = tampered ? "Put the word back" : "Change one word and check again";
    $("[data-json]").textContent = JSON.stringify({ ...rest, sha256: claimed }, null, 2);
  }

  function show(miner, r, from) {
    receipt = r; tampered = false;
    const [answer, why] = HEAD[miner](r.result);
    $("[data-from]").textContent = from;
    $("[data-answer]").textContent = answer;
    $("[data-why]").textContent = why || "";
    const sources = (r.sources || []).map((s) => {
      const ok = /^https:\/\//.test(s.url || ""), name = ok ? el("a", s.name) : el("span", s.name);
      if (ok) name.href = s.url;
      return [name, el("span", `${s.licence}${s.date ? `. Dated ${s.date.slice(0, 16).replace("T", " ")}` : ""}`, "sub")];
    });
    $("[data-rows]").replaceChildren(...BODY[miner](r.result), ...(sources.length ? list("Sources", sources) : [el("h3", "Sources"), el("p", "Only the text that was sent, read by rule. No model was used.")]), ...list("Limits of this answer", r.limits || []));
    empty.hidden = true; ticket.hidden = false;
    weigh();
  }
  const say = (text) => { turn++; ticket.hidden = true; empty.hidden = false; empty.replaceChildren(el("p", text)); };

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
        const res = await fetch(`${f.dataset.url}?${new URLSearchParams({ [f.dataset.param]: f.elements.q.value.trim() })}`, { signal: AbortSignal.timeout(20000) });
        const body = await res.json();
        if (still()) { if (body.result) show(key, body, `Answered live, ${body.generated_at.slice(0, 16).replace("T", " ")} UTC`); else say(`The miner did not answer: ${body.error?.message || `error ${res.status}`}`); }
      } catch { if (still()) say("The miner could not be reached. Check your connection and ask again."); }
      button.disabled = false;
    });
    for (const b of $$("[data-example]", f)) b.addEventListener("click", () => { f.elements.q.value = b.textContent; f.requestSubmit(); });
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
  $("[data-tamper]").addEventListener("click", () => { tampered = !tampered; weigh(); });
  open(location.hash.slice(1) || "threat");
})();
