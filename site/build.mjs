// Builds the public site into site/dist from this repository's own records. No dependencies, no network.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DECISIONS, MCP_CALLS, MINERS, NODE, POOL_INTENTS, REPO, SUBMITTER } from "./content.mjs";
import { cells, esc, inline, markdown, table } from "./md.mjs";

const BASE = "/osuwon/";
const ORIGIN = "https://ace-coderr.github.io";
const root = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8").replace(/\r/g, "");
const json = (p) => JSON.parse(read(p));
const status = json("site/data/status.json");
const recorded = json("site/data/recorded.json");
const blob = (p) => `${REPO}/blob/main/${p}`;
const link = (href, text) => `<a href="${esc(href)}">${text}</a>`;
const sha = (text) => createHash("sha256").update(text).digest("hex");
const stamp = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
const version = (f) => `${BASE}assets/${f}?v=${sha(read(`site/assets/${f}`)).slice(0, 8)}`;

for (const m of MINERS) {
  m.slug = `osuwon-${m.key}`;
  m.hash = sha(read(`miners/${m.slug}/miner.yaml`));
  m.node = m.id ? status.miners[m.id] : null;
  m.rows = recorded[m.key];
  m.schemas = /^input_schema:/m.test(read(`miners/${m.slug}/miner.yaml`)) && /^output_schema:/m.test(read(`miners/${m.slug}/miner.yaml`));
}
const live = MINERS.filter((m) => m.node?.status === "active").length;
const states = POOL_INTENTS.map((t) => status.pool.intents.find((p) => p.intent === t));
const count = (list, s) => list.reduce((n, p) => n + (p.states.find(([k]) => k === s)?.[1] ?? 0), 0);
const poolTotal = states.reduce((n, p) => n + p.states.reduce((a, [, c]) => a + c, 0), 0);
const poolEligible = count(states, "eligible");
const poolAdmitted = count(states, "admitted");

const WORDS = { active: "Live", rejected: "Rejected by the node", pending: "Pending evaluation", deregistered: "Withdrawn" };
const chip = (m) => m.id
  ? `<span class="status s-${m.node.status}" data-status="${m.id}">${WORDS[m.node.status] ?? esc(m.node.status)}</span>`
  : `<span class="status s-none">Not registered</span>`;
const asked = (m) => m.node?.asked ? `Passed ${m.node.passed} of ${m.node.asked} graded question${m.node.asked === 1 ? "" : "s"}` : m.node?.status === "pending" ? "Not decided yet" : m.id ? "No question asked at the last attempt" : "Not tested by the node";
const readNote = `<p class="note" data-read>Status copied from the node on ${stamp(MINERS.find((m) => m.id).node.read_at)}.</p>`;

const NAV = [["", "Overview"], ["miners/", "Miners"], ["try/", "Try it"], ["evidence/", "Evidence"], ["sources/", "Sources"], ["use/", "Use it"]];
const MARK = `<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5v21M10 27h12M5 10h22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M1.5 17a4.5 4.5 0 0 0 9 0zM21.500 17a4.500 4.500 0 0 0 9 0z" fill="#d49a3a"/><path d="M6 10v7M26 10v7" stroke="currentColor" stroke-width="1.4"/></svg>`;

function page(path, { title, description, body, script = false }) {
  const url = ORIGIN + BASE + path;
  const csp = `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self' ${NODE} ${MINERS.filter((m) => !m.ai).map((m) => `https://${m.slug}.ace-won.workers.dev`).join(" ")}; base-uri 'none'; form-action 'none'`;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<title>${title}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}${BASE}assets/icons/share.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#171b45">
<link rel="icon" href="${BASE}assets/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="${BASE}assets/icons/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${BASE}assets/icons/icon-180.png">
<link rel="manifest" href="${BASE}site.webmanifest">
<link rel="preload" href="${BASE}assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${BASE}assets/fonts/martian-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${version("site.css")}">
<script src="${version("site.js")}" defer></script>${script ? `\n<script src="${version("try.js")}" defer></script>` : ""}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap bar">
<a class="brand" href="${BASE}">${MARK}<span>Osuwon</span></a>
<button class="menu" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav" aria-label="Main">${NAV.map(([p, t]) => `<a href="${BASE}${p}"${p === path || (p && path.startsWith(p)) ? ' aria-current="page"' : ""}>${t}</a>`).join("")}</nav>
</div></header>
<main id="main">
${body}
</main>
<footer><div class="wrap foot">
<div><p class="footname">${MARK}<span>Osuwon</span></p><p>Runs on the Telegraph test network with test tokens. Nothing here is legal, security or financial advice.</p></div>
<nav aria-label="Footer">${NAV.map(([p, t]) => `<a href="${BASE}${p}">${t}</a>`).join("")}<a href="${REPO}">Source code</a></nav>
</div></footer>
</body>
</html>
`;
  const dir = new URL(path === "404.html" ? "site/dist/" : `site/dist/${path}`, root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(path === "404.html" ? "404.html" : "index.html", dir), html);
}

const head = (h1, lead) => `<div class="wrap pagehead"><h1>${h1}</h1><p class="lead">${lead}</p></div>`;
const section = (title, inner, id = "") => `<section class="wrap"${id ? ` id="${id}"` : ""}><h2>${title}</h2>${inner}</section>`;

// ---------- the dial: one mark per miner built, the needle rests on how many are live
// The scale's numbers are drawn as lines, not set as text, so that screen readers and text copies do not read "0123456" as content.
const DIGITS = ["M5 0C2 0 0 3 0 8s2 8 5 8 5-3 5-8S8 0 5 0z", "M2 3L6 0V16", "M0 4C0-1 10-1 10 4C10 8 3 11 0 16H10", "M1 2C4-1 10 0 10 4C10 6 8 8 4 8C8 8 10 10 10 12C10 16 4 17 0 14", "M7 16V0L0 11H10", "M9 0H1L0 7C4 4 10 6 10 11S4 18 0 14", "M8 0C3 2 0 6 0 11a5 5 0 1 0 5-5C3 6 1 7 0 9", "M0 0H10L3 16", "M5 0a4 4 0 1 0 0 8 4 4 0 1 0 0-8zm0 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z", "M2 16C7 14 10 10 10 5a5 5 0 1 0-5 5c2 0 4-1 5-3"];
const N = MINERS.length;
const angle = (v) => -75 + (150 * v) / N;
const at = (a, r) => { const t = ((a - 90) * Math.PI) / 180; return [(200 + r * Math.cos(t)).toFixed(1), (205 + r * Math.sin(t)).toFixed(1)]; };
const ticks = Array.from({ length: N * 5 + 1 }, (_, i) => {
  const big = i % 5 === 0, a = angle(i / 5), [x1, y1] = at(a, 168), [x2, y2] = at(a, big ? 144 : 157);
  const [tx, ty] = at(a, 122);
  return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke-width="${big ? 4 : 1.6}"/>${big ? `<path class="num" transform="translate(${(tx - 5).toFixed(1)} ${(ty - 8).toFixed(1)})" d="${DIGITS[i / 5]}"/>` : ""}`;
}).join("");
const dial = `<div class="dial" data-dial="${N}" style="--a:${angle(live)}deg">
<div class="face"><svg viewBox="0 0 400 250" aria-hidden="true"><path class="plate" d="M8 205a192 192 0 0 1 384 0v24a14 14 0 0 1-14 14H22a14 14 0 0 1-14-14z"/><g class="ticks">${ticks}</g></svg><svg class="needle" viewBox="0 0 400 250" aria-hidden="true"><path d="M195.5 214 199 104h2l3.5 110z"/><circle class="hub" cx="200" cy="205" r="13"/></svg></div>
<p class="dialcap"><span class="big"><span data-live>${live}</span> of ${N} miners live.</span> <span data-read>Read from the node on ${stamp(MINERS.find((m) => m.id).node.read_at)}.</span></p></div>`;

// ---------- overview
page("", {
  title: "Osuwon: answers for AI agents that show their sources",
  description: "Six small services for AI agents on the Telegraph test network. Each answer names its sources, states its limits and carries a hash that shows whether it was altered after it was issued.",
  body: `<div class="hero"><div class="wrap herogrid"><div><h1>Every answer says what it rests on</h1>
<p class="lead"><span lang="yo">Òṣùwọ̀n</span> is Yoruba for a scale or measure. Osuwon is six small services, called miners, that answer AI agents on the Telegraph test network. Each answer names the sources it used, states its limits and carries a hash. A matching hash shows the answer has not been altered since it was issued, not that it is correct.</p>
<p class="actions"><a class="button" href="${BASE}try/">Try a miner</a><a href="${BASE}evidence/">See the receipts</a></p></div>${dial}</div></div>
${section("The six miners", `<ul class="tray">${MINERS.map((m) => `<li><a class="weight" href="${BASE}miners/${m.key}/">${m.name}</a><p>${m.does}</p><div>${chip(m)}<span class="sub"${m.id ? ` data-asked="${m.id}"` : ""}>${asked(m)}</span></div></li>`).join("")}</ul>
<p>Live means the node accepted the miner after testing it and can now send it questions. ${link(`${BASE}evidence/#decisions`, "Read each decision, including the rejections")}.</p>`)}
${section("Test questions we gave the network", `<div class="split"><div><p class="tally"><strong>${poolEligible}</strong> of ${poolTotal} rows eligible</p><p>${poolEligible === poolTotal ? "Every row we sent passed the node's checks and is now in use" : `${poolEligible} rows are in use, ${poolAdmitted} are admitted and waiting for the next freeze`}: 145 questions with a good and a bad answer, and 3 descriptions of where the truth can be looked up. The node uses this pool to grade miners.</p><p class="note">Counted from the node on ${stamp(status.pool.read_at)}.</p></div>${poolTable()}</div>`)}
${section("Built to be checked", `<ul class="plain"><li><strong>A changed answer shows.</strong> Every answer ends with a SHA-256 of its own content, and the ${link(`${BASE}try/`, "Try it page")} recomputes it in your browser. A match shows the answer has not been altered since it was issued, not that it is correct.</li><li><strong>Three of the six use no AI model.</strong> Threat, URL and CVE only look things up. Covenant and Extract read what they can by rule before asking a model. Classify always asks one.</li><li><strong>Licences are written down, doubts included.</strong> The ${link(`${BASE}sources/`, "Sources page")} says which terms are clear, which are uncertain, and which sources we turned down.</li></ul>`)}`,
});

function poolTable() {
  return table(["Intent", "Sent", "Admitted, waiting", "Eligible"], states.map((p) => [`<code>${p.intent.replace(/_/g, "_<wbr>")}</code>`, p.states.reduce((a, [, c]) => a + c, 0), count([p], "admitted"), count([p], "eligible")]), { cls: "nums count" });
}

// ---------- miners
const sourceList = (m) => `<ul class="plain">${m.sources.map(([s, l]) => `<li>${esc(s)}<span class="sub">${esc(l)}</span></li>`).join("")}</ul>`;
const facts = (m) => `<dl class="facts"><div><dt>Intent</dt><dd><code>${m.intent.replace(/_/g, "_<wbr>")}</code></dd></div><div><dt>Registration</dt><dd>${m.id ? link(`${NODE}/api/miners/${m.id}`, `No. ${m.id}`) : "None yet"}</dd></div><div><dt>Node's test</dt><dd${m.id ? ` data-asked="${m.id}"` : ""}>${asked(m)}</dd></div><div><dt>AI model</dt><dd>${m.model ?? "None"}</dd></div></dl>`;

page("miners/", {
  title: "The six Osuwon miners and their status",
  description: "What each Osuwon miner answers, whether the Telegraph node has accepted it, the sources and licences behind it, and its limits.",
  body: `${head("Miners", "Each one answers a single kind of question, which Telegraph calls an Intent. Status is read from the node when this page opens.")}<div class="wrap">${readNote}<div class="cards">${MINERS.map((m) => `<article class="card"><header><h2>${link(`${BASE}miners/${m.key}/`, m.name)}</h2>${chip(m)}</header><p>${m.does}</p>${facts(m)}<h3>Sources and licences</h3>${sourceList(m)}<h3>Limits</h3><ul>${m.limits.map((l) => `<li>${l}</li>`).join("")}</ul><p class="end">${link(`${BASE}miners/${m.key}/`, `See ${m.name}'s answers`)}</p></article>`).join("")}</div></div>`,
});

const SCHEMA = /input_schema is required/;
for (const m of MINERS) {
  const same = m.node && m.node.yaml_hash === m.hash;
  // Nothing about a rejection is written into the page of a miner that was not rejected: hidden words are still read by text copies.
  const reason = m.node?.status !== "rejected" ? (m.id ? `<div class="reason" data-reason="${m.id}" hidden></div>` : "") : `<div class="reason" data-reason="${m.id}"><h2>Why the node rejected it</h2><p data-schema${SCHEMA.test(m.node.reason ?? "") ? "" : " hidden"}>On 22 December the node began to require two extra descriptions in every miner's file: what goes in and what comes out. This miner's file did not have them, so it was turned away before any question was asked.${m.schemas ? " They have since been added to the file in the repository, which has not been submitted again yet." : " They have not been added yet."}</p><p>The node's words: <q data-words>${esc(m.node.reason ?? "")}</q></p></div>`;
  page(`miners/${m.key}/`, {
    title: `Osuwon ${m.name}: ${m.intent}`,
    description: m.does,
    body: `${head(m.name, m.does)}<div class="wrap detail"><div>${chip(m)}${facts(m)}${m.id ? readNote : ""}</div>${reason}</div>
${section(m.checks.title, `<p>${m.checks.note} Recorded on ${stamp(m.rows[0].receipt.generated_at)} from the running miner.</p>${table(m.checks.head, m.rows.map((r) => m.checks.row(r).map((c) => esc(c))), { cls: "answers" })}<p>${link(`${BASE}try/#${m.key}`, m.ai ? "Open the full recorded receipts" : "Ask it something yourself")}</p>`)}
${section("How it differs", `<p>${m.differs}</p><p>${link(blob(m.evidence[0]), m.evidence[1])}</p>`)}
<div class="wrap two"><section><h2>Sources and licences</h2>${sourceList(m)}</section><section><h2>Limits</h2><ul>${m.limits.map((l) => `<li>${l}</li>`).join("")}</ul></section></div>
${section("Files", `<ul class="plain"><li>${link(blob(`miners/${m.slug}/SPEC.md`), "Specification")}<span class="sub">Method, sources, answer fields and limits</span></li><li>${link(`https://raw.githubusercontent.com/ace-coderr/osuwon/main/miners/${m.slug}/miner.yaml`, "miner.yaml")}<span class="sub">The file the node reads. SHA-256 of the current file:</span><code class="hash">0x${m.hash}</code>${m.id ? (same ? `<span class="sub">Same as the hash registered with the node.</span>` : `<span class="sub">The node still holds the hash of the earlier file:</span><code class="hash">0x${m.node.yaml_hash}</code>`) : ""}</li><li>${link(blob(`miners/${m.slug}/src/index.ts`), "Source code")}</li></ul>`)}`,
  });
}

// ---------- try it
const TRY = {
  threat: { label: "Address, domain, file hash or CVE", examples: ["185.220.101.4", "8.8.8.8", "malware.wicar.org", "CVE-2024-3094"] },
  url: { label: "Link", examples: ["https://example.com/", "http://malware.wicar.org/data/eicar.com", "http://paypal.com@example.net/"] },
  cve: { label: "CVE identifier", examples: ["CVE-2024-3094", "CVE-2014-0160", "CVE-2021-44228"] },
};
const beam = `<svg class="beam" viewBox="0 0 320 150" role="img" aria-label="A balance: level when the two hashes match"><path class="post" d="M160 34v104M124 140h72"/><g class="arm"><path class="post" d="M50 40h220"/><g class="pan l"><path class="cord" d="M50 40 26 92M50 40l24 52"/><path class="dish" d="M18 92h64a32 20 0 0 1-64 0z"/></g><g class="pan r"><path class="cord" d="M270 40l-24 52M270 40l24 52"/><path class="dish" d="M238 92h64a32 20 0 0 1-64 0z"/></g></g><circle class="pivot" cx="160" cy="40" r="7"/></svg>`;
page("try/", {
  title: "Try an Osuwon miner and check its receipt",
  description: "Ask the Threat, URL and CVE miners a live question from your browser, or open recorded answers from the others, and recompute each receipt's hash.",
  script: true,
  body: `${head("Try it", "Threat, URL and CVE answer live. Covenant, Extract and Classify may use an AI model on a small free allowance, so this page shows answers recorded earlier instead.")}
<div class="wrap try"><div class="ask"><div class="tabs" role="group" aria-label="Miner">${MINERS.map((m) => `<button type="button" data-tab="${m.key}" aria-pressed="${m.key === "threat"}">${m.name}<span>${m.ai ? "recorded" : "live"}</span></button>`).join("")}</div>
${MINERS.filter((m) => !m.ai).map((m) => `<form data-miner="${m.key}" data-url="https://${m.slug}.ace-won.workers.dev${m.path}" data-param="${m.param}"${m.key === "threat" ? "" : " hidden"}><label for="q-${m.key}">${TRY[m.key].label}</label><div class="field"><input id="q-${m.key}" name="q" required maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(TRY[m.key].examples[0])}"><button class="button">Ask ${m.name}</button></div><div class="examples"><span>Examples</span>${TRY[m.key].examples.map((e) => `<button type="button" data-example>${esc(e)}</button>`).join("")}</div></form>`).join("")}
${MINERS.filter((m) => m.ai).map((m) => `<div data-miner="${m.key}" hidden><p>Recorded on ${stamp(m.rows[0].receipt.generated_at)}. Choose a question.</p><div class="recorded">${m.rows.map((r, i) => `<button type="button" data-row="${i}">${esc(r.question.replace(/ \(incumbent trap\)/, ""))}</button>`).join("")}</div></div>`).join("")}
<p class="note">A live question goes straight from your browser to the miner on Cloudflare. We keep the time, your IP address, the result code and your browser's name for a week. CVE instead keeps the time, IP address, CVE asked and score for 30 days.</p></div>
<div class="result" aria-live="polite"><div class="empty" data-empty><p>Ask a question and the receipt appears here.</p></div><article class="ticket" data-ticket hidden><header><p data-from></p><h2 data-answer></h2><p data-why></p></header><div data-rows></div>
<section class="weigh"><h3>Does the receipt match its hash?</h3>${beam}<p data-verdict></p><dl><dt>Hash on the receipt</dt><dd><code data-claimed></code></dd><dt>Hash worked out in your browser</dt><dd><code data-worked></code></dd></dl><button type="button" data-tamper>Change one word and weigh again</button><p class="note">A match shows the answer has not been altered since it was issued. It does not show that the answer is correct.</p></section>
<details><summary>Full receipt (JSON)</summary><pre tabindex="0" data-json></pre></details></article></div></div>
<noscript><p class="wrap">This page needs JavaScript. The ${link(`${BASE}use/`, "Use it page")} has commands you can run instead.</p></noscript>`,
});

// ---------- evidence
const md = read("MCP_EVIDENCE.md");
const own = md.slice(md.indexOf("## 6. Our three live miners")).split("\n").filter((l) => /^\| [XTU]\d \|/.test(l)).map(cells);
if (own.length !== 6 || own.some((r) => r.length !== 10)) throw new Error("the receipts table in MCP_EVIDENCE.md has changed shape");
const hash = (h) => `<code class="hash">${h.replace(/`/g, "")}</code>`;
const receipts = own.map((r) => [r[0], inline(r[1]), inline(r[3]), inline(r[4]), inline(r[5]), r[6], r[9], hash(r[7]), hash(r[8])]);
const pick = (file, start, width) => read(file).split("\n").filter((l) => start.test(l)).map((l) => cells(l).slice(0, width).map(inline));
const cpu = [...pick("evidence/cpu.md", /^\| osuwon-(covenant|extract|classify|cve) \| 30/, 5).map((r) => [...r, "20 December"]), ...pick("evidence/phase3.md", /^\| osuwon-(threat|url) \(/, 5).map((r) => [r[0].replace(/ \(.*/, ""), r[1], ...r.slice(2).map((c) => c.replace(" ms", "")), "21 December"])];
const neurons = [json("evidence/neurons-before.json"), json("evidence/neurons-after-escalating.json")];
const nrows = ["covenant", "extract", "classify"].filter((k) => neurons.every((n) => n[`osuwon-${k}`])).map((k) => { const [b, a] = neurons.map((n) => n[`osuwon-${k}`]); return [`osuwon-${k}`, a.requests, b.typical_per_request, a.typical_per_request, `${a.requests_without_model} of ${a.requests}`]; });
const cveRows = pick("evidence/cve-6665-attempt3.md", /^\| CVE-\d{4}-\d+( \(fixed question 4\))? \| \d{1,2}(\.\d)? \|/, 6).map((r) => [r[0].replace(/ \(.*/, ""), ...r.slice(1)]);
if (cpu.length !== 6 || cveRows.length !== 4 || !nrows.length) throw new Error("a measurement table has changed shape");

page("evidence/", {
  title: "Evidence: receipts, decisions and measurements for Osuwon",
  description: "Six paid calls with their receipt hashes, every decision the node made about our miners, the questions we contributed, and measured running costs.",
  body: `${head("Evidence", "What the network recorded about these miners, good and bad, and where each figure comes from.")}
<nav class="wrap onpage" aria-label="On this page"><a href="#receipts">Receipts</a><a href="#decisions">Node decisions</a><a href="#cve">The CVE rejections</a><a href="#pool">Test questions</a><a href="#cost">Running cost</a></nav>
${section("Paid calls to our live miners", `<p>On 22 December we asked our own three live miners two questions each through the Telegraph MCP, paying in test USDC. The hashes are the ones the node returned with each answer. We found no public page on the node that looks a receipt up by its hash.</p>${table(["Call", "Miner", "Asked", "Answer", "Fields the node read", "Cost", "Epoch", "receipt_hash", "signal_hash"], receipts, { cls: "receipts" })}<p>Call X2 lost the phone number's country code. That was a fault in Extract, fixed the same day; the call is shown as it happened. ${link(blob("MCP_EVIDENCE.md"), "All paid probes, including those of other miners")}</p>`, "receipts")}
${section("What the node decided", `<p>Every decision we have on record up to 22 December. Times are UTC. The ${link(`${BASE}miners/`, "Miners page")} reads the current status.</p>${table(["When", "Miner", "Decision", "Reason"], DECISIONS.map(([w, m, d, r]) => [w, m, `<span class="status s-${d === "Accepted" ? "active" : "rejected"}">${d}</span>`, r]))}<p>${link(blob("evidence/diagnosis-6718-6665.md"), "Diagnosis of the first rejections")}, ${link(blob("evidence/yaml-schema-rule.md"), "the new schema rule")}</p>`, "decisions")}
${section("The CVE rejections", `<p>The CVE miner was rejected twice on its answers. On 22 December we compared each score with the NVD, the CVE.org record and CISA. Wherever they give a version 3 score, it is the same as ours.</p>${table(["CVE", "NVD, version 3.1", "The CVE's own assigner", "CISA", "NVD, old version 2", "Osuwon"], cveRows)}<p>Another miner, number 6723, was tested about a minute after ours and passed 2 of 3, which was enough. When we asked it about the same three CVEs the next day, it gave the same scores as ours. The node does not say which reference it used, so we cannot say why ours matched only one. Our best guess is that some reference entries hold a different figure, such as the old version 2 score. That is a guess. ${link(blob("evidence/cve-6665-attempt3.md"), "The full comparison")}</p>`, "cve")}
${section("Test questions we contributed", `<p>${poolTotal} rows across ${POOL_INTENTS.length} Intents, sent on 20 and 21 December from one wallet. The CVE count includes 3 descriptions of truth sources. Counted from the node on ${stamp(status.pool.read_at)}.</p>${poolTable()}<p>${link(`${NODE}/api/evalpool/submissions/mine?submitter=${SUBMITTER}&intent_id=CVE_LOOKUP_CVSS`, "Our CVE rows, straight from the node")}, ${link(blob("evidence/pool.md"), "how the answers were checked")}</p>`, "pool")}
${section("Running cost", `<p>Everything runs on Cloudflare's free plan, which allows 10 milliseconds of processor time per request and 10,000 neurons, its unit of AI work, a day.</p><h3>Processor time, in milliseconds</h3>${table(["Miner", "Requests", "Median", "95th percentile", "Longest", "Measured"], cpu, { cls: "nums" })}<p>CVE goes over 10 milliseconds when it looks up an identifier for the first time; repeats took 1 to 4. Extract went over once. Covenant, Extract and Classify have been changed since they were timed. ${link(blob("evidence/cpu.md"), "Method and all timings")}, ${link(blob("evidence/phase3.md"), "Threat and URL timings")}</p><h3>AI work per request, in neurons</h3>${table(["Miner", "Inputs replayed", "Before", "After", "Needed no model"], nrows, { cls: "nums" })}<p>Typical use, estimated by replaying recorded inputs offline before and after rules and a smaller model were put first on 21 December. The “after” figure assumes the larger model is needed for whatever is left. ${link(blob("evidence/neurons-and-backup.md"), "How the allowance is protected")}</p>`, "cost")}`,
});

// ---------- sources
const parts = read("LICENSES.md").replace(/^# .*\n+This is an engineering reading.*\n+/, "## Looked at for other ideas (2026-12-20)\n\n").split(/^(?=## )/m);
const lic = [...parts.filter((p) => p.startsWith("## Used by")), ...parts.filter((p) => !p.startsWith("## Used by"))].join("\n");
page("sources/", {
  title: "Sources and licences behind Osuwon's answers",
  description: "The data sources and models we considered, whether its terms allow a paid service, and the ones we refused to use.",
  body: `${head("Sources and licences", "Our reading of each source's terms, including the ones we turned down and the ones we are unsure of. It is an engineering reading, not legal advice.")}<div class="wrap prose"><p class="note">Taken from ${link(blob("LICENSES.md"), "LICENSES.md")}. What the miners use comes first, then everything else we looked at, including for miners we did not build.</p>${markdown(lic, { shift: 0 })}</div>`,
});

// ---------- use it
const pre = (t) => `<div class="code"><button type="button" data-copy>Copy</button><pre tabindex="0"><code>${esc(t)}</code></pre></div>`;
const curls = MINERS.filter((m) => !m.ai).map((m) => [m, `curl "https://${m.slug}.ace-won.workers.dev${m.path}?${m.param}=${encodeURIComponent(TRY[m.key].examples[0])}"`]);
page("use/", {
  title: "Use Osuwon from an AI agent or the command line",
  description: "The exact Telegraph MCP calls an agent makes to reach Osuwon's live miners, and curl commands for the ones that need no model.",
  body: `${head("Use it", "An agent reaches the live miners through Telegraph's MCP server and pays per call in test USDC. Threat, URL and CVE can also be called directly, for free.")}
${section("1. Add Telegraph to your agent", `<p>Telegraph's setup command creates a test wallet for the agent. Replace <code>claude-code</code> with <code>cursor</code> or <code>claude-desktop</code> if you use those.</p>${pre("npx -y @telegraphprotocol/telegraph-protocol-mcp@latest setup --client claude-code")}<p>Each call is paid from an escrow balance, so the wallet needs test USDC first. ${link("https://anjoman.ai/docs/using/mcp-server", "Telegraph's own instructions")}</p>`)}
${section("2. Ask a miner by name", `<p>Use the tool <code>telegraph_ask_miner</code> with these arguments. These are calls we made ourselves; each cost $0.01 in test USDC, and the ${link(`${BASE}evidence/#receipts`, "receipts are on the Evidence page")}.</p>${MCP_CALLS.map((c) => { const m = MINERS.find((x) => x.slug === c.miner); return `<h3>${m.name} ${chip(m)}</h3>${pre(JSON.stringify(c, null, 2))}`; }).join("")}<p>Only a live miner can be reached this way. When we named a rejected one, the node answered <code>miner_not_found</code>.</p>`)}
${section("Call a miner directly", `<p>Threat, URL and CVE answer anyone, up to a limit per minute, with no key and no payment. This works whatever their status on the network. It does not produce a Telegraph receipt, only the miner's own.</p>${curls.map(([m, c]) => `<h3>${m.name}</h3>${pre(c)}`).join("")}`)}
${section("Read the answer", `<p>Every miner replies with the same outer shape. The answer is in <code>result</code>.</p>${table(["Field", "What it holds"], [["<code>result</code>", "The answer, in the fields the Intent asks for"], ["<code>sources</code>", "Each source used, with its link, date and licence"], ["<code>limits</code>", "What this answer does not cover"], ["<code>method</code>", "How it was worked out"], ["<code>sha256</code>", "SHA-256 of all the other fields, as JSON with sorted keys and no spaces. A match shows the answer has not been altered since it was issued, not that it is correct"]])}<p>A failed request returns <code>error.code</code>, a message, and <code>retryable</code>, which says whether asking again may help.</p>`)}`,
});

page("404.html", { title: "Page not found: Osuwon", description: "This page does not exist.", body: `${head("Page not found", `Nothing is weighed here. ${link(BASE, "Go to the overview")}.`)}` });

// ---------- files
const dist = new URL("site/dist/", root);
cpSync(new URL("site/assets/", root), new URL("assets/", dist), { recursive: true });
mkdirSync(new URL("data/", dist), { recursive: true });
for (const f of ["status.json", "recorded.json"]) writeFileSync(new URL(`data/${f}`, dist), JSON.stringify(json(`site/data/${f}`)));
const paths = ["", "miners/", ...MINERS.map((m) => `miners/${m.key}/`), "try/", "evidence/", "sources/", "use/"];
writeFileSync(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${ORIGIN}${BASE}${p}</loc></url>`).join("")}</urlset>\n`);
writeFileSync(new URL("site.webmanifest", dist), JSON.stringify({ name: "Osuwon", short_name: "Osuwon", start_url: BASE, scope: BASE, display: "browser", background_color: "#eef1f5", theme_color: "#171b45", icons: [192, 512].flatMap((s) => [{ src: `${BASE}assets/icons/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" }, { src: `${BASE}assets/icons/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "maskable" }]) }));
writeFileSync(new URL(".nojekyll", dist), "");
console.log("built", paths.length + 1, "pages;", live, "live;", poolEligible, "of", poolTotal, "eligible");
