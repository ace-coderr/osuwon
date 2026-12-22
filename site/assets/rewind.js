// The Rewind date sliders, one per case. Every state is already in the page; this only shows the one for the chosen date.
(() => {
  for (const box of document.querySelectorAll("[data-rewind]")) {
    const scope = box.closest("[data-case]");
    const input = box.querySelector("input");
    const out = box.querySelector("output");
    const start = Date.parse(box.dataset.start);
    const set = () => {
      const at = new Date(start + Number(input.value) * 86400000);
      const day = at.toISOString().slice(0, 10);
      out.textContent = at.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
      input.setAttribute("aria-valuetext", out.textContent);
      for (const el of scope.querySelectorAll("[data-window]")) {
        const [from, to] = el.dataset.window.split(" ");
        el.hidden = day < from || day > to;
      }
      for (const el of scope.querySelectorAll("[data-since]")) el.hidden = day < el.dataset.since;
      for (const el of scope.querySelectorAll("[data-before]")) el.hidden = day >= el.dataset.before;
    };
    box.hidden = false;
    input.addEventListener("input", set);
    set();
  }
})();
