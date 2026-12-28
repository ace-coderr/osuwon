// Shared by Try it and the supplier map: the miners' hash rule, the picture of a hash, and the check of a receipt against its own.
window.Receipt = (() => {
  /** The same rule the miners use: sorted keys, no spaces. */
  const canonical = (v) => v === null || typeof v !== "object" ? JSON.stringify(v)
    : Array.isArray(v) ? `[${v.map((x) => canonical(x ?? null)).join(",")}]`
    : `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
  /** An answer whose limits say so is hashed without its read times and TTLs. The same rule as the miners'. */
  const steady = (v) => typeof v === "string" ? v.replace(/\(TTL: [^)]*\)/g, "(TTL)")
    : Array.isArray(v) ? v.map(steady)
    : v === null || typeof v !== "object" ? v
    : Object.fromEntries(Object.entries(v).filter(([k, x]) => k !== "ttl" && !(typeof x === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(x))).map(([k, x]) => [k, steady(x)]));
  const hashed = (rest) => canonical(Array.isArray(rest.limits) && rest.limits.includes("sha256 covers the answer without its read times and TTLs, so the same records give the same sha256.") ? steady(rest) : rest);
  const sha256 = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");

  const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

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

  /** Wires the check inside `root`. `show` takes a whole receipt; changing one word shows what a mismatch looks like. */
  function weigher(root) {
    const $ = (s) => root.querySelector(s);
    let receipt = null, tampered = false, turn = 0;
    async function weigh() {
      const mine = ++turn;
      const { sha256: claimed, ...rest } = receipt;
      if (tampered) rest.method = rest.method.replace(/\S+/, "Altered");
      const worked = await sha256(hashed(rest));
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
    $("[data-tamper]").addEventListener("click", () => { tampered = !tampered; weigh(); });
    return { show(r) { receipt = r; tampered = false; weigh(); }, stop() { turn++; } };
  }

  return { el, weigher };
})();
