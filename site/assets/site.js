// Menu, copy buttons, and the live status read from the node's public endpoint. If the node cannot be reached, the copy built into the site is shown and said to be one.
(() => {
  const $ = (s, r = document) => [...r.querySelectorAll(s)];
  document.documentElement.classList.add("js");
  const menu = document.querySelector(".menu"), nav = document.getElementById("nav");
  menu.addEventListener("click", () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));

  for (const b of $("[data-copy]")) b.addEventListener("click", async () => {
    let done = true;
    try { await navigator.clipboard.writeText(b.nextElementSibling.textContent); } catch { done = false; }
    b.textContent = done ? "Copied" : "Select the text to copy";
    setTimeout(() => (b.textContent = "Copy"), 1800);
  });

  // The style sheet skips what is off screen at first. Once the page has loaded, lay the rest out one piece at a time, so screenshots and searches see it all.
  const later = window.requestIdleCallback || ((f) => setTimeout(f, 60));
  addEventListener("load", () => {
    const rest = $(".hero~section,.pagehead~section~section,.card,.receipts tbody tr");
    const next = () => { const e = rest.shift(); if (e) { e.classList.add("laid"); later(next); } };
    later(next);
  });

  const NODE = "https://devnode.telegraphprotocol.com/api/miners/", BASE = "/osuwon/", IDS = [6719, 6720, 6716, 6718, 6665, 6717];
  const WORDS = { active: "Live", rejected: "Rejected by the node", pending: "Pending evaluation", deregistered: "Withdrawn" };
  const dial = document.querySelector("[data-dial]");
  const wanted = dial ? IDS : IDS.filter((id) => document.querySelector(`[data-status="${id}"],[data-asked="${id}"]`));
  if (!wanted.length) return;
  const time = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

  async function fromNode(id) {
    const r = await fetch(NODE + id, { signal: AbortSignal.timeout(9000) });
    const m = (await r.json()).miner, v = (m.validation || [])[0] || {};
    return { status: m.activation_status, reason: m.rejection_reason, asked: v.asked, passed: v.passed };
  }

  function show(id, m) {
    for (const e of $(`[data-status="${id}"]`)) { e.className = `status s-${/^[a-z]+$/.test(m.status) ? m.status : "none"}`; e.textContent = WORDS[m.status] || m.status; }
    for (const e of $(`[data-asked="${id}"]`)) e.textContent = m.asked ? `Passed ${m.passed ?? 0} of ${m.asked} graded question${m.asked === 1 ? "" : "s"}` : m.status === "pending" ? "Not decided yet" : "No question asked at the last attempt";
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
    if (dial && all.every(Boolean)) {
      const live = all.filter((m) => m.status === "active").length;
      document.querySelector("[data-live]").textContent = live;
      dial.style.setProperty("--a", `${-75 + (150 * live) / Number(dial.dataset.dial)}deg`);
    }
  })();
})();
