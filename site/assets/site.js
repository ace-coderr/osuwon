// Menu, the light or dark switch, parts behind names, the miner pages, intro skip, copy buttons, moving strips, and the live status read from the node's public endpoint. If the node cannot be reached, the copy built into the site is shown and said to be one.
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;

  const menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  const setMenu = (open) => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", String(open)); };
  menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menu.focus(); } });
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });

  // Light or dark. The page's first script has already set it: the remembered choice, or the device's setting.
  const theme = document.querySelector("[data-theme-toggle]");
  const stored = () => { try { const t = localStorage.getItem("osuwon-theme"); return t === "dark" || t === "light" ? t : null; } catch { return null; } };
  const device = matchMedia("(prefers-color-scheme: dark)");
  const paint = (t) => { if (t) root.dataset.theme = t; theme.setAttribute("aria-pressed", String(root.dataset.theme === "dark")); };
  theme.addEventListener("click", () => {
    paint(root.dataset.theme === "dark" ? "light" : "dark");
    try { localStorage.setItem("osuwon-theme", root.dataset.theme); } catch {}
  });
  device.addEventListener("change", () => { if (!stored()) paint(device.matches ? "dark" : "light"); });
  addEventListener("storage", () => paint(stored()));
  addEventListener("pageshow", () => paint(stored()));
  paint();

  // Parts behind their names. The part in view scrolls by itself; "Scroll for more" shows while there is more below.
  let made = 0;
  for (const box of $("[data-tabs]")) {
    const panes = $(":scope>[data-pane]", box);
    const list = document.createElement("div"), wrap = document.createElement("div"), cue = document.createElement("span");
    list.className = "tablist"; list.setAttribute("role", "tablist"); list.setAttribute("aria-label", box.dataset.tabs);
    wrap.className = "panewrap";
    cue.className = "morecue"; cue.textContent = "Scroll for more"; cue.setAttribute("aria-hidden", "true");
    const more = () => { const p = panes.find((x) => !x.hidden); wrap.classList.toggle("more", p.scrollHeight - p.scrollTop - p.clientHeight > 4); };
    const names = panes.map((p, i) => {
      const b = document.createElement("button"), id = `pane${++made}`;
      b.type = "button"; b.id = `${id}-tab`; b.textContent = p.dataset.pane;
      b.setAttribute("role", "tab"); b.setAttribute("aria-controls", id);
      p.id = id; p.tabIndex = 0; p.setAttribute("role", "tabpanel"); p.setAttribute("aria-labelledby", b.id);
      p.addEventListener("scroll", more, { passive: true });
      return b;
    });
    const choose = (i) => { names.forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); b.tabIndex = k === i ? 0 : -1; panes[k].hidden = k !== i; }); panes[i].scrollTop = 0; more(); };
    names.forEach((b, i) => b.addEventListener("click", () => choose(i)));
    list.addEventListener("keydown", (e) => {
      const at = names.indexOf(e.target), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: names.length - 1 }[e.key];
      if (at < 0 || to === undefined) return;
      e.preventDefault();
      const i = (to + names.length) % names.length;
      choose(i); names[i].focus();
    });
    list.append(...names);
    wrap.append(...panes, cue);
    box.append(list, wrap);
    box.classList.add("ready");
    const size = new ResizeObserver(more);
    panes.forEach((p) => size.observe(p));
    new MutationObserver(more).observe(wrap, { childList: true, subtree: true, characterData: true });
    box.addEventListener("first", () => choose(0));
    choose(0);
  }

  // The panel's miners, about four at a time. Nothing moves unless asked: buttons, dots, a swipe, the arrow keys or a square.
  const carousel = document.querySelector("[data-carousel]");
  if (carousel) {
    const panel = carousel.closest(".panel"), pages = carousel.querySelector(".pages"), lists = [...pages.children];
    const dots = $("[data-dot]", carousel), squares = $("[data-jump]", panel);
    const prev = carousel.querySelector("[data-prev]"), next = carousel.querySelector("[data-next]");
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const rowOf = (square) => document.getElementById(square.hash.slice(1));
    let at = 0, heading = null;
    const mark = (i) => {
      // A button about to be switched off hands the focus to its neighbour.
      if (i === 0 && document.activeElement === prev) next.focus({ preventScroll: true });
      if (i === lists.length - 1 && document.activeElement === next) prev.focus({ preventScroll: true });
      at = i;
      dots.forEach((d, k) => d.setAttribute("aria-current", String(k === i)));
      prev.disabled = i === 0; next.disabled = i === lists.length - 1;
      lists.forEach((l, k) => (l.inert = k !== i));
      for (const s of squares) s.classList.toggle("shown", lists[i].contains(rowOf(s)));
    };
    const go = (i) => {
      const to = Math.max(0, Math.min(lists.length - 1, i));
      heading = to; mark(to);
      pages.scrollTo({ left: to * pages.clientWidth, behavior: still.matches ? "auto" : "smooth" });
    };
    pages.addEventListener("scroll", () => {
      const i = Math.round(pages.scrollLeft / pages.clientWidth);
      if (heading !== null) { if (i === heading) heading = null; return; }
      if (i !== at) mark(i);
    }, { passive: true });
    for (const type of ["pointerdown", "wheel"]) pages.addEventListener(type, () => (heading = null), { passive: true });
    prev.addEventListener("click", () => go(at - 1));
    next.addEventListener("click", () => go(at + 1));
    dots.forEach((d, i) => d.addEventListener("click", () => go(i)));
    panel.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const inPages = pages.contains(document.activeElement);
      go(at + (e.key === "ArrowRight" ? 1 : -1));
      if (inPages) lists[at].querySelector("a").focus({ preventScroll: true });
    });
    for (const s of squares) s.addEventListener("click", (e) => {
      e.preventDefault();
      const row = rowOf(s);
      go(lists.findIndex((l) => l.contains(row)));
      for (const r of $("li.picked", pages)) r.classList.remove("picked");
      row.classList.add("picked");
      row.querySelector("a").focus({ preventScroll: true });
    });
    new ResizeObserver(() => pages.scrollTo({ left: at * pages.clientWidth })).observe(pages);
    mark(0);
  }

  // Home: one miner at a time out of the thirteen. A link to one opens it.
  const browse = document.querySelector("[data-browse]");
  if (browse) {
    const links = $(".picker a", browse), miners = $(".mine", browse);
    const pick = (id) => {
      const chosen = miners.find((m) => m.id === id);
      if (!chosen) return null;
      miners.forEach((m) => m.classList.toggle("on", m === chosen));
      links.forEach((a) => (a.hash === `#${id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      return chosen;
    };
    for (const a of links) a.addEventListener("click", (e) => {
      e.preventDefault();
      const chosen = pick(a.hash.slice(1));
      history.replaceState(null, "", a.hash);
      // Where the choices sit above the answer, bring the answer into view.
      if (matchMedia("(max-width:60rem)").matches) chosen.scrollIntoView();
    });
    const fromHash = () => { const chosen = pick(location.hash.slice(1)); if (chosen) requestAnimationFrame(() => chosen.scrollIntoView()); };
    addEventListener("hashchange", fromHash);
    fromHash();
  }

  // Long pages show one section at a time. A link to a section, or to anything inside it, opens it.
  const sheet = document.querySelector("[data-pagetabs]");
  if (sheet) {
    const parts = [...sheet.children].filter((c) => c.id), links = $(".onpage a", sheet);
    const show = (part) => {
      parts.forEach((p) => p.classList.toggle("on", p === part));
      sheet.dataset.at = part.id;
      links.forEach((a) => (a.hash === `#${part.id}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    };
    const fromHash = () => {
      const target = location.hash && document.getElementById(location.hash.slice(1));
      const part = target && parts.find((p) => p.contains(target));
      if (!part) return false;
      show(part);
      requestAnimationFrame(() => target.scrollIntoView());
      return true;
    };
    if (!fromHash()) show(parts[0]);
    addEventListener("hashchange", fromHash);
  }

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
  watch($(".browse,.card"), (e, io) => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } });
  // A finger on the source names stops them, as a pointer or the keyboard does. The button starts them again.
  for (const rail of $(".glance .rail")) rail.addEventListener("pointerdown", (e) => {
    const box = rail.closest(".glance"), b = box.querySelector("[data-hold]");
    if (e.pointerType === "touch" && !box.classList.contains("held")) b.click();
  });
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
    const rest = $(".browse,.wall,.check,.ctawrap,.faq,.pagehead~section~section,.card,.receipts tbody tr");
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
  const wanted = [...new Set($("[data-status],[data-asked],[data-trying]").map((e) => Number(e.dataset.status || e.dataset.asked || e.dataset.trying)))];
  if (!wanted.length) return;
  const time = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
  const cells = (k, n) => Array.from({ length: n }, (_, i) => { const c = document.createElement("i"); if (i < k) { c.className = "on"; c.style.setProperty("--i", i); } return c; });

  async function fromNode(id) {
    const r = await fetch(NODE + id, { signal: AbortSignal.timeout(9000) });
    const m = (await r.json()).miner, v = (m.validation || [])[0] || {};
    return { status: m.activation_status, reason: m.rejection_reason, asked: v.asked, passed: v.passed, state: v.state };
  }

  // The same words the page was built with: a miner rejected before that is pending again has been resubmitted.
  const state = (e, status) => ("again" in e.dataset && status === "pending" ? "Resubmitted, waiting for the node" : WORDS[status] || status);

  function show(id, m) {
    for (const e of $(`[data-square="${id}"]`)) {
      const words = `${e.dataset.name}: ${state(e, m.status)}`;
      e.classList.remove("s-active", "s-rejected", "s-pending", "s-none");
      e.classList.add(WORDS[m.status] && m.status !== "deregistered" ? `s-${m.status}` : "s-none");
      e.setAttribute("aria-label", words); e.title = words;
    }
    // Try it: how a miner answers here, and whether the node has rejected it.
    for (const e of $(`[data-trying="${id}"]`)) { const way = e.dataset.way; e.textContent = m.status === "rejected" ? `${way}, rejected by the node` : way !== "recorded" && m.status === "active" ? "live" : way; }
    for (const e of $(`[data-status="${id}"]`)) { e.className = `status s-${/^[a-z]+$/.test(m.status) ? m.status : "none"}`; e.textContent = state(e, m.status); }
    for (const e of $(`[data-asked="${id}"]`)) e.textContent = m.asked ? `Passed ${m.passed ?? 0} of ${m.asked} graded question${m.asked === 1 ? "" : "s"}` : m.status === "pending" ? "Not decided yet" : m.status === "active" ? ("unranked" in e.dataset && m.state !== "inconclusive" ? "Live, not yet graded" : "Accepted with no graded question") : "No question asked at the last attempt";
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
    }
  })();
})();
