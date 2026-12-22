// Draws the scale mark as PNG icons and the share picture. Run by hand when the mark changes: SHARP=<path to sharp> node site/icons.mjs
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const sharp = (await import(pathToFileURL(process.env.SHARP).href)).default;
const dir = new URL("assets/icons/", import.meta.url);
const mark = `<g fill="none" stroke="#fff" stroke-linecap="round"><path d="M16 7v17M11 25h10M7 11h18" stroke-width="2.4"/><path d="M8 11v6M24 11v6" stroke-width="1.300"/></g><path d="M4 17a4 4 0 0 0 8 0zM20 17a4 4 0 0 0 8 0z" fill="#d49a3a"/>`;
const icon = (r) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${r}" fill="#171b45"/>${mark}</svg>`;
writeFileSync(new URL("icon.svg", dir), icon(6));
for (const s of [32, 180, 192, 512]) await sharp(Buffer.from(icon(s === 32 ? 6 : 0)), { density: 72 * (s / 32) }).resize(s, s).png().toFile(decodeURIComponent(new URL(`icon-${s}.png`, dir).pathname.slice(1)));
const ticks = Array.from({ length: 101 }, (_, i) => `<path d="M${i * 12} 630v-${i % 5 ? 22 : 44}" stroke="#d49a3a" stroke-width="2"/>`).join("");
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#171b45"/><svg x="760" y="110" width="380" height="380" viewBox="2 5 28 22">${mark}</svg><g fill="#fff" font-family="Archivo, Arial, sans-serif"><text x="80" y="250" font-size="110" font-weight="700">Osuwon</text><text x="84" y="330" font-size="42">Every answer says</text><text x="84" y="384" font-size="42">what it rests on</text></g>${ticks}</svg>`)).png().toFile(decodeURIComponent(new URL("share.png", dir).pathname.slice(1)));
