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

const PATHS = { reserve: "/reserve", gridprice: "/gridprice", travel: "/travel" };
const url = base ?? `https://osuwon-${miner}.ace-won.workers.dev`;
const results = [];
for (const c of cases) {
  const { status, body } = await getJson(`${url}${PATHS[miner]}?${new URLSearchParams(c.params)}`);
  const why = status !== 200 || !body?.answer ? `status ${status}` : await CHECKS[miner](c, body);
  results.push({ id: c.id, status, pass: why === null, ...(why ? { why } : {}) });
  console.log(c.id, why ?? "pass");
  await new Promise((s) => setTimeout(s, miner === "gridprice" ? 7000 : 1600));
}
const passed = results.filter((r) => r.pass).length;
writeFileSync(out, JSON.stringify({ miner, cases: file, at: new Date().toISOString(), passed, of: results.length, results }, null, 1) + "\n");
console.log(`${passed} of ${results.length}`);
