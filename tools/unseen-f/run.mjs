// Scores a batch 3 miner against its cases. node tools/unseen-f/run.mjs <miner> <cases.json> <out.json> [base url]
// Only row ids, states and figures are printed and saved.
import { readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";

const [miner, file, out, base] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
const AGENT = "osuwon-check/1.0 github.com/ace-coderr/osuwon";

async function getJson(url, init) {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { ...init, headers: { "user-agent": AGENT, ...init?.headers }, signal: AbortSignal.timeout(40_000) });
      return { status: r.status, body: await r.json() };
    } catch (error) {
      if (attempt === 4) return { status: 0, body: null, error: error.message };
      await new Promise((s) => setTimeout(s, 2000 * attempt));
    }
  }
}

const CHECKS = {
  // The feed's figure, read again through a node the miner does not use, at the block the miner names.
  async reserve(c, body) {
    if (c.feed === null) return body.attested_reserve === null && /no/i.test(body.answer ?? "") ? null : `expected no figure, got ${body.attested_reserve}`;
    if (body.attested_reserve === null || body.attested_reserve === undefined) return "no figure";
    if (String(body.contract ?? "").toLowerCase() !== c.feed.toLowerCase()) return `read ${body.contract}, not ${c.feed}`;
    if (body.unit !== c.unit) return `unit ${body.unit}, not ${c.unit}`;
    // Three nodes the miner does not use, in turn: a free node that stops answering is not a wrong answer.
    const call = async (data) => {
      for (const node of ["https://eth.drpc.org", "https://rpc.mevblocker.io", "https://cloudflare-eth.com"]) {
        const result = (await getJson(node, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: c.feed, data }, "0x" + Number(body.block_number).toString(16)] }) })).body?.result;
        if (result && result !== "0x") return result;
        await new Promise((s) => setTimeout(s, 1200));
      }
    };
    const [round, places] = [await call("0xfeaf968c"), await call("0x313ce567")];
    if (!round || !places) return "the checking node did not answer";
    const raw = BigInt("0x" + round.slice(2 + 64, 2 + 128)), dec = Number(BigInt(places));
    const micro = Number((raw * 1_000_000n + 10n ** BigInt(dec) / 2n) / 10n ** BigInt(dec));
    return body.attested_reserve === micro ? null : `reserve ${body.attested_reserve}, the feed holds ${micro}`;
  },
};

// CAISO's own file, fetched and unpacked here apart from the miner. It refuses a second request inside five seconds.
let caisoAt = 0;
async function caiso(node, start, hours) {
  const stamp = (t) => new Date(t).toISOString().slice(0, 16).replace(/-/g, "") + "-0000";
  const url = `https://oasis.caiso.com/oasisapi/SingleZip?queryname=PRC_LMP&market_run_id=DAM&version=12&resultformat=6&node=${node}&startdatetime=${stamp(Date.parse(start))}&enddatetime=${stamp(Date.parse(start) + hours * 3_600_000)}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    await new Promise((s) => setTimeout(s, Math.max(0, caisoAt + 6000 - Date.now())));
    caisoAt = Date.now();
    try {
      const r = await fetch(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(40_000) });
      if (r.status !== 200) continue;
      const b = Buffer.from(await r.arrayBuffer());
      let e = b.length - 22;
      while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
      const cd = b.readUInt32LE(e + 16), local = b.readUInt32LE(cd + 42);
      const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
      const text = inflateRawSync(b.subarray(from, from + b.readUInt32LE(cd + 20))).toString();
      const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(","));
      const type = head.indexOf("LMP_TYPE"), price = head.indexOf("MW");
      return rows.filter((x) => x[type] === "LMP").map((x) => Number(x[price]));
    } catch {}
  }
  return null;
}

CHECKS.gridprice = async (c, body) => {
  const got = body.lmp_usd_per_mwh;
  if (c.node === null) return got === null ? null : `expected no price, got ${got}`;
  if (got === null || got === undefined) return "no price";
  if (body.node_or_zone !== c.node) return `node ${body.node_or_zone}, not ${c.node}`;
  if (Date.parse(body.interval_start) !== Date.parse(c.from)) return `interval ${body.interval_start}, not ${c.from}`;
  const prices = await caiso(c.node, c.from, c.hours ?? 1);
  if (!prices?.length) return "the check could not read CAISO";
  if (prices.length !== (c.hours ?? 1)) return `CAISO gave ${prices.length} prices`;
  const want = prices.reduce((a, x) => a + x, 0) / prices.length;
  return Math.abs(got - want) < 0.000002 ? null : `price ${got}, CAISO has ${want}`;
};

// The FAA's own feed, read here when the case is scored: an airport is disrupted when it is in a ground stop, ground delay or
// delay list, or is closed to all traffic. A closure "to" one class of aircraft is not counted.
async function faaDisrupted(codes) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const xml = await (await fetch("https://nasstatus.faa.gov/api/airport-status-information", { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(30_000) })).text();
      if (!xml.includes("<AIRPORT_STATUS_INFORMATION>")) throw new Error("not the feed");
      const hit = new Set();
      for (const list of ["Ground_Delay_List", "Ground_Stop_List", "Arrival_Departure_Delay_List"]) for (const part of xml.split(`<${list}>`).slice(1)) for (const m of part.split(`</${list}>`)[0].matchAll(/<ARPT>([^<]+)/g)) hit.add(m[1]);
      for (const m of xml.matchAll(/<Airport><ARPT>([^<]+)<\/ARPT><Reason>([^<]*)/g)) if (!/CLSD\s+TO\b/.test(m[2])) hit.add(m[1]);
      return codes.some((c) => hit.has(c));
    } catch {
      await new Promise((s) => setTimeout(s, 4000 * attempt));
    }
  }
  return null;
}

CHECKS.travel = async (c, body) => {
  if (c.kind === "none") return body.disrupted === null ? null : `expected no answer, got ${body.disrupted}`;
  const given = (body.airports ?? []).map((a) => a.code).join(",");
  if (given !== c.airports.join(",")) return `airports ${given || "none"}, not ${c.airports.join(",") || "none"}`;
  if (!c.airports.length) return body.disrupted === null ? null : `expected no verdict on a flight, got ${body.disrupted}`;
  const now = await faaDisrupted(c.airports);
  if (now === null) return "the check could not read the FAA";
  // A flight is not known: a disrupted airport is reported, a clear one says nothing of the flight.
  const want = c.kind === "flight" ? (now ? true : null) : now;
  return body.disrupted === want ? null : `disrupted ${body.disrupted}, the FAA feed gives ${want}`;
};

// The rate worked out here from the banks' own pages: the ECB's cross when it quotes both currencies, else the Polish
// central bank's tables. Its weekly table B dates both sides of a pair that needs it.
const ECB = new Set("EUR AUD BRL CAD CHF CNY CZK DKK GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR".split(" "));
const shift = (day, days) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
async function ecbCross(from, to, date) {
  const series = [from, to].filter((c) => c !== "EUR");
  const url = `https://data-api.ecb.europa.eu/service/data/EXR/D.${[...new Set(series)].join("+")}.EUR.SP00.A?startPeriod=${shift(date, -12)}&endPeriod=${date}&format=csvdata`;
  const text = await (await fetch(url, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(40_000) })).text();
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(","));
  const [cur, day, value] = ["CURRENCY", "TIME_PERIOD", "OBS_VALUE"].map((h) => head.indexOf(h));
  const days = {};
  for (const r of rows) (days[r[day]] ??= {})[r[cur]] = Number(r[value]);
  const last = Object.keys(days).sort().reverse().find((d) => series.every((s) => days[d][s]));
  const per = (c) => (c === "EUR" ? 1 : days[last][c]);
  return last ? { rate: per(to) / per(from), date: last } : null;
}
async function nbpRow(table, date) {
  const r = await fetch(`https://api.nbp.pl/api/exchangerates/tables/${table}/${shift(date, -20)}/${date}/?format=json`, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(40_000) });
  return r.ok ? (await r.json()).at(-1) : null;
}
async function nbpCross(from, to, date) {
  let a = await nbpRow("A", date);
  const inA = (c) => c === "PLN" || a.rates.some((x) => x.code === c);
  let b = null;
  if (!inA(from) || !inA(to)) {
    b = await nbpRow("B", date);
    a = await nbpRow("A", b.effectiveDate);
  }
  const mid = (c) => (c === "PLN" ? 1 : (a.rates.find((x) => x.code === c) ?? b?.rates.find((x) => x.code === c))?.mid);
  return mid(from) && mid(to) ? { rate: mid(from) / mid(to), date: (b ?? a).effectiveDate } : null;
}

CHECKS.currency = async (c, body) => {
  const got = body.converted_amount;
  if (c.codes === null) return got === null ? null : `expected no figure, got ${got}`;
  if (got === null || got === undefined) return "no figure";
  const [from, to] = c.codes;
  if (body.from_currency !== from || body.to_currency !== to) return `read ${body.from_currency} to ${body.to_currency}`;
  const date = c.date ?? new Date().toISOString().slice(0, 10);
  const cross = ECB.has(from) && ECB.has(to) ? await ecbCross(from, to, date) : await nbpCross(from, to, date);
  if (!cross) return "the check could not work out the rate";
  if (body.rate_date !== cross.date) return `rate date ${body.rate_date}, not ${cross.date}`;
  const want = c.amount * cross.rate;
  return Math.abs(got - want) <= Math.max(want * 0.0002, 0.005) ? null : `${got}, the check gets ${want}`;
};

// The quoted words must be in the cited page's own Markdown, which the check reads itself.
const bare = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/<[^>]*>/g, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const NOT_SAID = /do(es)? not say|don't say|doesn't say/i;
CHECKS.knowledge = async (c, body) => {
  if (c.kind === "general") return body.knowledge_topic === "general" ? null : `topic ${body.knowledge_topic}`;
  if (body.knowledge_topic !== "telegraph") return `topic ${body.knowledge_topic}`;
  if (!(body.brief?.length > 0 && body.brief.length <= 80)) return "brief missing or over 80 characters";
  if (c.kind === "nodoc") return NOT_SAID.test(body.answer) ? null : "expected it to say the docs do not say";
  if (NOT_SAID.test(body.answer)) return "said the docs do not say";
  const url = body.sources?.[0] ?? "";
  const page = /^https:\/\/anjoman\.ai\/docs\/([a-z0-9/-]+)/.exec(url)?.[1];
  if (!page || !c.pages.includes(page)) return `cited ${url || "nothing"}`;
  if (!new RegExp(c.expect, "i").test(body.answer)) return `answer lacks ${c.expect}`;
  const quote = /“([^”]*)”/.exec(body.answer)?.[1];
  if (!quote) return "no quote";
  if (quote.split(/\s+/).length > 60) return "quote over 60 words";
  const text = bare(await (await fetch(`https://raw.githubusercontent.com/telegraphprotocol/telegraph-docs/main/${page}.md`, { headers: { "user-agent": AGENT }, signal: AbortSignal.timeout(40_000) })).text());
  return quote.split("…").every((part) => text.includes(bare(part))) ? null : "the quote is not in the page";
};

const PATHS = { knowledge: "/knowledge", reserve: "/reserve", gridprice: "/gridprice", travel: "/travel", currency: "/currency" };
const url = base ?? `https://osuwon-${miner}.ace-won.workers.dev`;
const results = [];
for (const c of cases) {
  const { status, body } = await getJson(`${url}${PATHS[miner]}?${new URLSearchParams(c.params)}`);
  // A source the check itself cannot reach (this computer's name lookups fail at times) is tried again, not judged wrong.
  let why = status !== 200 || !body?.answer ? `status ${status}` : undefined;
  for (let attempt = 1; why === undefined; attempt++) {
    try {
      why = await CHECKS[miner](c, body);
    } catch {
      if (attempt === 5) why = "the check could not reach its source";
      else await new Promise((s) => setTimeout(s, 5000 * attempt));
    }
  }
  results.push({ id: c.id, status, pass: why === null, ...(why ? { why } : {}) });
  console.log(c.id, why ?? "pass");
  await new Promise((s) => setTimeout(s, miner === "gridprice" ? 7000 : 1600));
}
const passed = results.filter((r) => r.pass).length;
writeFileSync(out, JSON.stringify({ miner, cases: file, at: new Date().toISOString(), passed, of: results.length, results }, null, 1) + "\n");
console.log(`${passed} of ${results.length}`);
