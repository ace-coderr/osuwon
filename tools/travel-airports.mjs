// Writes miners/osuwon-travel/src/airports.ts: US airport codes and names from the weather miner's station list
// (Iowa Environmental Mesonet, public domain), with the airports of Alaska, Hawaii and the territories added by hand.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const stations = readFileSync(new URL("miners/osuwon-weather/src/stations.ts", root), "utf8");
const STATES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC PR VI GU".split(" "));
const title = (s) => s.replace(/\b(ARPT|AIRPORT)\b/gi, "").replace(/\s+/g, " ").trim().toLowerCase().replace(/(^|[\s/(.-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
const all = new Map();
for (const m of stations.matchAll(/(?:\\n|")([A-Z0-9]{3})\|([A-Z]{2})_ASOS\|[-0-9.]+\|[-0-9.]+\|\d+\|([^\\"]*)/g)) if (STATES.has(m[2]) && /^[A-Z]{3}$/.test(m[1])) all.set(m[1], title(m[3]));
for (const [code, name] of Object.entries({ ANC: "Anchorage Ted Stevens", FAI: "Fairbanks", JNU: "Juneau", KTN: "Ketchikan", HNL: "Honolulu Daniel K. Inouye", OGG: "Kahului, Maui", KOA: "Kona", LIH: "Lihue", ITO: "Hilo", SJU: "San Juan Luis Munoz Marin", BQN: "Aguadilla", PSE: "Ponce", STT: "St. Thomas", STX: "St. Croix", GUM: "Guam", SPN: "Saipan" })) all.set(code, name);
const lines = [...all].sort().map(([code, name]) => `${code}|${name}`);
writeFileSync(new URL("miners/osuwon-travel/src/airports.ts", root), `// Written by tools/travel-airports.mjs: ${lines.length} US airports by their three-letter code, one a line: code|name.\nexport const AIRPORTS = ${JSON.stringify(lines.join("\n"))};\n`);
console.log(lines.length, "airports");
