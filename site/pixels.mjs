// Osuwon's pixel pieces, all built from square "measurement cells": the scale mark, the dissolve edges, and the hash pictures.
export const COLOR = { black: "#0b0d08", paper: "#f3f4ee", night: "#14170f", acid: "#c3f53c", ink: "#eef0e6" };

/** The scale mark on a 9 by 9 grid: "#" is beam and stand, "o" is a pan. */
const ART = ["....#....", "#########", "#...#...#", "#...#...#", "ooo.#.ooo", "....#....", "....#....", "..#####..", "........."];
export const MARK_CELLS = ART.flatMap((row, y) => [...row].flatMap((c, x) => (c === "." ? [] : [{ x, y, pan: c === "o" }])));
export const markRects = (ink, extra = () => "") => MARK_CELLS.map((c, i) => `<rect x="${c.x}" y="${c.y}" width="1" height="1" fill="${c.pan ? COLOR.acid : ink}"${extra(c, i)}/>`).join("");

/** A small seeded generator, so the same build gives the same pictures. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${body}</svg>`;
const square = (x, y, s, fill) => `<rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${fill}"/>`;

/** The edge between two sections: cells of the next section's colour, thicker towards it, with a few acid ones. */
export function dissolve(fill, seed) {
  const rand = seeded(seed), S = 16, COLS = 90, fillAt = [0.1, 0.3, 0.6, 0.86];
  let body = "";
  fillAt.forEach((p, row) => {
    for (let col = 0; col < COLS; col++) {
      const r = rand();
      if (r < p) body += square(col * S, row * S, S, fill);
      else if (fill !== COLOR.acid && row > 0 && row < 3 && r > 0.95) body += square(col * S, row * S, S, COLOR.acid);
    }
  });
  return svg(COLS * S, fillAt.length * S, body);
}

/** Three tiles that together cover every cell. Faded one after another they make the picture dissolve. */
export function layers(fill) {
  const rand = seeded(7), S = 24, N = 8;
  const out = ["", "", ""];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[Math.floor(rand() * 3)] += square(x * S, y * S, S, fill);
  return out.map((body) => svg(N * S, N * S, body));
}

/** A SHA-256 drawn as 8 by 8 cells, one per hex digit, in four strengths. Equal hashes draw equal pictures. */
export function hashCells(hex, other) {
  const paths = ["", "", "", ""];
  let differ = "";
  for (let i = 0; i < 64; i++) {
    const d = `M${(i % 8) * 10} ${Math.floor(i / 8) * 10}h9v9h-9z`;
    paths[parseInt(hex[i], 16) >> 2] += d;
    if (other && other[i] !== hex[i]) differ += d;
  }
  return `<svg class="hashcells" viewBox="0 0 79 79" aria-hidden="true">${paths.map((d, i) => `<path class="l${i}" d="${d}"/>`).join("")}${other ? `<path class="differ" d="${differ}"/>` : ""}</svg>`;
}
