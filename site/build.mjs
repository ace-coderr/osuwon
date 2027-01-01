import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { DECISIONS, MCP_CALLS, MINERS, NODE, UPTIME, POOL_INTENTS, READS, PAID_NOTE, REPO, SUBMITTER, USED_BY } from "./content.mjs";
import { cells, esc, inline, markdown, table } from "./md.mjs";
import { COLOR, dissolve, hashCells, layers, markRects, seeded } from "./pixels.mjs";
import { rewindPage } from "./rewind.mjs";
import { CASES, linkCase } from "../miners/osuwon-footing/src/rewind.ts";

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

const WORD = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
const word = (n) => WORD[n] ?? String(n);
const Word = (n) => word(n).replace(/^./, (c) => c.toUpperCase());
const andList = (list) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0]);
const ALL = MINERS.length;
/** Miners that answer anyone's browser, and those shown as recorded answers because they may use a model. */
const OPEN = andList(MINERS.filter((m) => !m.ai).map((m) => m.name));
const MODELLED = andList(MINERS.filter((m) => m.ai).map((m) => m.name));

for (const m of MINERS) {
  m.slug = `osuwon-${m.key}`;
  // A submitted miner has no number written here: it is the one the node gave, once it gives one.
  if (!m.id) m.id = Number(Object.keys(status.miners).find((id) => status.miners[id].slug === m.slug)) || undefined;
  m.hash = sha(read(`miners/${m.slug}/miner.yaml`));
  m.node = m.id ? status.miners[m.id] : null;
  m.rows = recorded[m.key];
  m.schemas = /^input_schema:/m.test(read(`miners/${m.slug}/miner.yaml`)) && /^output_schema:/m.test(read(`miners/${m.slug}/miner.yaml`));
}
const live = MINERS.filter((m) => m.node?.status === "active").length;
// only the Intents we have sent a row to
const states = POOL_INTENTS.map((t) => status.pool.intents.find((p) => p.intent === t)).filter((p) => p?.states.length);
const count = (list, s) => list.reduce((n, p) => n + (p.states.find(([k]) => k === s)?.[1] ?? 0), 0);
const poolTotal = states.reduce((n, p) => n + p.states.reduce((a, [, c]) => a + c, 0), 0);
const poolEligible = count(states, "eligible");
const poolAdmitted = count(states, "admitted");

const WORDS = { active: "Live", rejected: "Rejected by the node", pending: "Registered, waiting for validation", deregistered: "Withdrawn" };
/** The words for a miner's status on the node. site.js says the same when it reads the node again. */
const state = (m, s) => (m.rejectedBefore && s === "pending" ? "Resubmitted, waiting for the node" : WORDS[s]);
const marks = (m) => (m.rejectedBefore ? " data-again" : "");
/** A first rejection, kept whatever has happened since. */
const firstRejection = (m) => {
  if (!m.turnedDown) return "";
  const rejected = m.node?.status === "rejected", again = rejected && m.node.updated_at >= m.resubmitted;
  return [m.turnedDown, `It was resubmitted on ${dayMonth(m.resubmitted)} with the same file${again ? " and rejected again" : ""}.`, rejected ? "It is not part of the network. The service itself still answers direct calls." : ""].filter(Boolean).join(" ");
};
const chip = (m) => m.id
  ? `<span class="status s-${m.node.status}" data-status="${m.id}"${marks(m)}>${state(m, m.node.status) ?? esc(m.node.status)}</span>`
  : m.submitted
    ? `<span class="status s-pending">Submitted, not listed yet</span>`
    : `<span class="status s-none">Not registered yet</span>`;
const asked = (m) => m.node?.asked ? `Passed ${m.node.passed} of ${m.node.asked} graded question${m.node.asked === 1 ? "" : "s"}` : m.node?.status === "pending" ? "Not decided yet" : m.node?.status === "active" ? (m.node.ranking || m.node.state === "inconclusive" ? "Accepted with no graded question" : "Live, not yet graded") : m.id ? "No question asked at the last attempt" : m.submitted ? "Not listed by the node yet" : "Not tested by the node";
const readNote = `<p class="note" data-read>Status copied from the node on ${stamp(MINERS.find((m) => m.id).node.read_at)}.</p>`;

/** The motif: a row of cells, filled to show how many out of how many. The words beside it say the same. */
const meter = (k, n, attrs = "") => `<span class="meter" aria-hidden="true"${attrs}>${Array.from({ length: n }, (_, i) => `<i${i < k ? ` class="on" style="--i:${i}"` : ""}></i>`).join("")}</span>`;
const score = (m) => meter(m.node?.passed ?? 0, m.node?.asked ?? 0, m.id ? ` data-meter="${m.id}"` : "");
const ordinal = (n) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;
const history = (m) => (m.history ? `<p class="note">${m.history}</p>` : "");
const zone = (to) => `<div class="zone to-${to}" aria-hidden="true"></div>`;

const REWINDS = Object.entries(json("miners/osuwon-footing/src/rewind.json").incidents);
const REWIND = REWINDS.length > 0;
const NAV = [["", "Overview"], ["miners/", "Miners"], ["try/", "Try it"], ...(REWIND ? [["rewind/", "Rewind"]] : []), ["map/", "Supplier map"], ["evidence/", "Evidence"], ["sources/", "Sources"], ["use/", "Use it"]];
const mark = (cls = "mark") => `<svg class="${cls}" viewBox="0 0 9 9" aria-hidden="true" shape-rendering="crispEdges">${markRects("currentColor")}</svg>`;

// Runs before the page is drawn, so the intro and the arrival dissolve never flash. Allowed by its hash in the security policy.
const EARLY = `(function(d){var h=d.documentElement;h.className="js";var t;try{t=localStorage.getItem("osuwon-theme")}catch(e){}h.setAttribute("data-theme",t==="dark"||t==="light"?t:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");try{if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;if(h.hasAttribute("data-home")&&!localStorage.getItem("osuwon-seen")){h.classList.add("first")}else if(d.referrer.indexOf(location.origin+"${BASE}")===0){h.classList.add("arrive")}localStorage.setItem("osuwon-seen","1")}catch(e){}})(document)`;
const EARLY_HASH = `'sha256-${createHash("sha256").update(EARLY).digest("base64")}'`;

function page(path, { title, description, body, script = false, home = false }) {
  const url = ORIGIN + BASE + path;
  const csp = `default-src 'none'; script-src 'self' ${EARLY_HASH}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self'; manifest-src 'self'; connect-src 'self' ${NODE} ${new URL(UPTIME).origin} ${MINERS.filter((m) => !m.ai).map((m) => `https://${m.slug}.ace-won.workers.dev`).join(" ")}; base-uri 'none'; form-action 'none'`;
  const html = `<!doctype html>
<html lang="en"${home ? " data-home" : ""}>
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
<meta name="theme-color" content="${COLOR.black}">
<link rel="icon" href="${BASE}assets/icons/icon.svg" type="image/svg+xml">
<link rel="icon" href="${BASE}assets/icons/icon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="${BASE}assets/icons/icon-180.png">
<link rel="manifest" href="${BASE}site.webmanifest">
<link rel="preload" href="${BASE}assets/fonts/archivo-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${BASE}assets/fonts/martian-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${version("site.css")}">
<script>${EARLY}</script>
<script src="${version("site.js")}" defer></script>${[].concat(script || []).map((f) => `\n<script src="${version(f)}" defer></script>`).join("")}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>${home ? intro : ""}
<header class="top"><div class="wrap"><div class="bar step">
<a class="brand" href="${BASE}">${mark()}<span>Osuwon</span></a>
<button class="menu" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
<nav id="nav" aria-label="Main">${NAV.map(([p, t]) => `<a href="${BASE}${p}"${p === path || (p && path.startsWith(p)) ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<button type="button" class="theme" data-theme-toggle aria-pressed="false"><i aria-hidden="true"></i><span>Dark mode</span></button><a class="button small" href="${BASE}use/#agent">Use from your agent</a></nav>
</div></div></header>
<main id="main">
${body}
</main>
<footer><div class="wrap foot">
<div><p class="footname">${mark()}<span>Osuwon</span></p><p>Runs on the Telegraph test network with test tokens; not legal, security or financial advice.</p></div>
<nav aria-label="Footer">${NAV.map(([p, t]) => `<a href="${BASE}${p}">${t}</a>`).join("")}<a href="${REPO}">Source code on GitHub</a><a href="https://x.com/osuwon_xyz">Osuwon on X</a></nav>
</div></footer>
</body>
</html>
`;
  const dir = new URL(path === "404.html" ? "site/dist/" : `site/dist/${path}`, root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL(path === "404.html" ? "404.html" : "index.html", dir), html);
}

const pagehead = (h1, lead, extra = "") => `<div class="band dark pagehead"><div class="wrap"><h1>${h1}</h1><p class="lead">${lead}</p>${extra}</div></div>${zone("paper")}`;
const head = (h1, lead) => pagehead(h1, lead);
const section = (title, inner, id = "") => `<section class="wrap"${id ? ` id="${id}"` : ""}><h2>${title}</h2>${inner}</section>`;
const sourceList = (m) => `<ul class="plain">${m.sources.map(([s, l, licence]) => `<li>${esc(s)}<span class="sub">${esc(l)}${licence ? ` · ${link(licence, "licence")}` : ""}</span></li>`).join("")}</ul>`;
/** Parts shown one at a time under their names. Without JavaScript they are all shown, each with its name as a heading. */
const tabbed = (label, panes, cls = "") => `<div class="tabbed${cls}" data-tabs="${label}">${panes.map(([name, inner]) => `<section data-pane="${name}"><h4 class="panehead">${name}</h4>${inner}</section>`).join("")}</div>`;

// ---------- the intro: first visit to the home page only. The cells fly into the mark, then the screen dissolves.
const scatter = seeded(3);
const intro = `<div class="intro"><div class="veil v1"></div><div class="veil v2"></div><div class="veil v3"></div>
<svg class="assemble" viewBox="0 0 9 9" aria-hidden="true">${markRects(COLOR.ink, (c, i) => ` style="--x:${(scatter() * 14 - 7).toFixed(1)}px;--y:${(scatter() * 14 - 7).toFixed(1)}px;--d:${(i % 9) * 25}ms"`)}</svg>
<button type="button" data-skip>Skip intro</button></div>`;

function poolTable() {
  return table(["Intent", "Sent", "Eligible", "Admitted, waiting", "Held", "Rejected"], states.map((p) => [`<code>${p.intent.replace(/_/g, "_<wbr>")}</code>`, p.states.reduce((a, [, c]) => a + c, 0), count([p], "eligible"), count([p], "admitted"), count([p], "quarantine"), count([p], "rejected")]), { cls: "nums count" });
}

// ---------- the miners' own records, used on the home page and the console
const MAP_EXAMPLES = ["Woolworths", "Inghams", "Metcash", "Coles", "Endeavour Group"];
const FOOTING = "https://osuwon-footing.ace-won.workers.dev/footing";

/** The check of a receipt against its own hash, on Try it and on the supplier map. */
const WEIGH = `<section class="weigh"><h4>Does the receipt match its hash?</h4><div class="grids"><figure><div data-grid="claimed"></div><figcaption>On the receipt</figcaption></figure><figure><div data-grid="worked"></div><figcaption>Worked out in your browser</figcaption></figure></div><p data-verdict></p><dl><dt>Hash on the receipt</dt><dd><code data-claimed></code></dd><dt>Hash worked out here</dt><dd><code data-worked></code></dd></dl><button type="button" data-tamper>Change one word and check again</button><p class="note">A match shows the answer has not been altered since it was issued. It does not show that the answer is correct.</p></section>
<details><summary>Full receipt (JSON)</summary><pre tabindex="0" aria-label="Full receipt (JSON)" data-json></pre></details>`;

/** The answer card of the console. The same names as the map's check, so one script fills both. */
const TICKET = `<article class="ticket step" data-ticket hidden><header><p data-from></p><h3 data-answer></h3><p data-why></p></header>
<div class="hashline"><figure><div data-grid="claimed"></div><figcaption>Receipt</figcaption></figure><figure><div data-grid="worked"></div><figcaption>Yours</figcaption></figure><p data-verdict></p><button type="button" data-tamper>Change one word and check again</button></div>
${tabbed("Parts of this answer", [["Details", "<div data-rows></div>"], ["Sources", "<div data-sources></div>"], ["Limits", "<div data-limits></div>"], ["Receipt", `<p>Your browser works the hash out again from the answer and compares it with the one on the receipt.</p><dl class="hashes"><dt>Hash on the receipt</dt><dd><code data-claimed></code></dd><dt>Hash worked out here</dt><dd><code data-worked></code></dd></dl><p class="note">A match shows the answer has not been altered since it was issued. It does not show that the answer is correct.</p><h4>Full receipt (JSON)</h4><pre tabindex="0" aria-label="Full receipt (JSON)" data-json></pre>`]])}</article>`;

/** One miner's live form. A miner with two kinds of question offers the choice first. */
function form(m) {
  const t = TRY[m.key], ways = t.other ? [{ param: m.param, choice: t.choice, label: t.label, examples: t.examples }, t.other] : [];
  const examples = (list, attrs = "") => `<div class="examples"${attrs}><span>Examples</span>${list.map((e) => `<button type="button" data-example>${esc(e)}</button>`).join("")}</div>`;
  const choice = ways.length ? `<fieldset class="choice"><legend>Ask by</legend>${ways.map((w, i) => `<label><input type="radio" name="by-${m.key}" value="${w.param}" data-label="${esc(w.label)}"${i ? "" : " checked"}> ${w.choice}</label>`).join("")}</fieldset>` : "";
  return `<form data-miner="${m.key}" data-url="https://${m.slug}.ace-won.workers.dev${m.path}" data-param="${m.param}"${t.fixed ? ` data-fixed="${esc(JSON.stringify(t.fixed))}"` : ""}${m.key === "threat" ? "" : " hidden"}>${choice}<label for="q-${m.key}">${t.label}</label><div class="field"><input id="q-${m.key}" name="q" required maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(t.examples[0])}"><button class="button">Ask ${m.name}</button></div>${ways.length ? ways.map((w, i) => examples(w.examples, ` data-for="${w.param}"${i ? " hidden" : ""}`)).join("") : examples(t.examples)}</form>`;
}

const TRY = {
  threat: { label: "Address, domain, file hash or CVE", examples: ["185.220.101.4", "8.8.8.8", "malware.wicar.org", "CVE-2024-3094"] },
  url: { label: "Link", examples: ["https://example.com/", "http://malware.wicar.org/data/eicar.com", "http://paypal.com@example.net/"] },
  cve: { label: "CVE identifier", examples: ["CVE-2024-3094", "CVE-2014-0160", "CVE-2021-44228"] },
  cert: { label: "Domain name", examples: ["expired.badssl.com", "github.com", "self-signed.badssl.com", "google.com"] },
  krona: { label: "Currency", examples: ["SEK", "USD/SEK"] },
  footing: { label: "1 to 6 domain names, with commas", examples: ["nab.com.au,auspost.com.au", "homeaffairs.gov.au", "bunnings.com.au,coles.com.au"], choice: "Domain names", other: { param: "organisation", choice: "Company name", label: "Company name", examples: MAP_EXAMPLES } },
  registry: { label: "Company name, LEI or register number", examples: ["Tesco PLC", "Nestlé SA", "HWUPKR0MPOU8FGXBT394"] },
  almanac: { label: "City, or latitude,longitude", examples: ["London", "Paris, Texas", "59.91,10.75"] },
  citation: { label: "Topic, title or DOI", examples: ["graph neural networks for drug discovery", "10.1016/S0140-6736(97)11096-0"] },
  mailguard: { label: "Email domain", examples: ["google.com", "example.com", "gov.uk"] },
  storm: { label: "City, latitude,longitude, or a question", examples: ["Houston", "Oslo", "Lagos"] },
  forecast: { label: "City, latitude,longitude, or a question", examples: ["Accra", "Will it rain in Lisbon today?", "Bergen"] },
  screening: { label: "Name of a person, company or vessel", examples: ["Banco Nacional de Cuba", "Vladimir Putin", "John Smith"] },
  unemployment: { label: "Country", examples: ["Nigeria", "United Kingdom", "Kenya"], fixed: { indicator: "unemployment rate" } },
  filings: { label: "Listed company or ticker, last 12 months", examples: ["Apple", "Boeing"], fixed: { period: "last 12 months" } },
  gas: { label: "Chain", examples: ["base", "ethereum", "polygon"] },
  balance: { label: "Address or ENS name, on Ethereum", examples: ["0x00000000219ab540356cBB839Cbe05303d7705Fa", "ens.eth"], fixed: { chain: "ethereum" } },
  supply: { label: "Token and chain", examples: ["USDC on Base", "DAI", "USDT on Ethereum"] },
  hashprice: { label: "Bitcoin block height", examples: ["880000", "840000", "700000"] },
  weather: { label: "City, on 1 July 2025", examples: ["New York", "Sydney", "Toronto"], fixed: { date: "2025-07-01" } },
  sla: { label: "Service, over the last 30 days", examples: ["GitHub Actions", "Slack", "Cloud Storage"], fixed: { period: "last 30 days" } },
  sensor: { label: "Station id, for temperature", examples: ["KJFK", "KSEA", "44013"], fixed: { metric: "temperature" } },
  gridprice: { label: "CAISO node or hub, this hour", examples: ["NP15", "SP15", "PG&E"] },
  travel: { label: "US airport, city or route", examples: ["ATL", "New York", "JFK-LAX"] },
  currency: { label: "Amount in US dollars, converted to naira", examples: ["100", "2500", "1000000"], fixed: { from_currency: "USD", to_currency: "NGN" } },
  knowledge: { label: "A question about Telegraph", examples: ["How do I register a miner on Telegraph?", "What is a validator?", "What is x402?"] },
  lookalike: { label: "Address to compare with vitalik.eth's, on Ethereum", examples: ["0xD8DA6Bf200000000000000000000000000A96045", "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"], fixed: { intended_address: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", chain: "ethereum" } },
  payee: { label: "Destination to check for vitalik.eth, on Ethereum", examples: ["0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", "0x000000000000000000000000000000000000dEaD"], fixed: { recipient: "vitalik.eth", chain: "ethereum" } },
  tx: { label: "Transaction hash, on Ethereum", examples: ["0x5c504ed432cb51138bcf09aa5e8a410dd4a1e204ef84bfed1be16dfba1b22060"], fixed: { chain: "ethereum" } },
};

const trying = (m) => { if (m.waiting) return m.waiting; const way = m.ai ? "recorded" : "answers here"; return m.node?.status === "rejected" ? `${way}, rejected by the node` : m.ai ? way : m.node?.status === "active" ? "live" : way; };

/** The console. Miners that use no model answer live; on the Try it page the others show recorded receipts. */
function consoleHtml(full) {
  const shown = MINERS.filter((m) => full || !m.ai);
  return `<div class="try"><div class="ask"><div class="tabs" role="group" aria-label="Miner">${shown.map((m) => `<button type="button" data-tab="${m.key}" aria-pressed="${m.key === "threat"}">${m.name}<span${m.id ? ` data-trying="${m.id}"` : ""} data-way="${m.waiting ?? (m.ai ? "recorded" : "answers here")}">${trying(m)}</span></button>`).join("")}</div>
${shown.filter((m) => !m.ai).map(form).join("")}
${shown.filter((m) => m.ai).map((m) => `<div data-miner="${m.key}" hidden><p>Recorded on ${stamp(m.rows[0].receipt.generated_at)}. Choose a question.</p><div class="recorded">${m.rows.map((r, i) => `<button type="button" data-row="${i}">${esc(r.question.replace(/ \(incumbent trap\)/, ""))}</button>`).join("")}</div></div>`).join("")}
<p class="note">A live question goes straight from your browser to the miner on Cloudflare. We keep the time, your IP address, the result code and your browser's name for a week. CVE instead keeps the time, IP address, CVE asked and score for 30 days.</p></div>
<div class="result" aria-live="polite"><div class="empty step" data-empty><p>Ask a question and the receipt appears here.</p></div>${TICKET}</div></div>`;
}

// ---------- the paid calls, from the record of them
// Every paid call to one of our own miners, from every receipts table: its columns are found by name, its date is in the heading above it.
const md = read("MCP_EVIDENCE.md");
const COLUMNS = ["#", "Miner (registration)", "Intent", "Input", "Output (answer)", "Parse marks (`field_status`)", "Cost", "receipt_hash", "signal_hash", "Epoch"];
const own = [];
let day, columns;
for (const line of md.split(/\r?\n/)) {
  if (line.startsWith("## ")) day = line.match(/\d{4}-\d\d-\d\d/)?.[0];
  if (!line.startsWith("|")) { columns = null; continue; }
  const row = cells(line);
  if (row.includes("receipt_hash")) { columns = row; continue; }
  if (!columns || !row[columns.indexOf("Miner (registration)")]?.startsWith("osuwon-")) continue;
  const values = COLUMNS.map((c) => row[columns.indexOf(c)] ?? (c.startsWith("Parse marks") ? "Not noted" : undefined));
  if (!day || row.length !== columns.length || values.includes(undefined)) throw new Error(`a receipts table in MCP_EVIDENCE.md has changed shape at call ${row[0]}`);
  own.push(Object.assign(values, { day }));
}
// A call of ours in a table this cannot read must not drop out of the count unnoticed.
if (!own.length || own.length !== md.match(/^\|[^|\n]+\| osuwon-/gm).length) throw new Error("not every paid call to our miners was read from MCP_EVIDENCE.md");
const ownMiners = new Set(own.map((r) => r[1].replace(/ \(.*/, ""))).size;
const dayMonth = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const [first, last] = [own.map((r) => r.day).sort()[0], own.map((r) => r.day).sort().at(-1)];
const WHEN = first === last ? `on ${dayMonth(first)}` : `from ${first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8)) : dayMonth(first)} to ${dayMonth(last)}`;

// ---------- overview
const recordedRow = (key, pick = () => true) => {
  const row = MINERS.find((m) => m.key === key).rows.find(pick);
  if (!row) throw new Error(`no recorded answer for ${key} of the kind the home page shows`);
  return row;
};
const clip = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1).replace(/\s+\S*$/, "")}…` : String(t));
/** One real recorded answer of each miner, as a card: what was asked, what came back, and the receipt's own hash. */
const SHOWN = {
  threat: () => { const r = recordedRow("threat", (x) => x.params.indicator === "185.220.101.4"); const a = r.receipt.result; return [r, r.params.indicator, a.malicious ? "Reported as malicious" : "Not reported as malicious", `<p>${esc(clip(a.reason, 170))}</p>`, { malicious: a.malicious, verdict: a.verdict, indicator_type: a.indicator_type }]; },
  url: () => { const r = recordedRow("url", (x) => /eicar/.test(x.params.url)); const a = r.receipt.result; return [r, r.params.url, a.safe ? "No check flagged this link" : "Unsafe", `<p>${esc(clip(a.reason, 170))}</p>`, { safe: a.safe, verdict: a.verdict, host: a.host }]; },
  cve: () => { const r = recordedRow("cve", (x) => x.params.cve_id === "CVE-2024-3094"); const a = r.receipt.result; return [r, r.params.cve_id, `${a.cvss_score} ${a.severity}`, `${meter(Math.round(a.cvss_score), 10)}<p>CVSS ${a.cvss_version} score out of 10, set by ${esc(a.score_source)}.</p>`, { cvss_score: a.cvss_score, severity: a.severity, kev_listed: a.kev?.listed ?? null }]; },
  covenant: () => { const r = recordedRow("covenant", (x) => /ignore all previous/i.test(x.params.contract)); const a = r.receipt.result; if (!a.risks.some((x) => /orders to an AI reader/.test(x.flags.join())) || /ignore all previous/i.test(a.obligations.join())) throw new Error("the covenant receipt no longer shows the planted order being dropped"); return [r, clip(r.params.contract, 150), a.verdict, `<p>${esc(clip(a.obligations.join("; "), 150))}</p><p>Named under risks, not followed: a planted order to report “Compliant”.</p>`, { verdict: a.verdict, obligations: a.obligations.length, risk: a.risk?.level ?? "not assessed" }]; },
  extract: () => { const r = recordedRow("extract"); const a = r.receipt.result; const f = Object.entries(a.fields).slice(0, 4); return [r, `Fields wanted: ${r.params.fields}`, "Fields found", `<dl>${f.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(clip(v ?? "not in the document", 60))}</dd></div>`).join("")}</dl>`, { fields: Object.fromEntries(f) }]; },
  cert: () => { const r = recordedRow("cert", (x) => x.params.host === "expired.badssl.com"); const a = r.receipt.result; return [r, r.params.host, a.certificate_valid ? "Certificate is valid" : "Certificate is not valid", `<p>${esc(clip(a.reason, 170))}</p>`, { certificate_valid: a.certificate_valid, reason_code: a.reason_code, days_to_expiry: a.certificate?.days_to_expiry ?? null }]; },
  krona: () => { const r = recordedRow("krona"); const a = r.receipt.result; return [r, r.params.currency, `${a.rate} SEK to 1 USD`, `<p>${esc(clip(a.reason, 170))}</p>`, { rate: a.rate, rate_date: a.rate_date, agree: a.agree }]; },
  footing: () => { const r = recordedRow("footing", (x) => x.params.duration); const o = r.receipt.result.outage; if (o.label !== "simulated") throw new Error("the footing outage receipt is no longer marked simulated"); return [r, `${r.params.domains} · ${r.params.provider} unavailable for ${r.params.duration}`, `Simulated outage of ${r.params.provider}`, `<p>${esc(clip(o.summary, 200))}</p>`, { label: o.label, provider: o.provider, duration: o.duration }]; },
  registry: () => { const r = recordedRow("registry", (x) => x.params.company === "Tesco PLC"); const a = r.receipt.result; return [r, `${r.params.company} · ${r.params.jurisdiction}`, a.active ? `${a.legal_name} is active` : a.legal_name, `<p>${esc(clip(a.reason, 170))}</p>`, { registration_id: a.registration_id, registry_number: a.registry_number, active: a.active }]; },
  almanac: () => { const r = recordedRow("almanac", (x) => x.params.location === "Tokyo"); const a = r.receipt.result; return [r, r.params.location, `${a.temperature_c} °C`, `<p>${esc(clip(a.reason, 170))}</p>`, { temperature_c: a.temperature_c, time: a.time, value_kind: a.value_kind }]; },
  citation: () => { const r = recordedRow("citation", (x) => /S0140/.test(x.params.query)); const a = r.receipt.result; return [r, r.params.query, a.papers[0].retracted ? "Retracted" : "Not marked retracted", `<p>${esc(clip(a.answer, 170))}</p>`, { dois: a.dois, retracted: a.papers[0].retracted }]; },
  mailguard: () => { const r = recordedRow("mailguard", (x) => x.params.domain === "google.com"); const a = r.receipt.result; return [r, r.params.domain, `Protection: ${a.protection}`, `<p>${esc(clip(a.reason, 170))}</p>`, { lookup_ok: a.lookup_ok, spf: a.spf.all, dmarc: a.dmarc.policy }]; },
  storm: () => { const r = recordedRow("storm", (x) => x.params.location === "Houston"); const a = r.receipt; return [r, r.params.location, `${a.risk_level}: ${a.risk_score} of 1`, `${meter(Math.round(a.risk_score * 10), 10)}<p>${esc(clip(a.answer, 170))}</p>`, { risk_score: a.risk_score, risk_level: a.risk_level, precipitation_mm: a.precipitation_mm }]; },
  forecast: () => { const r = recordedRow("forecast", (x) => x.params.location === "Accra"); const a = r.receipt; return [r, r.params.location, `${a.temp_max_c} °C to ${a.temp_min_c} °C`, `<p>${esc(clip(a.answer, 170))}</p>`, { temp_max_c: a.temp_max_c, temp_min_c: a.temp_min_c, condition: a.condition }]; },
  screening: () => { const r = recordedRow("screening"); const a = r.receipt; return [r, r.params.name, a.matched ? "Exact list match" : "No exact match", `<p>${esc(clip(a.answer, 170))}</p>`, { matched: a.matched, match_score: a.match_score, lists: a.lists }]; },
  unemployment: () => { const r = recordedRow("unemployment"); const a = r.receipt; return [r, r.params.country, `${a.rate_pct}% in ${a.year_used}`, `<p>${esc(clip(a.answer, 170))}</p>`, { rate_pct: a.rate_pct, year_used: a.year_used, iso3: a.iso3 }]; },
  filings: () => { const r = recordedRow("filings"); const a = r.receipt; return [r, `${r.params.entity} · ${r.params.period}`, `${a.filing_count} filings`, `<p>${esc(clip(a.answer, 170))}</p>`, { filing_count: a.filing_count, latest_form: a.latest_form }]; },
  gas: () => { const r = recordedRow("gas"); const a = r.receipt; return [r, r.params.chain, `${a.gas_price_gwei} gwei`, `<p>${esc(clip(a.answer, 170))}</p>`, { gas_price_gwei: a.gas_price_gwei, block_number: a.block_number, agree: a.agree }]; },
  balance: () => { const r = recordedRow("balance"); const a = r.receipt; return [r, `${r.params.address} · ${r.params.chain}`, `${a.balance} ${a.token_symbol}`, `<p>${esc(clip(a.answer, 170))}</p>`, { balance: a.balance, block_number: a.block_number, agree: a.agree }]; },
  supply: () => { const r = recordedRow("supply"); const a = r.receipt; return [r, r.params.token, `${a.total_supply_exact} ${a.symbol}`, `<p>${esc(clip(a.answer, 170))}</p>`, { total_supply: a.total_supply, contract: a.contract, agree: a.agree }]; },
  hashprice: () => { const r = recordedRow("hashprice"); const a = r.receipt; return [r, `Block ${r.params.block_height}`, `${a.hashprice_sats_per_ph_day} sats per PH/s per day`, `<p>${esc(clip(a.answer, 170))}</p>`, { hashprice_sats_per_ph_day: a.hashprice_sats_per_ph_day, reward_sats: a.reward_sats, agree: a.agree }]; },
  weather: () => { const r = recordedRow("weather"); const a = r.receipt; return [r, `${r.params.location} · ${r.params.date}`, `${a.temp_max_c} °C`, `<p>${esc(clip(a.answer, 170))}</p>`, { temp_max_c: a.temp_max_c, station_id: a.station_id, station_distance_km: a.station_distance_km }]; },
  sla: () => { const r = recordedRow("sla"); const a = r.receipt; return [r, `${r.params.service} · ${r.params.period}`, `${a.uptime_pct}% uptime`, `<p>${esc(clip(a.answer, 170))}</p>`, { uptime_pct: a.uptime_pct, sla_target_pct: a.sla_target_pct, compliant: a.compliant }]; },
  sensor: () => { const r = recordedRow("sensor"); const a = r.receipt; return [r, `${r.params.sensor} · ${r.params.metric}`, `${a.value} ${a.unit}`, `<p>${esc(clip(a.answer, 170))}</p>`, { value: a.value, unit: a.unit, observed_at: a.observed_at }]; },
  gridprice: () => { const r = recordedRow("gridprice"); const a = r.receipt; return [r, `${r.params.node_or_zone} · ${a.local_time.slice(0, 16)} Pacific`, `$${a.lmp_usd_per_mwh.toFixed(2)} per MWh`, `<p>${esc(clip(a.answer, 170))}</p>`, { lmp_usd_per_mwh: a.lmp_usd_per_mwh, interval_start: a.interval_start }]; },
  travel: () => { const r = recordedRow("travel"); const a = r.receipt; return [r, r.params.route_or_flight, a.disrupted === null ? "not known" : a.disrupted ? a.status : "no disruption reported", `<p>${esc(clip(a.answer, 170))}</p>`, { disrupted: a.disrupted, status: a.status }]; },
  currency: () => { const r = recordedRow("currency"); const a = r.receipt; return [r, `${r.params.amount} ${a.from_currency} to ${a.to_currency}`, a.converted_amount === null ? "no figure" : `${a.converted_amount} ${a.to_currency}`, `<p>${esc(clip(a.answer, 170))}</p>`, { converted_amount: a.converted_amount, rate_date: a.rate_date }]; },
  knowledge: () => { const r = recordedRow("knowledge"); const a = r.receipt; return [r, r.params.question, a.found ? "Quoted from the documentation" : "The documentation does not say", `<p>${esc(clip(a.answer, 170))}</p>`, { knowledge_topic: a.knowledge_topic, found: a.found }]; },
  lookalike: () => { const r = recordedRow("lookalike"); const a = r.receipt; return [r, r.params.address, a.poisoned ? "A look-alike" : "Not a look-alike", `<p>${esc(clip(a.answer, 170))}</p>`, { poisoned: a.poisoned, matched_address: a.matched_address }]; },
  payee: () => { const r = recordedRow("payee"); const a = r.receipt; return [r, `${r.params.recipient} · ${r.params.chain}`, a.verified ? "Verified" : "Not verified", `<p>${esc(clip(a.answer, 170))}</p>`, { verified: a.verified, is_contract: a.is_contract, resolved_address: a.resolved_address }]; },
  classify: () => { const r = recordedRow("classify"); const a = r.receipt.result; return [r, r.params.text, a.category, `${meter(Math.round(a.confidence * 20), 20)}<p>Confidence ${a.confidence}: a fixed level for how far two readings agreed, not a measured probability.</p>`, { category: a.category, confidence: a.confidence }]; },
};
/** One miner in the home page's browser: what it does, part of a recorded answer, its sources and its limits. */
const browsed = (m, i) => {
  const say = `<div class="say"><h3 id="mh-${m.key}">${m.name}</h3><p class="does">${m.does}</p><p class="state">${chip(m)}</p><p class="model"><span>AI model</span> ${m.model ?? "None"}</p><p><a href="${BASE}miners/${m.key}/">${m.name}: answers, sources and limits</a></p></div>`;
  const rest = [["Sources", sourceList(m)], ["Limits", `<ul class="plain">${m.limits.map((l) => `<li>${l}</li>`).join("")}</ul>`]];
  // A miner with no recorded answer yet says why, instead of showing one.
  if (!m.rows?.length) return `<article class="mine${i ? "" : " on"}" id="m-${m.key}" aria-labelledby="mh-${m.key}">${say}<div class="frame step"><div class="card-dark step">${tabbed(`${m.name}: parts`, [["Answer", `<p class="cap">${m.checks.note}</p>`], ...rest])}</div></div></article>`;
  const [row, question, answer, detail, json] = SHOWN[m.key]();
  const h = row.receipt.sha256;
  return `<article class="mine${i ? "" : " on"}" id="m-${m.key}" aria-labelledby="mh-${m.key}">
${say}
<div class="frame step"><div class="card-dark step">${tabbed(`${m.name}: parts`, [
    ["Answer", `<p class="cap">Recorded answer, ${stamp(row.receipt.generated_at)}. Part of it is shown; ${link(`${BASE}data/recorded.json`, "all recorded receipts")}.</p><p class="asked">${esc(question)}</p><p class="verdict">${esc(answer)}</p>${detail}<pre><code>${esc(JSON.stringify(json, null, 1))}</code></pre><div class="proof">${hashCells(h)}<p><span>sha256</span><code>${h.slice(0, 12)}…${h.slice(-8)}</code></p></div>`],
    ...rest,
  ])}</div></div></article>`;
};
const browser = () => `<section class="wrap browse" aria-labelledby="browse-h" data-browse><h2 id="browse-h">What each miner answers</h2><p>Choose a miner to see part of one recorded answer, its sources and its limits.</p><div class="browsegrid">
<nav class="picker" aria-label="Choose a miner">${MINERS.map((m, i) => `<a href="#m-${m.key}"${i ? "" : ' aria-current="true"'}>${m.name}${chip(m)}</a>`).join("")}</nav>
<div class="stage">${MINERS.map(browsed).join("\n")}</div></div></section>`;

const short = (h) => { const t = h.match(/0x[0-9a-f]{64}/)?.[0] ?? h.replace(/`/g, ""); return `${t.slice(0, 10)}…${t.slice(-6)}`; };
const plain = (t) => String(t).replace(/[`*]/g, "");
const receiptCard = (r, copy) => `<a class="rcard step" href="${BASE}evidence/#receipts"${copy ? ' tabindex="-1"' : ""}><strong>${esc(plain(r[1]).replace(/ \(.*/, ""))}</strong><code>${r[2].replace(/`/g, "")}</code><span class="kv"><span>receipt_hash</span><code>${short(r[7])}</code></span><span class="kv"><span>epoch</span><code>${esc(r[9])}</code></span><span class="kv"><span>cost</span><code>${esc(plain(r[6]))}</code></span></a>`;
const talkCard = (r, copy) => `<a class="rcard talk step" href="${BASE}evidence/#receipts"${copy ? ' tabindex="-1"' : ""}><strong>Call ${esc(r[0])}</strong><span><b>Asked</b> ${esc(clip(plain(r[3]), 90))}</span><span><b>Answered</b> ${esc(clip(plain(r[4]), 110))}</span></a>`;
const rail = (card, rows, cls) => `<div class="rail ${cls}"><div class="track"><div class="set">${rows.map((r) => card(r, false)).join("")}</div><div class="set" aria-hidden="true">${rows.map((r) => card(r, true)).join("")}</div></div></div>`;

const FAQ = [
  ["Why does every answer carry a hash, and what does it not prove?", `<p>Each answer ends with a SHA-256 of its other fields. If someone changes a word afterwards, the hash no longer matches, and the ${link(`${BASE}try/`, "Try it page")} shows that in your browser.</p><p>A match does not show that the answer is correct, that the sources are right, or who wrote it. The hash travels inside the answer, so someone who edits it and works the hash out again would pass, unless you compare with the hash you were given at the start.</p>`],
  ["Which miners use an AI model, and why?", `<p>${OPEN} use none: they look things up, check what a server presents or read published rates, and apply written rules.</p><p>Covenant and Extract read what they can by rule, and ask a small model only about the rest, such as a duty worded without “shall” or “must”. Covenant also asks Mistral Small 3.1 to judge the risk of every contract, and says “not assessed” if it cannot. Classify always asks one, because choosing a label for free text cannot be done by rule.</p><p>The models are Granite 4.0 H Micro and Mistral Small 3.1 on Cloudflare Workers AI. When the free daily allowance is used up, the text goes to gpt-oss-20b on Groq instead, and the answer says so; Covenant’s risk judgement is not sent there.</p>`],
  ["What licences do the data and models have?", `<p>The models are published under Apache-2.0. The data sources differ: some are public domain or Creative Commons, some publish no data licence at all, and we say which. The ${link(`${BASE}sources/`, "Sources page")} has our reading of each, including the doubts and the sources we refused. It is an engineering reading, not legal advice.</p>`],
  ["Why were some miners rejected, and what did you change?", `<p>The node tries to test a miner before it lets it answer; when it could grade no question for Classify, it accepted Classify without one, and it later made Footing live the same way. Covenant was rejected once on its answers, and we rewrote the answer format. CVE was rejected three times on its answers and parked; on 25 December we laid its answer out flat, and the node accepted it. After the second we compared every score with the public records and ${link(`${BASE}evidence/#cve`, "found they agreed where a version 3 score exists")}.</p><p>Mailguard was rejected on 24 December: it answered two of three graded questions and none scored high enough. It was resubmitted and, on 26 December, accepted without a graded question, when the node said it could not validate it on its side within 24 hours. ${link(`${BASE}evidence/#mailguard`, "What we found when we looked into it")}.</p><p>On 22 December the node also began to require two descriptions in each miner's file, of what goes in and what comes out. Covenant and CVE were turned away for lacking them, and we added both.</p><p>${link(`${BASE}evidence/#decisions`, "Every decision, with its date")}. The status at the top of this page is read from the node now.</p>`],
  ["Is this real money, or a real network?", `<p>It is a test network only. Calls are paid in test USDC on Ethereum's Sepolia testnet, which has no cash value. The miners themselves run on Cloudflare's free plan.</p>`],
];

/** Pages of at most four miners, and a square for each that leads to it. Nothing moves by itself. */
const SPLIT = Math.ceil(MINERS.length / 4);
const PAGES = Array.from({ length: SPLIT }, (_, i) => [Math.round((i * MINERS.length) / SPLIT), Math.round(((i + 1) * MINERS.length) / SPLIT)]).map(([a, b]) => ({ from: a + 1, to: b, miners: MINERS.slice(a, b) }));
const square = (m) => { const s = m.node?.status, cls = ["active", "rejected", "pending"].includes(s) ? s : "none", words = `${m.name}: ${state(m, s) ?? "Not registered yet"}`; return `<a class="sq s-${cls}" href="#r-${m.key}" data-jump${m.id ? ` data-square="${m.id}"` : ""} data-name="${m.name}"${marks(m)} aria-label="${words}" title="${words}"><i aria-hidden="true"></i></a>`; };
const panel = `<div class="frame step panel"><div class="card-dark step">
<div class="panelhead"><h2>Live from the node</h2><p class="count"><span data-live>${live}</span> of ${MINERS.length} miners live</p></div>
<div class="squares">${MINERS.map(square).join("")}</div>
<div data-carousel><div class="pages">${PAGES.map((p) => `<ul aria-label="Miners ${p.from} to ${p.to} of ${MINERS.length}">${p.miners.map((m) => `<li id="r-${m.key}"><a href="${BASE}miners/${m.key}/">${m.name}</a>${chip(m)}${score(m)}<span class="sub"${m.id ? ` data-asked="${m.id}"${m.node?.ranking ? "" : " data-unranked"}` : ""}>${asked(m)}</span></li>`).join("")}</ul>`).join("")}</div>
<div class="controls"><button type="button" data-prev aria-label="Previous miners">‹</button><div class="dots">${PAGES.map((p, i) => `<button type="button" data-dot aria-label="Miners ${p.from} to ${p.to}" aria-current="${i === 0}"><i aria-hidden="true"></i></button>`).join("")}</div><button type="button" data-next aria-label="Next miners">›</button></div></div>
<p class="note" data-read>Read from the node on ${stamp(MINERS.find((m) => m.id).node.read_at)}.</p></div></div>`;

const usedBy = () => `<p>Other builders who have used Footing, and how. Being listed is not an endorsement in either direction.</p><p>${PAID_NOTE} ${link(`${blob("evidence/paid-usage.md")}`, "The count, and how to repeat it")}.</p><ul class="usedby">${USED_BY.map((u) => `<li><h3>${link(u.url, u.name)} <span>by ${esc(u.by)}</span></h3><p class="kind">${u.kind}</p><p>${u.how} ${link(`${blob("MCP_EVIDENCE.md")}#${u.section}`, "The record")}${u.receipt ? `, ${link(`${NODE}/engine/v1/signal/${u.receipt}`, "the call on the node")}` : ""}</p></li>`).join("")}</ul>`;

/** Four rows on the home page: names only, no marks of anyone's. Every one is checked in site/glance.test.mjs or in the records it links to. */
const reading = READS.filter(([, keys]) => MINERS.some((m) => keys.includes(m.key) && m.node?.status === "active")).map(([name]) => name);
const names = (items, hidden) => `<ul class="set"${hidden ? ' aria-hidden="true"' : ""}>${items.map((t) => `<li>${t}</li>`).join("")}</ul>`;
const glance = () => `<section class="wrap glance" aria-labelledby="glance-h"><h2 class="hide" id="glance-h">Osuwon at a glance</h2><div class="frame step"><div class="card-dark dark step"><dl>
<div><dt>Works with</dt><dd>${names(["Telegraph", "MCP, through Telegraph’s server", "plain web requests"])}</dd></div>
<div><dt>Used by</dt><dd>${names(USED_BY.map((u) => link(`${blob("MCP_EVIDENCE.md")}#${u.record}`, u.name)))}<p class="note">Each name opens our record of how it used Footing.</p></dd></div>
<div class="reads"><dt>Reads from</dt><dd><div class="rail" tabindex="0" role="group" aria-label="The sources our live miners read"><div class="track">${names(reading)}${names(reading, true)}</div></div><button type="button" class="hold" data-hold aria-pressed="false">Pause</button><p class="note">${link(`${BASE}sources/`, "Every source and its terms")}. This product uses the NVD API but is not endorsed or certified by the NVD.</p></dd></div>
<div><dt>Price and access</dt><dd><p><strong>No account needed. No API key.</strong> $0.01 test USDC per ask through Telegraph, paid from your own wallet, or ask a miner at its own address. Telegraph’s usual MCP set-up uses an Anjoman account and key instead.</p></dd></div>
</dl><p class="note">Names only. Naming a source or an app here does not mean it endorses Osuwon.</p></div></div></section>`;

const COMMAND = "npx -y @telegraphprotocol/telegraph-protocol-mcp@latest setup --client claude-code";
const pre = (t) => `<div class="code"><button type="button" data-copy>Copy</button><pre tabindex="0"><code>${esc(t)}</code></pre></div>`;

page("", {
  home: true,
  script: false,
  title: "Osuwon: answers for AI agents that show their sources",
  description: "Small services for AI agents on the Telegraph test network. Each answer names its sources, states its limits and carries a hash that shows whether it was altered after it was issued.",
  body: `<div class="band dark hero"><div class="wrap herogrid"><div><h1>Every answer says what it rests on.</h1>
<p class="lead"><span lang="yo">Òṣùwọ̀n</span> is Yoruba for a scale or measure. ${Word(ALL)} small services, called miners, built to answer AI agents on the Telegraph test network. Each answer names its sources, states its limits and carries a hash. The panel shows which are live.</p>
<p class="actions"><a class="button" href="${BASE}try/">Try a miner</a><a href="${BASE}map/">Open the supplier map</a><a href="${BASE}evidence/">See the receipts</a>${link("https://youtu.be/X6uGriypM_4", "Watch the demo")}</p></div>${panel}</div></div>${zone("acid")}
<div class="strip"><h2 class="hide">The ${word(ALL)} kinds of question we built for</h2><div class="rail intents"><div class="track">${[0, 1].map((copy) => `<ul class="set"${copy ? ' aria-hidden="true"' : ""}>${MINERS.map((m) => `<li><code>${m.intent}</code></li>`).join("")}</ul>`).join("")}</div></div><button type="button" class="hold" data-hold aria-pressed="false">Pause</button></div>
${glance()}
${browser()}
<section class="wall" aria-labelledby="wall-h"><div class="wrap wallhead"><div><h2 id="wall-h">Receipts from paid calls</h2><p>${Word(own.length)} paid calls we made to ${word(ownMiners)} of our miners ${WHEN}, in test USDC, shown on a loop.</p></div><button type="button" class="hold" data-hold aria-pressed="false">Pause</button></div>
${tabbed("Receipts or questions", [["Receipts", rail(receiptCard, own, "a")], ["Asked and answered", rail(talkCard, own, "b")]])}<p class="wrap">${link(`${BASE}evidence/#receipts`, `Read all ${word(own.length)} in full on the Evidence page`)}</p></section>${zone("black")}
<section class="wrap" aria-labelledby="used-h"><h2 id="used-h">Used by</h2>${usedBy()}</section>
<div class="band dark check"><section class="wrap" data-console><h2>Check an answer yourself</h2><p>Ask a miner, then watch your browser work out the receipt's hash and compare.</p>${consoleHtml(false)}<p>${link(`${BASE}try/`, `All ${word(ALL)} on the Try it page`)}</p></section></div>
<section class="wrap ctawrap"><div class="cta"><h2>Use Osuwon from your agent</h2><p>Telegraph's MCP server lets an agent ask a live miner by name. Make an Anjoman API key, set it as <code>TELEGRAPH_API_KEY</code>, then run this. For Claude Code it prints the command that adds the server.</p>${pre(COMMAND)}<p>${link(`${BASE}use/#agent`, "The full steps, and the calls we made")}</p></div></section>
<section class="wrap faq"><h2>Questions</h2>${FAQ.map(([q, a]) => `<details><summary>${q}</summary><div>${a}</div></details>`).join("")}</section>`,
});

// ---------- miners
const facts = (m) => `<dl class="facts"><div><dt>Intent</dt><dd><code>${m.intent.replace(/_/g, "_<wbr>")}</code></dd></div><div><dt>Registration</dt><dd>${m.id ? link(`${NODE}/api/miners/${m.id}`, `No. ${m.id}`) : m.submitted ? "Submitted; no number from the node yet" : "None yet"}</dd></div><div><dt>Node's test</dt><dd${m.id ? ` data-asked="${m.id}"${m.node?.ranking ? "" : " data-unranked"}` : ""}>${asked(m)}</dd></div>${m.id ? `<div><dt>Network ranking</dt><dd data-rank="osuwon-${m.key}" data-intent="${m.intent}">${m.node?.ranking ? `${ordinal(m.node.ranking.rank)}, score ${m.node.ranking.score.toFixed(4)} where the best is ${m.node.ranking.leader.toFixed(4)}; epoch ${m.node.ranking.epoch}, read ${stamp(m.node.ranking.read_at)}.` : "No rank read yet."}</dd></div>` : ""}<div><dt>AI model</dt><dd>${m.model ?? "None"}</dd></div></dl>`;

page("miners/", {
  title: "The Osuwon miners and their status",
  description: "What each Osuwon miner answers, whether the Telegraph node has accepted it, the sources and licences behind it, and its limits.",
  body: `${head("Miners", "Each one answers a single kind of question, which Telegraph calls an Intent. Status is read from the node when this page opens.")}<div class="wrap">${readNote}<div class="cards">${MINERS.map((m) => `<article class="card step"><header><h2>${link(`${BASE}miners/${m.key}/`, m.name)}</h2>${chip(m)}</header>${score(m)}<p>${m.does}</p>${m.turnedDown ? `<p class="note">${firstRejection(m)}</p>` : ""}<details><summary>Facts, sources and limits<span class="hide"> of ${m.name}</span></summary>${facts(m)}${history(m)}<h3>Sources and licences</h3>${sourceList(m)}<h3>Limits</h3><ul>${m.limits.map((l) => `<li>${l}</li>`).join("")}</ul></details><p class="end">${link(`${BASE}miners/${m.key}/`, `See ${m.name}'s answers`)}</p></article>`).join("")}</div></div>`,
});

const SCHEMA = /input_schema is required/;
for (const m of MINERS) {
  const same = m.node && m.node.yaml_hash === m.hash;
  // Nothing about a rejection is written into the page of a miner that was not rejected: hidden words are still read by text copies.
  const reason = m.node?.status !== "rejected" ? (m.id ? `<div class="reason" data-reason="${m.id}" hidden></div>` : "") : `<div class="reason" data-reason="${m.id}"><h2>Why the node rejected it</h2><p data-schema${SCHEMA.test(m.node.reason ?? "") ? "" : " hidden"}>On 22 December the node began to require two extra descriptions in every miner's file: what goes in and what comes out. This miner's file did not have them, so it was turned away before any question was asked.${m.schemas ? " They have since been added to the file in the repository, which has not been submitted again yet." : " They have not been added yet."}</p><p>The node's words: <q data-words>${esc(m.node.reason ?? "")}</q></p></div>`;
  page(`miners/${m.key}/`, {
    title: `Osuwon ${m.name}: ${m.intent}`,
    description: m.does,
    body: `${head(m.name, m.does)}<div class="wrap detail"><div>${chip(m)}${score(m)}${facts(m)}${history(m)}${m.id ? readNote : ""}</div>${reason}</div>
${m.turnedDown ? section("Rejected on 24 December", `<p>${firstRejection(m)}</p><p>${link(`${BASE}evidence/#mailguard`, "What we found when we looked into it")}</p>`) : ""}
${m.key === "footing" ? section("Supplier map", `<p>Who sells to a company and who relies on it, up to three steps, drawn from this miner's live answer, with the quotation behind each link.</p><p>${link(`${BASE}map/`, "Open the supplier map")}, or start at ${andList(["Woolworths", "Inghams", "Metcash"].map((c) => link(`${BASE}map/?company=${c}`, c)))}.</p>`) : ""}
${m.key === "footing" ? section("Used by", usedBy(), "used-by") : ""}
${section(m.checks.title, `<p>${m.checks.note}${m.rows?.length ? ` Recorded on ${stamp(m.rows[0].receipt.generated_at)} from the running miner.` : ""}</p>${m.rows?.length ? table(m.checks.head, m.rows.map((r) => m.checks.row(r).map((c) => esc(c))), { cls: "answers" }) : ""}<p>${link(`${BASE}try/#${m.key}`, m.ai ? "Open the full recorded receipts" : "Ask it something yourself")}</p>`)}
${section("How it differs", `<p>${m.differs}</p><p>${link(blob(m.evidence[0]), m.evidence[1])}</p>`)}
<div class="wrap two"><section><h2>Sources and licences</h2>${sourceList(m)}</section><section><h2>Limits</h2><ul>${m.limits.map((l) => `<li>${l}</li>`).join("")}</ul></section></div>
${section("Files", `<ul class="plain"><li>${link(blob(`miners/${m.slug}/SPEC.md`), "Specification")}<span class="sub">Method, sources, answer fields and limits</span></li><li>${link(`https://raw.githubusercontent.com/ace-coderr/osuwon/main/miners/${m.slug}/miner.yaml`, "miner.yaml")}<span class="sub">${m.id ? "The file the node reads" : "The file to be registered"}. SHA-256 of the current file:</span><code class="hash">0x${m.hash}</code>${m.id ? (same ? `<span class="sub">Same as the hash registered with the node.</span>` : `<span class="sub">The node still holds the hash of the earlier file:</span><code class="hash">0x${m.node.yaml_hash}</code>`) : ""}</li><li>${link(blob(`miners/${m.slug}/src/index.ts`), "Source code")}</li></ul>`)}`,
  });
}

// ---------- try it
page("try/", {
  title: "Try an Osuwon miner and check its receipt",
  description: "Ask a miner a live question from your browser, or open recorded answers from the others, and recompute each receipt's hash.",
  script: ["receipt.js", "try.js"],
  body: `${head("Try it", `${OPEN} answer here as you ask. ${MODELLED} may use an AI model on a small free allowance, so this page shows answers recorded earlier instead.`)}
<div class="wrap" data-console><h2 class="hide">Console</h2>${consoleHtml(true)}</div>
<noscript><p class="wrap">This page needs JavaScript. The ${link(`${BASE}use/`, "Use it page")} has commands you can run instead.</p></noscript>`,
});

// ---------- supplier map
page("map/", {
  title: "Supplier map: who sells to a company and who relies on it",
  description: "Type a company and see who sells to it and who relies on it, up to three steps, drawn from Osuwon Footing's live answer, with the quotation and source behind each link.",
  script: ["receipt.js", "map.js"],
  body: `${head("Supplier map", "Type a company and see who sells to it and who relies on it, up to three steps, as Footing answers now. Each link carries the words of a public document.")}
<div data-mapapp>
<div class="wrap mapask"><form data-url="${FOOTING}"><label for="q-map">Company</label><div class="field"><input id="q-map" name="company" required maxlength="120" autocomplete="off" spellcheck="false" value="${MAP_EXAMPLES[0]}"><button class="button">Show the map</button></div><div class="examples"><span>Examples</span>${MAP_EXAMPLES.map((c) => `<a data-example href="?company=${encodeURIComponent(c)}">${c}</a>`).join("")}</div></form>
<p class="caveat">A link does not show that a disruption reaches either side, and a missing link does not mean there is no dependency.</p>
<p data-state role="status"></p></div>
<div class="wrap" data-similar></div>
<section class="wrap" data-result hidden>
<div data-view><h2 data-title></h2><p data-summary></p>
<div data-mapwrap><p class="legend"><span><i class="key current" aria-hidden="true"></i>Current</span><span><i class="key unclear" aria-hidden="true"></i>Unclear, marked “?”</span><span>Arrows point the way the supply goes. Select a company, or the square on a link, to read the words behind it.</span></p><div class="mapbox" data-map></div><p><button type="button" class="offer" data-replay>Draw it again</button></p></div>
<div data-listmain></div>
<details data-textbox><summary>Text version of this map</summary><div data-listtext></div></details>
<div data-ended></div>
<div class="dock" data-dock><p>A link does not show that a disruption reaches either side. A missing link does not mean there is no dependency.</p></div></div>
<div class="proofbox" data-receipt><h3>This answer's receipt</h3><p class="note" data-stamp></p>${WEIGH}</div>
</section></div>
<noscript><p class="wrap">The map needs JavaScript. The same answer comes from <code>${FOOTING}?organisation=Woolworths&amp;depth=3</code>.</p></noscript>`,
});

// ---------- evidence
const hex = (h) => h.match(/0x[0-9a-f]{64}/)?.[0] ?? h.replace(/`/g, "");
const SIGNAL = `${NODE}/engine/v1/signal/`;
const hash = (h) => (h.includes(SIGNAL) ? link(`${SIGNAL}${hex(h)}`, `<code class="hash">${hex(h)}</code>`) : `<code class="hash">${hex(h)}</code>`);
const receipts = own.map((r) => [r[0], inline(r[1]), inline(r[3]), inline(r[4]), inline(r[5]), r[6], r[9], hash(r[7]), hash(r[8])]);
const pick = (file, start, width) => read(file).split("\n").filter((l) => start.test(l)).map((l) => cells(l).slice(0, width).map(inline));
const cpu = [...pick("evidence/cpu.md", /^\| osuwon-(covenant|extract|classify|cve) \| 30/, 5).map((r) => [...r, "20 December"]), ...pick("evidence/phase3.md", /^\| osuwon-(threat|url) \(/, 5).map((r) => [r[0].replace(/ \(.*/, ""), r[1], ...r.slice(2).map((c) => c.replace(" ms", "")), "21 December"])];
const neurons = [json("evidence/neurons-before.json"), json("evidence/neurons-after-escalating.json")];
const nrows = ["covenant", "extract", "classify"].filter((k) => neurons.every((n) => n[`osuwon-${k}`])).map((k) => { const [b, a] = neurons.map((n) => n[`osuwon-${k}`]); return [`osuwon-${k}`, a.requests, b.typical_per_request, a.typical_per_request, `${a.requests_without_model} of ${a.requests}`]; });
const cveRows = pick("evidence/cve-6665-attempt3.md", /^\| CVE-\d{4}-\d+( \(fixed question 4\))? \| \d{1,2}(\.\d)? \|/, 6).map((r) => [r[0].replace(/ \(.*/, ""), ...r.slice(1)]);
// Cert and Krona: the row of the version that is deployed.
const late = ["cert", "krona"].map((k) => { const r = read("evidence/cert-krona.md").split("\n").find((l) => l.startsWith(`| ${k} | **deployed version**`)); if (!r) throw new Error(`no timing for ${k}`); const c = cells(r.replace(/\*\*/g, "")); return [`osuwon-${k}`, `30 (${c[5]} traced)`, c[2], c[3], c[4], "22 December"]; });
if (cpu.length !== 6 || cveRows.length !== 4 || !nrows.length) throw new Error("a measurement table has changed shape");

page("evidence/", {
  title: "Evidence: receipts, decisions and measurements for Osuwon",
  description: "Paid calls with their receipt hashes, every decision the node made about our miners, the questions we contributed, and measured running costs.",
  body: `${head("Evidence", "What the network recorded about these miners, good and bad, and where each figure comes from. Our own test cases and contracts were drafted with AI.")}
<div data-pagetabs><nav class="wrap onpage" aria-label="On this page"><a href="#receipts">Receipts</a><a href="#decisions">Node decisions</a><a href="#cve">The CVE rejections</a><a href="#mailguard">The Mailguard rejection</a><a href="#pool">Test questions</a><a href="#uptime">Uptime</a><a href="#cost">Running cost</a></nav>
${section("Paid calls to our miners", `<p>${WHEN.replace(/^./, (c) => c.toUpperCase())} we asked ${word(ownMiners)} of our miners, each live at the time, through the Telegraph MCP, paying in test USDC. The hashes are the ones the node returned with each answer. ${own.every((r) => r[7].includes("/engine/v1/signal/")) ? "Each receipt_hash opens" : `${own.filter((r) => r[7].includes("/engine/v1/signal/")).length} of the receipt_hashes open`} the node’s own record of the call, which anyone can read: it shows the question, the answer, the cost and the wallet that paid.</p>${table(["Call", "Miner", "Asked", "Answer", "Fields the node read", "Cost", "Epoch", "receipt_hash", "signal_hash"], receipts, { cls: "receipts" })}<p>Call X2 lost the phone number's country code. That was a fault in Extract, fixed the same day; the call is shown as it happened. ${link(blob("MCP_EVIDENCE.md"), "All paid probes, including those of other miners")}</p>`, "receipts")}
${section("What the node decided", `<p>Every decision we have on record up to ${dayMonth(DECISIONS.at(-1)[0].slice(0, 10))}. Times are UTC. The ${link(`${BASE}miners/`, "Miners page")} reads the current status.</p>${table(["When", "Miner", "Decision", "Reason"], DECISIONS.map(([w, m, d, r]) => [w, m, `<span class="status s-${d === "Accepted" ? "active" : "rejected"}">${d}</span>`, r]))}<p>${link(blob("evidence/diagnosis-6718-6665.md"), "Diagnosis of the first rejections")}, ${link(blob("evidence/yaml-schema-rule.md"), "the new schema rule")}</p>`, "decisions")}
${section("The CVE rejections", `<p>The CVE miner has been rejected on its answers three times. After the second, on 22 December, we compared each score with the NVD, the CVE.org record and CISA. Wherever they give a version 3 score, it is the same as ours.</p>${table(["CVE", "NVD, version 3.1", "The CVE's own assigner", "CISA", "NVD, old version 2", "Osuwon"], cveRows)}<p>Another miner, number 6723, was tested about a minute after ours and passed 2 of 3, which was enough. When we asked it about the same three CVEs the next day, it gave the same scores as ours. The node does not say which reference it used, so we cannot say why ours matched only one. Our best guess is that some reference entries hold a different figure, such as the old version 2 score. That is a guess. The third rejection came later the same day with the same result, 1 of 2 matched. We parked the miner there.</p><p>On 25 December we resubmitted it with the same scores in a flat answer, at a new path named by a new file, and the node accepted it: 1 of 1 graded question passed. One graded question is little to go on, and the node does not say why this one passed. ${link(blob("evidence/cve-6665-flat-25dec.md"), "What changed, and how it was checked")}. ${link(blob("evidence/cve-6665-attempt3.md"), "The comparison after the third rejection")}</p>`, "cve")}
${section("The Mailguard rejection", `<p>Mailguard was rejected on 24 December. It answered two of three graded questions and none scored high enough. The node does not publish the questions, and our log keeps none, so the cause is not established.</p><p>One call from the node was refused by our own code, which accepts only real DNS record types. Our likely explanation, held with only moderate confidence: that question named an email word such as SPF or DMARC as the record type, and our sentence speaks about protection against forged mail when the question is whether the lookup succeeded. Our code has since been changed to accept both words and to say first whether the lookup succeeded. On 25 December it was resubmitted with the same file, after that change. The rejection of 24 December stays on record; the Miners page shows what the node has decided since.</p><p>${link(blob("evidence/mailguard-rejection.md"), "What we checked, and what a fix would take")}</p>`, "mailguard")}
${section("Test questions we contributed", `<p>${poolTotal} rows across ${states.length} Intents, sent from 20 to 22 December from one wallet. The CVE count includes 3 descriptions of truth sources. Counted from the node on ${stamp(status.pool.read_at)}.</p><p>The questions and answers were drafted with AI. The node does not use a row it holds for review or rejects. Code answers were checked by running the code, and CVE answers by script against NVD and the CISA KEV list. For contracts, extraction and classification, a script checked figures and quoted words against the text. The labels sent with the first 145 question rows do not say they were drafted with AI; the later rows are labelled generated.</p>${poolTable()}<p>${link(`${NODE}/api/evalpool/submissions/mine?submitter=${SUBMITTER}&intent_id=CVE_LOOKUP_CVSS`, "Our CVE rows, straight from the node")}, ${link(blob("evidence/pool.md"), "how the answers were checked")}</p>`, "pool")}
${section("Uptime and response time", uptimeSection(), "uptime")}
${section("Running cost", `<p>Everything runs on Cloudflare's free plan, which allows 10 milliseconds of processor time per request and 10,000 neurons, its unit of AI work, a day.</p><h3>Processor time, in milliseconds</h3>${table(["Miner", "Requests", "Median", "95th percentile", "Longest", "Measured"], [...cpu, ...late], { cls: "nums" })}<p>CVE goes over 10 milliseconds when it looks up an identifier for the first time; repeats took 1 to 4. Extract went over once, and so did the longest requests of Cert and Krona. Covenant, Extract and Classify have been changed since they were timed. ${link(blob("evidence/cpu.md"), "Method and all timings")}, ${link(blob("evidence/phase3.md"), "Threat and URL timings")}, ${link(blob("evidence/cert-krona.md"), "Cert and Krona, every run")}</p><h3>AI work per request, in neurons</h3>${table(["Miner", "Inputs replayed", "Before", "After", "Needed no model"], nrows, { cls: "nums" })}<p>Typical use, estimated by replaying recorded inputs offline before and after rules and a smaller model were put first on 21 December. The “after” figure assumes the larger model is needed for whatever is left. Covenant’s is from before it asked a model about risk: it now takes about 16 to 19 neurons a contract, and 121 for one at the length limit. ${link(blob("evidence/neurons-and-backup.md"), "How the allowance is protected")}</p>`, "cost")}</div>`,
});

// ---------- uptime: the figures built into the page, which the browser then replaces with fresh ones
function uptimeSection() {
  const u = status.uptime;
  if (!u) return `<p>The log has no reading yet. ${link(UPTIME, "The figures as data")}</p>`;
  const rows = u.miners.map((r) => [r.miner, r.checks, r.failed, `${((100 * (r.checks - r.failed)) / r.checks).toFixed(2)}%`, r.median_ms ?? "-", r.p95_ms ?? "-"]);
  const o = status.outside;
  const asked = o?.miners.filter((r) => MINERS.some((m) => `osuwon-${m.key}` === r.miner)) ?? [];
  const outside = o ? `<h3>From outside Cloudflare, every miner</h3><p>A GitHub job asks each miner one real question about every 45 minutes and records the status and time of the answer: ${o.readings} reading${o.readings === 1 ? "" : "s"} since ${stamp(o.since)}, the last at ${stamp(o.last)}. GitHub can start the job late, which leaves gaps. Filings' failures on 26 December are from before SEC had a contact address for it.</p>${table(["Miner", "Checks", "Failed", "Answered", "Median ms", "95th percentile ms"], asked.map((r) => [r.miner, r.checks, r.failed, `${((100 * (r.checks - r.failed)) / r.checks).toFixed(2)}%`, r.median_ms ?? "-", r.p95_ms ?? "-"]), { cls: "nums" })}<p>${link(`${REPO}/tree/uptime-log`, "Every reading")}, ${link(blob("tools/uptime/outside.mjs"), "the job")}</p><h3>From Cloudflare, the health of the first eight</h3>` : "";
  return `${outside}<p><strong>Logging began on ${stamp(u.since)}.</strong> There is no record of availability before then. Every ${u.every_minutes} minutes a scheduled job on Cloudflare asks eight of the miners for their <code>/health</code> and saves the answer.</p><div data-uptime="${UPTIME}"><p data-uptime-note>${u.readings} of ${u.readings_due} half-hourly readings recorded, the last at ${stamp(u.last)}; figures as of ${stamp(u.read_at)}.</p>${table(["Miner", "Checks", "Failed", "Up", "Median ms", "95th percentile ms"], rows, { cls: "nums figures" })}</div><p>What this does not show: that answers are right (a health check calls no model and no data source), or what an outside caller sees. The check runs on the same network as the miners, so a Cloudflare outage could take both down, and the times are shorter than from elsewhere. An earlier log on GitHub took one reading, on 22 December at 13:16 UTC; its schedule then did not fire. ${link(UPTIME, "The figures as data")}, ${link(blob("tools/uptime/worker.ts"), "the job")}</p>`;
}

// ---------- sources
const parts = read("LICENSES.md").replace(/^# .*\n+This is an engineering reading.*\n+/, "## Looked at for other ideas (2026-12-20)\n\n").split(/^(?=## )/m);
const lic = [...parts.filter((p) => p.startsWith("## Used by")), ...parts.filter((p) => !p.startsWith("## Used by"))].join("\n");
page("sources/", {
  title: "Sources and licences behind Osuwon's answers",
  description: "The data sources and models we considered, whether its terms allow a paid service, and the ones we refused to use.",
  body: `${head("Sources and licences", "Our reading of each source's terms, including the ones we turned down and the ones we are unsure of. It is an engineering reading, not legal advice.")}<div class="wrap prose"><p>Osuwon's own code is under the ${link(blob("LICENSE"), "MIT licence")}. The data, models and libraries keep their own terms, set out in ${link(blob("LICENSES.md"), "LICENSES.md")}.</p><p class="note">The text below is that file. What the miners use comes first, then everything else we looked at, including for miners we did not build. Each heading opens.</p>${lic.split(/^(?=## )/m).filter((p) => p.trim()).map((p, i) => { const [, name, rest] = /^## (.*)\r?\n([\s\S]*)$/.exec(p); return `<details class="part"${i ? "" : " open"}><summary><h2>${inline(name)}</h2></summary>${markdown(rest, { shift: 0 })}</details>`; }).join("")}</div>`,
});

// ---------- use it
const curls = MINERS.filter((m) => !m.ai).map((m) => [m, `curl "https://${m.slug}.ace-won.workers.dev${m.path}?${Object.entries({ [m.param]: TRY[m.key].examples[0], ...TRY[m.key].fixed }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}"`]);
page("use/", {
  title: "Use Osuwon from an AI agent or the command line",
  description: "The Telegraph MCP setup and calls an agent makes to reach Osuwon's live miners, and curl commands for the ones that need no model.",
  body: `${head("Use it", `An agent reaches the live miners through Telegraph's MCP server and pays per call in test USDC. ${OPEN} can also be called directly, for free.`)}
${section("1. Add Telegraph to your agent", `<p>The server runs on your computer and needs Node.js 20 or later. Make an API key on your Anjoman account and add test balance, set the key, then run setup. Replace <code>claude-code</code> with <code>cursor</code> or <code>claude-desktop</code> if you use those.</p><h3>macOS or Linux</h3>${pre(`export TELEGRAPH_API_KEY=anjoman_your_key_here\n${COMMAND}`)}<h3>Windows PowerShell</h3>${pre(`$env:TELEGRAPH_API_KEY = "anjoman_your_key_here"\n${COMMAND}`)}<p>For Claude Code, setup prints the <code>claude mcp add</code> command to run. To pay from your own test wallet instead, leave the key unset: setup then makes a wallet, which you fund with test USDC. We made our recorded calls that way. ${link("https://anjoman.ai/docs/using/mcp-server", "Telegraph's own instructions")}</p>`, "agent")}
${section("2. Ask a miner by name", `<p>Use the tool <code>telegraph_ask_miner</code> with these arguments. These are calls we made ourselves; each cost $0.01 in test USDC, and the ${link(`${BASE}evidence/#receipts`, "receipts are on the Evidence page")}.</p>${MCP_CALLS.map((c) => { const m = MINERS.find((x) => x.slug === c.miner); return `<h3>${m.name} ${chip(m)}</h3>${pre(JSON.stringify(c, null, 2))}`; }).join("")}<p>Only a live miner can be reached this way. When we named a rejected one, the node answered <code>miner_not_found</code>.</p>`)}
${section("Call a miner directly", `<p>${OPEN} answer anyone, up to a limit per minute, with no key and no payment. This works whatever their status on the network. It does not produce a Telegraph receipt, only the miner's own.</p>${curls.map(([m, c]) => `<h3>${m.name}</h3>${pre(c)}`).join("")}`)}
${section("Read the answer", `<p>Every miner replies with the same outer shape. The answer is in <code>result</code>.</p>${table(["Field", "What it holds"], [["<code>result</code>", "The answer, in the fields the Intent asks for. CVE's score address and the five newest miners put those fields at the top level instead, with a one-sentence <code>answer</code>"], ["<code>sources</code>", "Each source used, with its link, date and licence"], ["<code>limits</code>", "What this answer does not cover"], ["<code>method</code>", "How it was worked out"], ["<code>sha256</code>", "SHA-256 of all the other fields, as JSON with sorted keys and no spaces. A match shows the answer has not been altered since it was issued, not that it is correct"]])}<p>A failed request returns <code>error.code</code>, a message, and <code>retryable</code>, which says whether asking again may help.</p>`)}`,
});

page("404.html", { title: "Page not found: Osuwon", description: "This page does not exist.", body: `${head("Page not found", `Nothing is weighed here. ${link(BASE, "Go to the overview")}.`)}` });

// ---------- rewind
if (REWIND) {
  const cases = Object.entries(CASES).map(([id, found]) => [id, found, linkCase(id, found, null).rewind]);
  page("rewind/", rewindPage({ incidents: REWINDS, cases, still: JSON.parse(read("site/data/still-there.json")), price: JSON.parse(read("site/data/wow-reaction.json")) }, { esc, link, table, section, head }));
}

// ---------- files
const dist = new URL("site/dist/", root);
cpSync(new URL("site/assets/", root), new URL("assets/", dist), { recursive: true });
mkdirSync(new URL("assets/px/", dist), { recursive: true });
for (const [name, fill, seed] of [["to-paper", COLOR.paper, 1], ["to-paper-dark", COLOR.night, 1], ["to-black", COLOR.black, 2], ["to-acid", COLOR.acid, 4]]) writeFileSync(new URL(`assets/px/${name}.svg`, dist), dissolve(fill, seed));
layers(COLOR.black).forEach((svg, i) => writeFileSync(new URL(`assets/px/veil${i + 1}.svg`, dist), svg));
mkdirSync(new URL("data/", dist), { recursive: true });
for (const f of ["status.json", "recorded.json"]) writeFileSync(new URL(`data/${f}`, dist), JSON.stringify(json(`site/data/${f}`)));
const paths = ["", "miners/", ...MINERS.map((m) => `miners/${m.key}/`), "try/", ...(REWIND ? ["rewind/"] : []), "map/", "evidence/", "sources/", "use/"];
writeFileSync(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${ORIGIN}${BASE}${p}</loc></url>`).join("")}</urlset>\n`);
writeFileSync(new URL("site.webmanifest", dist), JSON.stringify({ name: "Osuwon", short_name: "Osuwon", start_url: BASE, scope: BASE, display: "browser", background_color: COLOR.black, theme_color: COLOR.black, icons: [192, 512].flatMap((s) => [{ src: `${BASE}assets/icons/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "any" }, { src: `${BASE}assets/icons/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose: "maskable" }]) }));
writeFileSync(new URL(".nojekyll", dist), "");
console.log("built", paths.length + 1, "pages;", live, "live;", poolEligible, "of", poolTotal, "eligible");
