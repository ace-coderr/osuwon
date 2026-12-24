// Menu, intro skip, copy buttons, moving strips, and the live status read from the node's public endpoint. If the node cannot be reached, the copy built into the site is shown and said to be one.
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

  const menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  const setMenu = (open) => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", String(open)); };
  menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menu.focus(); } });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });

  // The intro ends by itself; any key, press or the button ends it at once.
  if (root.classList.contains("first")) {
    const end = () => root.classList.remove("first");
    addEventListener("keydown", end, { once: true });
    addEventListener("pointerdown", end, { once: true });
    setTimeout(end, 1250);
  }
  if (root.classList.contains("arrive")) setTimeout(() => root.classList.remove("arrive"), 500);

  for (const b of $("[data-copy]")) b.addEventListener("click", async () => {
    let done = true;
    try { await navigator.clipboard.writeText(b.nextElementSibling.textContent); } catch { done = false; }
    b.textContent = done ? "Copied" : "Select the text to copy";
    setTimeout(() => (b.textContent = "Copy"), 1800);
  });

  // Fresh uptime figures over the ones built into the page. If they cannot be read, the built ones stay, with their own time.
  const up = document.querySelector("[data-uptime]");
  if (up) (async () => {
    const u = await (await fetch(up.dataset.uptime, { signal: AbortSignal.timeout(9000) })).json();
    if (!u.since) return;
    const at = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
    up.querySelector("[data-uptime-note]").textContent = `${u.readings} of ${u.readings_due} half-hourly readings recorded, the last at ${at(u.last)}; read just now.`;
    const body = up.querySelector("tbody"), model = body.rows[0];
    body.replaceChildren(...u.miners.map((r) => {
      const row = model.cloneNode(true);
      [r.miner, r.checks, r.failed, `${((100 * (r.checks - r.failed)) / r.checks).toFixed(2)}%`, r.median_ms ?? "-", r.p95_ms ?? "-"].forEach((v, i) => (row.cells[i].firstElementChild.textContent = v));
      return row;
    }));
  })().catch(() => {});

  // Strips move only while they can be seen, and a button stops them.
  const watch = (els, fn, margin) => { const io = new IntersectionObserver((list) => list.forEach((e) => fn(e, io)), { rootMargin: margin || "0px" }); els.forEach((e) => io.observe(e)); };
  watch($(".rail"), (e) => e.target.classList.toggle("run", e.isIntersecting));
  watch($(".feature,.card"), (e, io) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } });
  for (const b of $("[data-hold]")) b.addEventListener("click", () => {
    const held = b.closest("section,.strip").classList.toggle("held");
    b.setAttribute("aria-pressed", String(held));
    b.textContent = held ? "Play" : "Pause";
  });

  // The home page's console script is fetched only when the console is near.
  const console_ = document.querySelector("[data-console]");
  if (console_ && !document.querySelector('script[src*="try.js"]')) watch([console_], (e, io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    for (const file of ["receipt.js", "try.js"]) {
      const s = document.createElement("script");
      s.src = document.querySelector('script[src*="site.js"]').src.replace(/site\.js.*/, file);
      s.async = false;
      document.head.append(s);
    }
  }, "700px");

  // The style sheet skips what is off screen at first. Once the page has loaded, lay the rest out one piece at a time, so screenshots and searches see it all.
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  addEventListener("load", () => {
    const rest = $(".feature,.wall,.check,.ctawrap,.faq,.pagehead~section~section,.card,.receipts tbody tr");
    const next = () => { const e = rest.shift(); if (e) { e.classList.add("laid"); later(next); } };
    setTimeout(() => later(next), 300);
  });

  const NODE = "https://devnode.telegraphprotocol.com/api/miners/", BASE = "/osuwon/";
  const WORDS = { active: "Live", rejected: "Rejected by the node", pending: "Registered, waiting for validation", deregistered: "Withdrawn" };
  // The rank, from the node's table of the epoch now running. An Intent not yet ranked in it keeps the reading the page was
  // built with, which says its epoch and date.
  const ranks = $("[data-rank]");
  const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || "th"}`;
  if (ranks.length) (async () => {
    const board = await (await fetch(NODE.replace("/api/miners/", "/leaderboard/miners?limit=50"), { signal: AbortSignal.timeout(9000) })).json();
    for (const e of ranks) {
      const rows = board.intents[e.dataset.intent] || [], own = rows.find((r) => r.miner_slug === e.dataset.rank);
      if (own) e.textContent = `${ordinal(own.rank)}, score ${own.score.toFixed(4)} where the best is ${Math.max(...rows.map((r) => r.score)).toFixed(4)}; epoch ${board.epoch}, read from the node just now.`;
    }
  })().catch(() => { for (const e of ranks) e.append(" The node did not answer just now; this is the last reading."); });

  const count = document.querySelector("[data-live]");
  // The numbers to ask about are the ones the page was built with; a miner the node had not listed then has none yet.
  const wanted = [...new Set($("[data-status],[data-asked]").map((e) => Number(e.dataset.status || e.dataset.asked)))];
  if (!wanted.length) return;
  const time = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
  const cells = (k, n) => Array.from({ length: n }, (_, i) => { const c = document.createElement("i"); if (i < k) { c.className = "on"; c.style.setProperty("--i", i); } return c; });

  async function fromNode(id) {
    const r = await fetch(NODE + id, { signal: AbortSignal.timeout(9000) });
    const m = (await r.json()).miner, v = (m.validation || [])[0] || {};
    return { status: m.activation_status, reason: m.rejection_reason, asked: v.asked, passed: v.passed };
  }

  function show(id, m) {
    for (const e of $(`[data-status="${id}"]`)) { e.className = `status s-${/^[a-z]+$/.test(m.status) ? m.status : "none"}`; e.textContent = "parked" in e.dataset && m.status === "rejected" ? "Rejected, parked" : WORDS[m.status] || m.status; }
    for (const e of $(`[data-asked="${id}"]`)) e.textContent = m.asked ? `Passed ${m.passed ?? 0} of ${m.asked} graded question${m.asked === 1 ? "" : "s"}` : m.status === "pending" ? "Not decided yet" : m.status === "active" ? ("unranked" in e.dataset ? "Live, not yet graded" : "Accepted with no graded question") : "No question asked at the last attempt";
    for (const e of $(`[data-meter="${id}"]`)) e.replaceChildren(...cells(m.passed || 0, Math.min(m.asked || 0, 20)));
    for (const e of $(`[data-reason="${id}"]`)) {
      e.hidden = m.status !== "rejected";
      if (e.hidden) continue;
      // Rejected since the page was built: the block is empty until now.
      if (!e.firstElementChild) e.innerHTML = "<h2>Why the node rejected it</h2><p>The node's words: <q data-words></q></p>";
      e.querySelector("[data-words]").textContent = m.reason || "none given";
      const schema = e.querySelector("[data-schema]");
      if (schema) schema.hidden = !/input_schema is required/.test(m.reason || "");
    }
  }

  (async () => {
    const got = await Promise.allSettled(wanted.map(fromNode));
    const failed = got.some((g) => g.status === "rejected");
    let copy = null;
    if (failed) try { copy = (await (await fetch(`${BASE}data/status.json`)).json()).miners; } catch {}
    const all = wanted.map((id, i) => got[i].value || (copy && copy[id]));
    all.forEach((m, i) => m && show(wanted[i], m));
    const oldest = copy && wanted.filter((_, i) => !got[i].value).map((id) => copy[id].read_at).sort()[0];
    if (!failed || oldest) for (const e of $("[data-read]")) e.textContent = failed ? `The node did not answer just now. This is our copy from ${time(oldest)}.` : `Read from the node just now, ${time(new Date().toISOString())}.`;
    if (count && all.every(Boolean)) {
      const live = all.filter((m) => m.status === "active").length;
      count.textContent = live;
      for (const e of $("[data-livemeter]")) e.replaceChildren(...cells(live, e.childElementCount));
    }
  })();
})();
