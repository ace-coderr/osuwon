// Writes miners/osuwon-knowledge/src/pages.ts: the address, title and headings of each page of Telegraph's documentation,
// and nothing else of its text. Reads the public source repository; a folder of copies may be given instead.
import { readFileSync, writeFileSync } from "node:fs";

const RAW = "https://raw.githubusercontent.com/telegraphprotocol/telegraph-docs/main/";
const local = process.argv[2];
const read = async (path) => (local ? readFileSync(`${local}/${path}`, "utf8") : (await fetch(RAW + path)).text());
const summary = await read("SUMMARY.md");
const paths = [...new Set([...summary.matchAll(/\(([^)\s]+)\.md\)/g)].map((m) => m[1]))];
const pages = [];
for (const path of paths) {
  const lines = (await read(`${path}.md`)).replace(/\r/g, "").replace(/^```[\s\S]*?^```/gm, "").split("\n");
  const clean = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_]/g, "").trim();
  const title = clean(lines.find((l) => l.startsWith("# "))?.slice(2) ?? path);
  pages.push([path, title, lines.filter((l) => /^#{2,3} /.test(l)).map((l) => clean(l.replace(/^#+ /, ""))).join("; ")]);
}
writeFileSync(new URL("../miners/osuwon-knowledge/src/pages.ts", import.meta.url), `// Written by tools/knowledge-index.mjs: ${pages.length} pages as [address, title, headings]. No other text of the documentation is kept.\nexport const PAGES: readonly (readonly [string, string, string])[] = ${JSON.stringify(pages, null, 1)};\n`);
console.log(pages.length, "pages");
