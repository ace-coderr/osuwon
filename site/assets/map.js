// The supplier map: asks Footing who sells to a company and who relies on it, and draws that answer. Nothing is added to it, and no name is
// chosen for the reader. Each organisation is in the answer once on each side, with one path back, so each side is drawn as a tree.
(() => {
  const app = document.querySelector("[data-mapapp]");
  const { el, weigher } = window.Receipt;
  const $ = (s) => app.querySelector(s);
  const form = $("form"), input = $("input"), state = $("[data-state]"), result = $("[data-result]"), view = $("[data-view]");
  const box = $("[data-map]"), mapwrap = $("[data-mapwrap]"), textbox = $("[data-textbox]"), dock = $("[data-dock]");
  const receipt = weigher($("[data-receipt]"));

  const GAP = 52, MIN = 100, MAX = 190, HEAD = 56, BETWEEN = 8, PHONE = 640;
  // From this width the details stand beside the map, where they cover nothing. Columns may be a little narrower to make room.
  const BESIDE = 900, MIN_BESIDE = 88;
  const STEP_MS = 600, DRAW_MS = 450, FIRST = "Woolworths";
  const STATUS = { current: ["s-active", "Current"], unclear: ["s-pending", "Unclear"], historical: ["s-none", "Historical (ended)"] };
  const word = (s) => (STATUS[s] ? STATUS[s][1] : s);
  const chip = (s) => el("span", word(s), `status ${STATUS[s] ? STATUS[s][0] : "s-none"}`);
  const svg = (tag, attrs = {}) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const link = (url, text) => { const ok = /^https:\/\//.test(url || ""), a = el(ok ? "a" : "span", text); if (ok) a.href = url; return a; };
  const button = (text, cls, onClick) => { const b = el("button", text, cls); b.type = "button"; b.addEventListener("click", onClick); return b; };

  const panel = el("aside", null, "mpanel");
  panel.tabIndex = -1;
  panel.setAttribute("aria-label", "Details of the selection");
  panel.hidden = true;
  const beside = el("div", null, "mside"), hint = el("p", "The words behind what you select show here, and its path stays lit on the map.", "mhint");
  beside.append(hint);
  mapwrap.append(beside);

  let tree = null, asking = 0, opener = null, listMode = false, width = 0, seen = 0, small = false;

  // ---------- the answer as two trees
  function model(r) {
    const centre = { id: "c", name: r.name, order: 0, kids: { s: [], r: [] } };
    const sides = {};
    for (const [side, field, near] of [["s", "sells_to_it", "customer"], ["r", "relies_on_it", "supplier"]]) {
      const by = new Map();
      sides[side] = r[field].map((d, i) => {
        const n = { id: `${side}${i}`, side, name: d.organisation, order: d.order, link: d.path[d.path.length - 1], entry: d, kids: [] };
        by.set(n.name, n);
        return n;
      });
      for (const n of sides[side]) {
        n.parent = n.order === 1 ? centre : by.get(n.link[near]) || centre;
        (n.parent === centre ? centre.kids[side] : n.parent.kids).push(n);
      }
    }
    return { r, centre, sides };
  }
  /** From this organisation back to the company asked about. */
  const chain = (n) => { const out = []; for (let at = n; at !== tree.centre; at = at.parent) out.push(at); return out; };

  // ---------- the panel
  const fact = (dl, term, value) => { const d = el("div"), dd = el("dd"); dd.append(value); d.append(el("dt", term), dd); dl.append(d); };
  function linkBlock(l, entry) {
    const s = el("section", null, "maplink");
    s.append(el("h3", l.reads || `${l.supplier} sells to ${l.customer}`));
    const dl = el("dl", null, "facts");
    fact(dl, "Supplies", l.supplies);
    fact(dl, "Status", chip(l.status));
    fact(dl, "Document date", l.document_date || "The document gives none");
    fact(dl, "Source read", l.checked);
    fact(dl, "Source", link(l.source_url, l.source_type));
    s.append(el("blockquote", `“${l.quote}”`), dl);
    if (entry) s.append(el("p", entry.effect === "unknown" ? "Effect of a disruption: unknown, because no source states it." : `Effect, in the source's words: “${entry.effect}”`, "note"));
    return s;
  }

  function companyBlocks(n) {
    if (n === tree.centre) {
      const r = tree.r;
      return [el("h2", r.name), ...(r.lei ? [el("p", `Legal Entity Identifier ${r.lei}`, "note")] : []), el("p", r.reason)];
    }
    const steps = chain(n);
    const supply = n.side === "s" ? steps : [...steps].reverse();
    const names = n.side === "s" ? [...steps.map((x) => x.name), tree.centre.name] : [tree.centre.name, ...[...steps].reverse().map((x) => x.name)];
    // the path, in the order the supply goes
    const path = el("ol", null, "path");
    path.append(...names.map((name) => el("li", name)));
    return [
      el("h2", n.name),
      el("p", `${n.side === "s" ? "Supplier" : "Customer"}, ${n.order} step${n.order === 1 ? "" : "s"} from ${tree.centre.name}.`, "note"),
      path,
      ...supply.map((x) => linkBlock(x.link, x.entry)),
    ];
  }

  /** Marks the path (or the one link) picked; the rest steps back. */
  function light(n, onlyLink) {
    const edges = new Set(), nodes = new Set();
    if (tree && n && n !== tree.centre) {
      for (const x of onlyLink ? [n] : chain(n)) edges.add(x.id), nodes.add(x.id), nodes.add(x.parent.id);
    }
    box.classList.remove("drawing");
    box.classList.toggle("focusing", edges.size > 0);
    for (const e of list.querySelectorAll("[data-row]")) e.classList.toggle("lit", nodes.has(e.dataset.row));
    for (const e of box.querySelectorAll("[data-edge]")) {
      e.classList.toggle("lit", edges.has(e.dataset.edge));
      if (edges.has(e.dataset.edge) && e.ownerSVGElement) e.parentNode.append(e);
    }
    for (const e of box.querySelectorAll("[data-node]")) e.classList.toggle("lit", nodes.has(e.dataset.node));
  }

  function close(back) {
    if (panel.hidden) return;
    panel.hidden = true;
    hint.hidden = false;
    dock.prepend(panel);
    light(null);
    if (back && opener && opener.isConnected) opener.focus();
  }

  /** Scrolls so the lit path is between the page's header and `bottom`; when it is too tall for that, the thing picked is. */
  function show_path(from, bottom) {
    const top = document.querySelector(".top").getBoundingClientRect().bottom + 8;
    const lit = [...box.querySelectorAll(".mnode.lit")];
    if (!lit.length) return;
    const boxes = lit.map((e) => e.getBoundingClientRect());
    let a = Math.min(...boxes.map((r) => r.top)), b = Math.max(...boxes.map((r) => r.bottom));
    if (b - a > bottom - top) ({ top: a, bottom: b } = from.getBoundingClientRect());
    if (a < top) scrollBy(0, a - top);
    else if (b > bottom) scrollBy(0, b - bottom + 8);
  }

  /** On a narrow screen the sheet can be shrunk to the path alone. */
  function size(to) {
    small = to;
    panel.classList.toggle("small", small);
    const b = panel.querySelector(".size");
    if (b) (b.textContent = small ? "Show details" : "Path only"), b.setAttribute("aria-expanded", String(!small));
  }

  function open(blocks, from, n, onlyLink) {
    opener = from;
    const docked = mapwrap.classList.contains("docked");
    panel.replaceChildren(button("Close", "shut", () => close(true)), ...blocks);
    // the sheet's own button stands under the path it shrinks to
    const path = panel.querySelector(".path");
    if (path && !docked) path.after(button("", "size", () => {
      size(!small);
      if (box.contains(from)) show_path(from, dock.getBoundingClientRect().top - 8);
    }));
    panel.hidden = false;
    hint.hidden = true;
    // In the text version under a drawn map the details open in their row; in place of a map they are a sheet.
    const item = !listMode && from.closest("li");
    if (item) item.append(panel); else if (docked) beside.append(panel); else dock.prepend(panel);
    // on a short screen a sheet over the map starts as the path alone, so that the map's own path shows too
    size(!docked && !listMode && innerHeight < 560 && !!path);
    light(n, onlyLink);
    panel.scrollTop = 0;
    panel.focus({ preventScroll: true });
    if (item) panel.scrollIntoView({ block: "nearest" });
    else if (box.contains(from)) show_path(from, docked ? innerHeight - dock.offsetHeight - 8 : dock.getBoundingClientRect().top - 8);
    else if (listMode) {
      const hidden = from.getBoundingClientRect().bottom - dock.getBoundingClientRect().top + 12;
      if (hidden > 0) scrollBy(0, hidden);
    }
  }

  // ---------- the drawing
  /** Square cells along a path of straight runs, each with how far along it lies. */
  function cells(points, pitch) {
    const out = [];
    let gone = 0, carry = 0;
    for (let i = 1; i < points.length; i++) {
      const [x1, y1] = points[i - 1], [x2, y2] = points[i];
      const length = Math.abs(x2 - x1) + Math.abs(y2 - y1);
      let t = carry;
      for (; t <= length; t += pitch) out.push([x1 + Math.sign(x2 - x1) * t - 2, y1 + Math.sign(y2 - y1) * t - 2, gone + t]);
      carry = t - length;
      gone += length;
    }
    // spaced cells must still reach the box they join
    const [ex, ey] = points[points.length - 1], last = out[out.length - 1];
    if (Math.abs(ex - 2 - last[0]) + Math.abs(ey - 2 - last[1]) > 6) {
      const [bx, by] = points[points.length - 2];
      out.push([ex - 2 - Math.sign(ex - bx) * 3, ey - 2 - Math.sign(ey - by) * 3, gone]);
    }
    return { out, length: gone || 1 };
  }

  const kidsOf = (n, side) => (n === tree.centre ? n.kids[side] : n.kids);
  const stack = (list) => list.reduce((sum, k) => sum + k.tall, 0) + BETWEEN * Math.max(0, list.length - 1);
  const measure = (n) => { n.kids.forEach(measure); n.tall = Math.max(n.h, stack(n.kids)); };
  function place(n, top) {
    let y = top + (n.tall - stack(n.kids)) / 2;
    for (const k of n.kids) place(k, y), (y += k.tall + BETWEEN);
    const middle = n.kids.length ? (n.kids[0].cy + n.kids[n.kids.length - 1].cy) / 2 : top + n.tall / 2;
    n.cy = Math.round(Math.min(Math.max(middle, top + n.h / 2), top + n.tall - n.h / 2));
  }

  const deepest = (side) => Math.max(0, ...tree.sides[side].map((n) => n.order));
  /** Columns left and right of the company: the same number each side where they fit, so it sits in the middle; else only those used. */
  function columns(room, min) {
    const fits = (a, b) => (room - (a + b) * GAP) / (a + b + 1) >= min;
    const left = deepest("s"), right = deepest("r"), both = Math.max(left, right, 1);
    // empty columns are kept only while the boxes stay wide enough for a name
    const roomy = left === right || (room - 2 * both * GAP) / (2 * both + 1) >= 128;
    return fits(both, both) && roomy ? [both, both] : fits(left, right) ? [left, right] : null;
  }

  function drawMap(animate) {
    close();
    box.textContent = "";
    box.style.height = "";
    mapwrap.hidden = false;
    const section = view.parentElement;
    const lay = (docked) => {
      section.classList.toggle("wide", docked);
      mapwrap.classList.toggle("docked", docked);
      return columns((width = box.clientWidth), docked ? MIN_BESIDE : MIN);
    };
    let cols = innerWidth >= BESIDE ? lay(true) : null;
    if (!cols) cols = lay(false);
    if (innerWidth < PHONE) cols = null;
    width = box.clientWidth;
    seen = view.clientWidth;
    listMode = !cols;
    panel.classList.toggle("sheet", !mapwrap.classList.contains("docked"));
    mapwrap.hidden = listMode;
    textbox.hidden = listMode;
    (listMode ? $("[data-listmain]") : $("[data-listtext]")).append(list);
    if (listMode) return;

    const [left, right] = cols, count = left + right + 1;
    const colW = Math.min(MAX, Math.floor((width - (count - 1) * GAP) / count));
    const x0 = Math.floor((width - count * colW - (count - 1) * GAP) / 2);
    const colX = (i) => x0 + i * (colW + GAP);
    const all = [tree.centre, ...tree.sides.s, ...tree.sides.r];
    box.classList.toggle("tight", all.length > 18);
    box.classList.toggle("narrow", colW < 128);

    for (let i = 0; i < count; i++) {
      const k = i - left;
      if (Math.abs(k) > 1 && Math.abs(k) > deepest(k < 0 ? "s" : "r")) continue;
      const head = el("p", k === 0 ? "Company" : `${k < 0 ? "Suppliers" : "Customers"}, step\u00a0${Math.abs(k)}`, "colhead");
      head.style.left = `${colX(i)}px`;
      head.style.width = `${colW}px`;
      box.append(head);
    }
    for (const n of all) {
      const centre = n === tree.centre;
      const b = button(null, `mnode${centre ? " centre" : ""}`, () => open(companyBlocks(n), b, n));
      b.dataset.node = n.id;
      b.style.width = `${colW}px`;
      b.style.left = `${colX(left + (centre ? 0 : n.side === "s" ? -n.order : n.order))}px`;
      b.setAttribute("aria-label", centre ? `${n.name}, the company asked about` : `${n.name}, ${n.side === "s" ? "supplier" : "customer"}, step ${n.order}: ${n.link.supplies}`);
      b.append(el("strong", n.name));
      if (!centre) b.append(el("span", n.link.supplies));
      n.el = b;
    }
    box.append(...all.map((n) => n.el));
    for (const n of all) n.h = n.el.offsetHeight;
    for (const side of ["s", "r"]) tree.centre.kids[side].forEach(measure);
    const total = (side) => stack(tree.centre.kids[side]);
    const tall = Math.max(total("s"), total("r"), tree.centre.h, 90);
    for (const side of ["s", "r"]) {
      let y = HEAD + (tall - total(side)) / 2;
      for (const k of tree.centre.kids[side]) place(k, y), (y += k.tall + BETWEEN);
    }
    tree.centre.cy = Math.round(HEAD + tall / 2);
    for (const n of all) n.el.style.top = `${Math.round(n.cy - n.h / 2)}px`;
    box.style.height = `${Math.round(HEAD + tall + 8)}px`;

    // a side with nothing to show says so
    for (const [side, i, name] of [["s", left - 1, "supplier"], ["r", left + 1, "customer"]]) {
      if (tree.sides[side].length || i < 0 || i >= count) continue;
      const none = el("p", `No ${name} is recorded. That does not mean there is none.`, "nolink");
      none.style.cssText = `left:${colX(i)}px;width:${colW}px;top:${tree.centre.cy - 30}px`;
      box.append(none);
    }

    const lines = svg("svg", { width: width, height: Math.round(HEAD + tall + 8), "aria-hidden": "true", "shape-rendering": "crispEdges" });
    box.prepend(lines);
    const delay = (e, ms) => { if (animate) e.style.animationDelay = `${Math.round(ms)}ms`; };
    for (const n of [...tree.sides.s, ...tree.sides.r].sort((a, b) => a.order - b.order || (a.link.status === "current") - (b.link.status === "current"))) {
      const p = n.parent, supplier = n.side === "s", base = (n.order - 1) * STEP_MS;
      const from = supplier ? p.el.offsetLeft : p.el.offsetLeft + colW;
      const to = supplier ? n.el.offsetLeft + colW : n.el.offsetLeft;
      const trunk = supplier ? from - 18 : from + 12;
      const g = svg("g", { class: `edge ${n.link.status}`, "data-edge": n.id });
      const run = cells([[from, p.cy], [trunk, p.cy], [trunk, n.cy], [to, n.cy]], n.link.status === "current" ? 7 : 13);
      for (const [x, y, at] of run.out) {
        const r = svg("rect", { x, y, width: 5, height: 5 });
        delay(r, base + (DRAW_MS * at) / run.length);
        g.append(r);
      }
      // the arrow points the way the supply goes: into the company for a supplier, into the customer for a customer
      const tip = supplier ? from : to, level = supplier ? p.cy : n.cy;
      [[12, 2], [8, 1], [4, 0]].forEach(([back, half]) => {
        for (let k = -half; k <= half; k++) {
          const r = svg("rect", { x: tip - back, y: level + k * 4 - 2, width: 4, height: 4 });
          delay(r, supplier ? base : base + DRAW_MS);
          g.append(r);
        }
      });
      const pick = () => open([linkBlock(n.link, n.entry)], mark, n, true);
      const hit = svg("path", { d: `M${trunk} ${n.cy}H${to}` });
      hit.addEventListener("click", pick);
      g.append(hit);
      lines.append(g);
      const mark = button(n.link.status === "current" ? null : "?", `mlink ${n.link.status}`, pick);
      mark.dataset.edge = n.id;
      mark.style.left = `${(supplier ? from - 34 : from + 27) - 12}px`;
      mark.style.top = `${n.cy - 12}px`;
      mark.setAttribute("aria-label", `Link: ${n.link.reads}: ${n.link.supplies}. ${word(n.link.status)}.`);
      delay(mark, base + DRAW_MS / 2);
      delay(n.el, base + DRAW_MS);
      box.insertBefore(mark, n.el);
    }
    box.classList.toggle("drawing", animate);
  }

  // ---------- the same answer as text, step by step
  const list = el("div", null, "maptext");
  function writeList() {
    list.textContent = "";
    for (const [side, title, name] of [["s", "Suppliers: who sells to it", "supplier"], ["r", "Customers: who relies on it", "customer"]]) {
      list.append(el("h3", title));
      const all = tree.sides[side];
      if (!all.length) list.append(el("p", `No ${name} is recorded. That does not mean there is none.`));
      for (let k = 1; k <= 3; k++) {
        const at = all.filter((n) => n.order === k);
        if (!at.length) continue;
        const ul = el("ul", null, "steps");
        for (const n of at) {
          const li = el("li"), meta = el("p", null, "meta");
          li.dataset.row = n.id;
          const name_ = button(n.name, "who", () => open(companyBlocks(n), name_, n));
          meta.append(chip(n.link.status), ` Document ${n.link.document_date ? `of ${n.link.document_date}` : "with no date"}. `, link(n.link.source_url, "Source"));
          li.append(name_, el("p", `${n.link.reads}: ${n.link.supplies}.`), meta);
          ul.append(li);
        }
        list.append(el("h4", `Step ${k}`), ul);
      }
    }
  }

  // ---------- one answer on the page
  const offer = (name) => button(name, "offer", () => ask(name, true));
  function show(body) {
    const r = body.result;
    result.hidden = false;
    $("[data-stamp]").textContent = `Answered ${body.generated_at.slice(0, 16).replace("T", " ")} UTC from link list ${r.coverage.dataset_version}, ${r.coverage.links_held} links held.`;
    receipt.show(body);
    const similar = $("[data-similar]"), ended = $("[data-ended]");
    similar.textContent = ended.textContent = "";
    if (r.similar_names.length) {
      const p = el("p", r.recognised ? "Also held under its own name, and not assumed to be the same: " : "Names held that look similar. None is picked for you: ", "offers");
      p.append(...r.similar_names.map(offer));
      similar.append(p);
    }
    view.hidden = !r.recognised;
    if (!r.recognised) {
      tree = null;
      state.textContent = r.reason.split(" Names held that look similar")[0];
      state.after(similar);
      return;
    }
    view.querySelector("[data-summary]").before(similar);
    tree = model(r);
    const count = (side, far) => { const all = tree.sides[side], direct = all.filter((n) => n.order === 1).length; if (!all.length) return "none recorded"; return `${direct} direct${all.length > direct ? `, ${all.length - direct} ${far}` : ""}`; };
    $("[data-title]").textContent = r.name;
    $("[data-summary]").textContent = `Suppliers: ${count("s", "further up")}. Customers: ${count("r", "further down")}.${r.asked.toLowerCase() !== r.name.toLowerCase() && r.matched_as === "organisation" ? ` You asked for “${r.asked}”.` : ""}${tree.sides.s.length || tree.sides.r.length ? "" : " No link is recorded now. That is not evidence that there is none."}`;
    if (r.ended_links_not_followed.length) {
      const ul = el("ul", null, "steps");
      for (const l of r.ended_links_not_followed) {
        const li = el("li");
        const b = button(`${l.supplier} → ${l.customer}`, "who", () => open([linkBlock(l)], b, null));
        li.append(b, el("p", `${l.supplies}. Ended, so not drawn or followed.`));
        ul.append(li);
      }
      ended.append(el("h3", "Ended links"), ul);
    }
    writeList();
    state.textContent = "";
    drawMap(true);
    document.title = `Supplier map: ${r.name}`;
  }

  function fail(text, name) {
    state.textContent = `${text} `;
    state.append(button("Try again", "offer", () => ask(name, false)));
  }

  async function ask(name, push) {
    const mine = ++asking;
    name = name.trim();
    if (!name) return void (state.textContent = "Type a company name first.");
    input.value = name;
    if (push) history.pushState(null, "", `?company=${encodeURIComponent(name)}`);
    close();
    result.hidden = true;
    receipt.stop();
    tree = null;
    result.before($("[data-similar]"));
    $("[data-similar]").textContent = "";
    state.textContent = `Asking Footing about ${name}.`;
    const slow = setTimeout(() => { if (mine === asking) state.textContent = `Still waiting for Footing to answer about ${name}. This page gives up after 20 seconds.`; }, 4000);
    let res, body;
    try {
      res = await fetch(`${form.dataset.url}?${new URLSearchParams({ organisation: name, depth: "3" })}`, { signal: AbortSignal.timeout(20000) });
      body = await res.json();
    } catch (error) {
      if (mine !== asking) return;
      return fail(!navigator.onLine ? "You appear to be offline, so the miner could not be asked." : error.name === "TimeoutError" ? "No answer within 20 seconds." : "Footing could not be reached. Check your connection.", name);
    } finally {
      clearTimeout(slow);
    }
    if (mine !== asking) return;
    if (!body.result) return fail(`Footing did not answer: ${body.error?.message || `error ${res.status}`}.`, name);
    show(body);
  }

  const asked = () => new URLSearchParams(location.search).get("company") || FIRST;
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value, true); });
  for (const a of app.querySelectorAll("[data-example]")) a.addEventListener("click", (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    ask(a.textContent, true);
  });
  $("[data-replay]").addEventListener("click", () => tree && drawMap(true));
  addEventListener("popstate", () => ask(asked(), false));
  addEventListener("keydown", (e) => { if (e.key === "Escape") close(true); });
  let later;
  addEventListener("resize", () => { clearTimeout(later); later = setTimeout(() => { if (tree && view.clientWidth !== seen) drawMap(false); }, 150); });
  ask(asked(), false);
})();
