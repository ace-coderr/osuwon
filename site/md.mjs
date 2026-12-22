// A small Markdown renderer: the headings, paragraphs, lists and tables the repository's own files use. Everything is escaped first.
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function inline(text) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  let s = text.replace(/`([^`]+)`/g, (_, c) => keep(`<code>${esc(c)}</code>`));
  s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, t, u) => keep(`<a href="${esc(u)}">${esc(t)}</a>`));
  s = s.replace(/https?:\/\/[^\s,)|]+[^\s,.)|]/g, (u) => keep(`<a href="${esc(u)}">${esc(u.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>`));
  s = esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\*([^*\s][^*]*)\*/g, "<em>$1</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
}

export const cells = (line) => line.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim());

/** Rows are arrays of ready HTML. On a narrow screen each row becomes a block, so every cell carries its column name. */
export function table(head, rows, { caption = "", cls = "" } = {}) {
  return `<table role="table"${cls ? ` class="${cls}"` : ""}>${caption ? `<caption>${caption}</caption>` : ""}<thead role="rowgroup"><tr role="row">${head.map((h) => `<th role="columnheader" scope="col">${h}</th>`).join("")}</tr></thead><tbody role="rowgroup">${rows
    .map((r) => `<tr role="row">${r.map((c, i) => `<td role="cell" data-label="${esc(String(head[i]).replace(/<[^>]+>/g, ""))}"><span>${c}</span></td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export function markdown(source, { shift = 0 } = {}) {
  const lines = source.replace(/\r/g, "").split("\n");
  const out = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,5}) (.*)/.exec(line);
    if (h) { const n = Math.min(6, h[1].length + shift); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
    if (line.startsWith("|")) {
      const block = [];
      while (i < lines.length && lines[i].startsWith("|")) block.push(lines[i++]);
      out.push(table(cells(block[0]).map(inline), block.slice(2).map((l) => cells(l).map(inline))));
      continue;
    }
    if (/^- /.test(line)) {
      const items = [];
      while (i < lines.length && (/^- /.test(lines[i]) || /^\s+\S/.test(lines[i]) || (!lines[i].trim() && /^- /.test(lines[i + 1] ?? "")))) {
        if (/^- /.test(lines[i])) items.push(lines[i].slice(2)); else if (lines[i].trim()) items[items.length - 1] += " " + lines[i].trim();
        i++;
      }
      out.push(`<ul>${items.map((t) => `<li>${inline(t)}</li>`).join("")}</ul>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,5} |\||- )/.test(lines[i])) para.push(lines[i++].trim());
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }
  return out.join("\n");
}
