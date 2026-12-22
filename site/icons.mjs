// Draws the pixel scale mark as PNG icons and the share picture. Run by hand when the mark changes: SHARP=<path to sharp's dist/index.mjs> node site/icons.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COLOR, markRects, seeded } from "./pixels.mjs";
const sharp = (await import(pathToFileURL(process.env.SHARP).href)).default;
const dir = new URL("assets/icons/", import.meta.url);
// The mark is 9 wide and 8 tall; the box leaves room round it, more on app icons so a round mask does not cut it.
const icon = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad - 0.5} ${9 + 2 * pad} ${9 + 2 * pad}" shape-rendering="crispEdges"><rect x="${-pad}" y="${-pad - 0.5}" width="${9 + 2 * pad}" height="${9 + 2 * pad}" fill="${COLOR.black}"/>${markRects(COLOR.ink)}</svg>`;
writeFileSync(new URL("icon.svg", dir), icon(1));
for (const [s, pad] of [[32, 0.5], [180, 2], [192, 2], [512, 2]]) await sharp(Buffer.from(icon(pad)), { density: (72 * s) / (9 + 2 * pad) }).resize(s, s).png().toFile(fileURLToPath(new URL(`icon-${s}.png`, dir)));
const rand = seeded(11);
let edge = "";
for (let row = 0; row < 4; row++) for (let col = 0; col < 50; col++) if (rand() < [0.08, 0.25, 0.55, 0.85][row]) edge += `<rect x="${col * 24}" y="${534 + row * 24}" width="24" height="24" fill="${COLOR.acid}"/>`;
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="${COLOR.black}"/><svg x="800" y="120" width="324" height="324" viewBox="0 0 9 9" shape-rendering="crispEdges">${markRects(COLOR.ink)}</svg><g fill="${COLOR.ink}" font-family="Archivo, Arial, sans-serif"><text x="80" y="220" font-size="112" font-weight="800">Osuwon</text><text x="84" y="320" font-size="44">Every answer says</text><text x="84" y="378" font-size="44">what it rests on.</text></g>${edge}</svg>`)).png().toFile(fileURLToPath(new URL("share.png", dir)));
console.log("icons drawn");
