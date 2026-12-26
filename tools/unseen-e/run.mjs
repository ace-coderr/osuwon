// Scores one of the second batch's miners against its cases: node run.mjs <name> <base url> [out.json] [set]
// The cases and these checks were committed before the code they score was written. Each truth is read here, with its own code,
// from the chain or the public record itself: for Ethereum, Base and Arbitrum through Nodies, which no miner here reads.
import { readFileSync, writeFileSync } from "node:fs";

const [name, base, out, set = name] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(`${set}.json`, import.meta.url), "utf8"));
const PATHS = { gas: "/gas", balance: "/balance", supply: "/supply", hashprice: "/hashprice", weather: "/weather", sla: "/sla", sensor: "/sensor", tx: "/tx" };
const UA = "research-client/1.0 github.com/ace-coderr/osuwon";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(url, init = {}) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { ...init, headers: { "user-agent": UA, ...init.headers }, signal: AbortSignal.timeout(40_000) });
      const text = await res.text();
      try { return { status: res.status, body: JSON.parse(text) }; } catch { return { status: res.status, body: text }; }
    } catch (error) {
      if (i === 4) throw error;
      await sleep(3000);
    }
  }
}
const eq = (wrong, label, got, want) => { if (got !== want) wrong.push(`${label}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
const near = (wrong, label, got, want, relative) => { if (!(typeof got === "number" && Math.abs(got - want) <= Math.abs(want) * relative + 1e-9)) wrong.push(`${label}: ${JSON.stringify(got)}, the source gives ${want}`); };

const TRUTH = {
  1: "https://ethereum-public.nodies.app", 8453: "https://base-public.nodies.app", 42161: "https://arbitrum-one-public.nodies.app",
  10: "https://optimism-rpc.publicnode.com", 137: "https://poly.api.pocket.network", 56: "https://bsc-dataseed.bnbchain.org", 43114: "https://avax.api.pocket.network",
};
async function rpc(chain, method, params = []) {
  for (let i = 0; ; i++) {
    const { body } = await request(TRUTH[chain], { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    if (body?.result !== undefined) return body.result;
    if (i === 4) throw new Error(`truth ${method} on ${chain}: ${JSON.stringify(body).slice(0, 120)}`);
    await sleep(2000);
  }
}
const hex = (n) => "0x" + n.toString(16);
const units = (raw, decimals) => Number(raw) / 10 ** decimals;
const call = (chain, to, data, block) => rpc(chain, "eth_call", [{ to, data }, block]);
const decimalsOf = async (chain, token) => Number(BigInt(await call(chain, token, "0x313ce567", "latest")));
const word = (address) => address.slice(2).toLowerCase().padStart(64, "0");

const checks = {
  async gas(e, q, b, wrong) {
    if (e.chain_id === null) return void (b.gas_price_gwei === null || wrong.push(`a gas price (${b.gas_price_gwei}) for a chain that is not covered`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    if (!(typeof b.gas_price_gwei === "number" && b.gas_price_gwei > 0)) return void wrong.push(`gas_price_gwei ${b.gas_price_gwei}`);
    // Gas moves block by block: a third provider's figure now should be of the same order.
    const now = Number(BigInt(await rpc(e.chain_id, "eth_gasPrice"))) / 1e9;
    if (!(b.gas_price_gwei <= now * 3 && b.gas_price_gwei >= now / 3)) wrong.push(`gas_price_gwei ${b.gas_price_gwei}, a third provider gives ${now}`);
    near(wrong, "transfer_fee_native", b.transfer_fee_native, (b.gas_price_gwei * 21000) / 1e9, 0.001);
    if (typeof b.answer !== "string" || !b.answer.includes("gwei")) wrong.push("no answer sentence with gwei");
  },
  async balance(e, q, b, wrong) {
    if (!e.known) return void (b.balance === null || wrong.push(`a balance (${b.balance}) where none can be known`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    if (!(typeof b.balance === "number" && typeof b.block_number === "number" && typeof b.address === "string")) return void wrong.push(`balance ${b.balance} at block ${b.block_number}`);
    if (q.address.startsWith("0x")) eq(wrong, "address", b.address.toLowerCase(), q.address.toLowerCase());
    let want;
    if (e.contract) {
      want = units(BigInt(await call(e.chain_id, e.contract, "0x70a08231" + word(b.address), hex(b.block_number))), await decimalsOf(e.chain_id, e.contract));
      eq(wrong, "token_contract", b.token_contract?.toLowerCase(), e.contract.toLowerCase());
    } else want = units(BigInt(await rpc(e.chain_id, "eth_getBalance", [b.address, hex(b.block_number)])), 18);
    near(wrong, "balance", b.balance, want, 1e-9);
  },
  async supply(e, q, b, wrong) {
    if (!e.known) return void (b.total_supply === null || wrong.push(`a supply (${b.total_supply}) where none can be known`));
    eq(wrong, "chain_id", b.chain_id, e.chain_id);
    eq(wrong, "contract", b.contract?.toLowerCase(), e.contract.toLowerCase());
    if (typeof b.symbol !== "string" || !b.symbol.toUpperCase().replace("₮", "T").startsWith(e.symbol)) wrong.push(`symbol ${b.symbol}, expected ${e.symbol}`);
    if (!(typeof b.total_supply === "number" && typeof b.block_number === "number")) return void wrong.push(`total_supply ${b.total_supply} at block ${b.block_number}`);
    const want = units(BigInt(await call(e.chain_id, e.contract, "0x18160ddd", hex(b.block_number))), await decimalsOf(e.chain_id, e.contract));
    near(wrong, "total_supply", b.total_supply, want, 1e-9);
  },
  async hashprice(e, q, b, wrong) {
    if (!e.mined) return void (b.hashprice_sats_per_ph_day === null || wrong.push(`a hashprice (${b.hashprice_sats_per_ph_day}) for a block not mined`));
    const esplora = "https://blockstream.info/api";
    // Where the question is put in words, the case says which block it means.
    const height = e.height ?? q.block_height;
    const hash = String((await request(`${esplora}/block-height/${height}`)).body);
    const block = (await request(`${esplora}/block/${hash}`)).body;
    const coinbase = (await request(`${esplora}/block/${hash}/txs/0`)).body[0];
    const reward = coinbase.vout.reduce((t, o) => t + o.value, 0);
    eq(wrong, "block_height", b.block_height, height);
    // Satoshis a day for 1 PH/s: the block's reward, 144 blocks a day, over the network's PH/s implied by the difficulty.
    near(wrong, "hashprice", b.hashprice_sats_per_ph_day, (reward * 144) / ((block.difficulty * 2 ** 32) / 600 / 1e15), 1e-6);
  },
};

const NCEI = "https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&dataTypes=TMAX&units=metric&includeAttributes=1&includeStationLocation=1&format=json";
const km = (a, b, c, d) => {
  const r = Math.PI / 180;
  return 12742 * Math.asin(Math.sqrt(Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2));
};

/** The window a period names, worked out here and not taken from the miner. Null for one that cannot be measured. */
function windowOf(period, now = Date.now()) {
  const day = 86_400_000, utc = (y, m) => Date.UTC(y, m, 1), today = new Date(now), y = today.getUTCFullYear();
  const last = /^(?:(?:over )?the past |last |past )(\d+|thirty) days$/.exec(period)?.[1];
  if (last) return [now - (last === "thirty" ? 30 : +last) * day, now];
  const range = /^(\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)$/.exec(period);
  if (range) return [Date.parse(range[1]), Math.min(now, Date.parse(range[2]) + day)];
  const since = /^since (\d{4}-\d\d-\d\d)$/.exec(period);
  if (since) return [Date.parse(since[1]), now];
  if (period === "current month") return [utc(y, today.getUTCMonth()), now];
  if (period === "last calendar month") return [utc(y, today.getUTCMonth() - 1), utc(y, today.getUTCMonth())];
  const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
  // A month named without a year is the latest one that has begun.
  if (months.includes(period.toLowerCase())) {
    const m = months.indexOf(period.toLowerCase()), year = m <= today.getUTCMonth() ? y : y - 1;
    return [utc(year, m), Math.min(now, utc(year, m + 1))];
  }
  const named = /^(\w+) (\d{4})$/.exec(period);
  if (named && months.includes(named[1].toLowerCase())) return [utc(+named[2], months.indexOf(named[1].toLowerCase())), Math.min(now, utc(+named[2], months.indexOf(named[1].toLowerCase()) + 1))];
  const quarter = /^Q([1-4]) (\d{4})$/.exec(period);
  if (quarter) return [utc(+quarter[2], (quarter[1] - 1) * 3), Math.min(now, utc(+quarter[2], quarter[1] * 3))];
  if (/^\d{4}$/.test(period) && +period <= y) return [utc(+period, 0), Math.min(now, utc(+period + 1, 0))];
  return null;
}

/**
 * GitHub's downtime as its status page counts it: a component's major outage in full, its partial outage at three tenths,
 * "degraded" at nothing. Returned as [start, end, weight]. An incident with no component status is counted whole when GitHub
 * calls it major or critical, and only for the whole service.
 */
function githubSpans(list, name) {
  const weight = { major_outage: 1, partial_outage: 0.3 }, spans = [];
  for (const i of list) {
    const end = Date.parse(i.resolved_at ?? "") || Date.now(), state = new Map();
    let any = false;
    for (const u of [...i.incident_updates].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
      for (const c of u.affected_components ?? []) {
        any = true;
        if (name && c.name !== name) continue;
        const was = state.get(c.name), at = Date.parse(u.created_at);
        if (was && weight[was.status]) spans.push([was.at, at, weight[was.status]]);
        state.set(c.name, { status: c.new_status, at });
      }
    }
    for (const was of state.values()) if (weight[was.status]) spans.push([was.at, end, weight[was.status]]);
    if (!any && !name && ["major", "critical"].includes(i.impact)) spans.push([Date.parse(i.started_at ?? i.created_at), end, 1]);
  }
  return spans;
}

/** Percentage of the window outside the provider's posted incidents, or null when its list does not reach the window's start. */
async function uptimeFrom(e, [from, to]) {
  let oldest, spans;
  if (e.provider === "statuspage") {
    const list = (await request(`https://${e.host}/api/v2/incidents.json`)).body.incidents;
    oldest = Math.min(...list.map((i) => Date.parse(i.created_at)));
    // A service given in regions ("Zoom Phone - APAC") counts an outage in any of them.
    spans = githubSpans(e.name ? list.map((i) => ({ ...i, incident_updates: i.incident_updates.map((u) => ({ ...u, affected_components: (u.affected_components ?? []).map((c) => (c.name.startsWith(`${e.name} - `) ? { ...c, name: e.name } : c)) })) })) : list, e.name);
  } else if (e.provider === "googlefeed") {
    const list = (await request(e.feed)).body;
    oldest = Math.min(...list.map((i) => Date.parse(i.begin)));
    spans = list.filter((i) => ["SERVICE_OUTAGE", "SERVICE_DISRUPTION"].includes(i.status_impact) && (!e.name ? i.affected_products.some((p) => p.title !== "ChromeOS") : i.affected_products.some((p) => p.title === e.name))).map((i) => [Date.parse(i.begin), Date.parse(i.end ?? "") || Date.now()]);
  } else if (e.provider === "github") {
    const list = (await request("https://www.githubstatus.com/api/v2/incidents.json")).body.incidents;
    oldest = Math.min(...list.map((i) => Date.parse(i.created_at)));
    spans = githubSpans(list, e.name);
  } else if (e.provider === "google") {
    const list = (await request("https://status.cloud.google.com/incidents.json")).body;
    oldest = Math.min(...list.map((i) => Date.parse(i.begin)));
    spans = list.filter((i) => ["SERVICE_OUTAGE", "SERVICE_DISRUPTION"].includes(i.status_impact) && i.affected_products.some((p) => p.title === e.name)).map((i) => [Date.parse(i.begin), Date.parse(i.end ?? "") || Date.now()]);
  } else {
    const list = (await request("https://slack-status.com/api/v2.0.0/history")).body;
    oldest = Math.min(...list.map((i) => Date.parse(i.date_created)));
    spans = list.filter((i) => ["incident", "outage"].includes(i.type)).map((i) => [Date.parse(i.date_created), Date.parse(i.date_updated)]);
  }
  if (oldest > from) return null;
  // Between each pair of edges, the heaviest span that covers them counts.
  const edges = [...new Set(spans.flatMap(([a, b]) => [a, b]).map((x) => Math.min(to, Math.max(from, x))))].sort((x, y) => x - y);
  let down = 0;
  for (let k = 1; k < edges.length; k++) down += (edges[k] - edges[k - 1]) * Math.max(0, ...spans.filter(([a, b]) => a <= edges[k - 1] && b >= edges[k]).map((s) => s[2] ?? 1));
  return 100 * (1 - down / (to - from));
}

const NWS_FIELD = { temperature: "temperature", wind_speed: "windSpeed", pressure: "barometricPressure", humidity: "relativeHumidity", dew_point: "dewpoint" };
const NDBC_COLUMN = { wave_height: "WVHT", water_temperature: "WTMP", wind_speed: "WSPD", pressure: "PRES", temperature: "ATMP" };
const USGS_CODE = { discharge: "00060", gage_height: "00065", water_temperature: "00010" };

/** The station's own reading at the time the miner says it was made. */
async function readingAt(e, when) {
  if (e.net === "nws") {
    const list = (await request(`https://api.weather.gov/stations/${e.station}/observations?limit=200`)).body.features;
    const v = list.find((f) => Date.parse(f.properties.timestamp) === when)?.properties[NWS_FIELD[e.kind]]?.value;
    return v == null ? null : e.kind === "pressure" ? v / 100 : v;
  }
  if (e.net === "ndbc") {
    // NDBC's file is cached for ten minutes on the way; a copy that old can lack the row the miner read, so a fresh one is asked for.
    const lines = String((await request(`https://www.ndbc.noaa.gov/data/realtime2/${e.station}.txt?t=${Date.now()}`)).body).split("\n");
    const at = lines[0].replace("#", "").trim().split(/\s+/).indexOf(NDBC_COLUMN[e.kind]);
    const row = lines.slice(2).map((l) => l.trim().split(/\s+/)).find((c) => Date.UTC(+c[0], c[1] - 1, +c[2], +c[3], +c[4]) === when);
    return row && row[at] !== "MM" ? Number(row[at]) : null;
  }
  const series = (await request(`https://waterservices.usgs.gov/nwis/iv/?format=json&period=P7D&sites=${e.station}&parameterCd=${USGS_CODE[e.kind]}`)).body.value.timeSeries;
  const found = series.flatMap((s) => s.values.flatMap((block) => block.value)).find((v) => Date.parse(v.dateTime) === when);
  if (found) return Number(found.value);
  // The older service can be some minutes behind the newer one, which is asked for that moment.
  const newer = (await request(`https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items?f=json&monitoring_location_id=USGS-${e.station}&parameter_code=${USGS_CODE[e.kind]}&datetime=${new Date(when).toISOString()}`)).body?.features?.[0];
  return newer ? Number(newer.properties.value) : null;
}

// The worldwide cases are compared with a second record of the same day: NOAA's hourly reports at the case's airport.
const HOURLY = "https://www.ncei.noaa.gov/access/services/data/v1?dataset=global-historical-climatology-network-hourly&format=json&dataTypes=temperature,DATE";
async function worldwide(e, b, wrong) {
  if (e.recorded === false) return void (b.temp_max_c === null || wrong.push(`a high (${b.temp_max_c}) where none is recorded`));
  eq(wrong, "date", b.date, e.date);
  if (!(typeof b.temp_max_c === "number" && typeof b.station_id === "string")) return void wrong.push(`temp_max_c ${b.temp_max_c} from station ${b.station_id}`);
  if (!(typeof b.station_distance_km === "number" && b.station_distance_km <= 80)) wrong.push(`station_distance_km ${b.station_distance_km}`);
  if (typeof b.answer !== "string" || !b.answer.includes("km") || !/NOAA|Iowa/.test(b.answer)) wrong.push("the answer does not give the station's distance and source");
  if (!e.ghcn) return;
  // The local day, by the longitude: enough for the warmest hours, which are what is compared.
  const from = Date.parse(`${e.date}T00:00:00Z`) - Math.round(e.lon / 15) * 3_600_000;
  const at = (ms) => new Date(ms).toISOString().slice(0, 19);
  const got = (await request(`${HOURLY}&stations=${e.ghcn}&startDate=${at(from)}&endDate=${at(from + 86_399_000)}`)).body;
  const temps = (Array.isArray(got) ? got : []).map((r) => Number(r.temperature)).filter(Number.isFinite);
  if (temps.length < 8) return;
  const high = Math.max(...temps);
  if (!(Math.abs(b.temp_max_c - high) <= 2.5)) wrong.push(`temp_max_c ${b.temp_max_c}, NOAA's hourly reports at ${e.ghcn} reach ${high}`);
}

Object.assign(checks, {
  async weather(e, q, b, wrong) {
    if (e.worldwide) return worldwide(e, b, wrong);
    if (e.recorded === false || (e.recorded === "any" && b.temp_max_c === null)) return void (b.temp_max_c === null || wrong.push(`a high (${b.temp_max_c}) where none is recorded`));
    eq(wrong, "date", b.date, e.date);
    if (!(typeof b.temp_max_c === "number" && typeof b.station_id === "string")) return void wrong.push(`temp_max_c ${b.temp_max_c} from station ${b.station_id}`);
    const row = (await request(`${NCEI}&stations=${b.station_id}&startDate=${e.date}&endDate=${e.date}`)).body[0];
    near(wrong, "temp_max_c", b.temp_max_c, Number(row?.TMAX), 0.001);
    if (String(row?.TMAX_ATTRIBUTES).split(",")[2] === "E") wrong.push("the value is an ECA&D one, which may not be used");
    // In the United States an airport station records midnight to midnight; a volunteer one is mostly read in the morning.
    if (e.prefix && !b.station_id.startsWith(e.prefix)) wrong.push(`station ${b.station_id} (${b.station_name}), where an airport station is expected`);
    const far = km(e.lat, e.lon, Number(row?.LATITUDE), Number(row?.LONGITUDE));
    if (!(far <= 100)) wrong.push(`the station is ${Math.round(far)} km from the place`);
    if (!(Math.abs(b.station_distance_km - far) <= 25)) wrong.push(`station_distance_km ${b.station_distance_km}, measured here ${far.toFixed(1)}`);
    if (typeof b.answer !== "string" || !b.answer.includes("km")) wrong.push("the answer does not give the station's distance");
  },
  async sla(e, q, b, wrong) {
    const span = e.provider && windowOf(q.period);
    const want = span ? await uptimeFrom(e, span) : null;
    if (want === null) return void (b.uptime_pct === null || wrong.push(`an uptime (${b.uptime_pct}) that cannot be known`));
    near(wrong, "uptime_pct", b.uptime_pct, want, 0.0001);
    eq(wrong, "sla_target_pct", b.sla_target_pct, e.target);
    eq(wrong, "compliant", b.compliant, e.target === null ? null : b.uptime_pct >= e.target);
    if (typeof b.answer !== "string" || !/own (status )?record/i.test(b.answer)) wrong.push("the answer does not say it is the provider's own record");
  },
  async sensor(e, q, b, wrong) {
    if (!e.available) return void (b.value === null || wrong.push(`a value (${b.value}) where there is no current reading`));
    if (!(typeof b.value === "number" && typeof b.unit === "string")) return void wrong.push(`value ${b.value} ${b.unit}`);
    const when = Date.parse(b.observed_at);
    if (!(Date.now() - when < 2 * 86_400_000)) wrong.push(`observed_at ${b.observed_at} is not current`);
    const want = await readingAt(e, when);
    if (want === null) return void wrong.push(`the station has no reading at ${b.observed_at}`);
    if (!(Math.abs(b.value - want) <= Math.abs(want) * 0.002 + 0.05)) wrong.push(`value ${b.value}, the station gives ${want}`);
  },
  async tx(e, q, b, wrong) {
    eq(wrong, "status", b.status, e.status);
    if (e.status !== "confirmed" && e.status !== "reverted") return void (b.block_number === null || wrong.push(`a block (${b.block_number}) for a transaction with none`));
    // Where the hash is put in other words, the case says which one is meant.
    const hash = e.hash ?? q.tx_hash;
    const [seen, receipt] = [await rpc(e.chain_id, "eth_getTransactionByHash", [hash]), await rpc(e.chain_id, "eth_getTransactionReceipt", [hash])];
    eq(wrong, "block_number", b.block_number, Number(BigInt(receipt.blockNumber)));
    if (e.block) eq(wrong, "block_number", b.block_number, e.block);
    eq(wrong, "from", b.from?.toLowerCase(), seen.from.toLowerCase());
    eq(wrong, "to", b.to?.toLowerCase() ?? null, seen.to?.toLowerCase() ?? null);
    near(wrong, "value_eth", b.value_eth, Number(BigInt(seen.value)) / 1e18, 1e-9);
  },
});

const results = [];
for (const c of cases) {
  const url = `${base}${PATHS[name]}?${new URLSearchParams(Object.entries(c.ask).map(([k, v]) => [k, String(v)]))}`;
  const wrong = [];
  let status = 0, body = null;
  const started = Date.now();
  try {
    ({ status, body } = await request(url));
    if (status !== 200) wrong.push(`HTTP ${status}: ${JSON.stringify(body).slice(0, 160)}`);
    else await checks[name](c.expect, c.ask, body, wrong);
  } catch (error) {
    wrong.push(`check failed: ${error.message.slice(0, 160)}`);
  }
  results.push({ id: c.id, ask: c.ask, pass: wrong.length === 0, ...(wrong.length && { wrong }), status, ms: Date.now() - started });
  console.log(`${c.id} ${wrong.length ? "FAIL " + wrong.join("; ") : "pass"}`);
  await sleep(1500);
}
const passed = results.filter((r) => r.pass).length;
console.log(`${name}: ${passed} of ${results.length}`);
if (out) writeFileSync(out, JSON.stringify({ name, set, at: new Date().toISOString().slice(0, 19) + "Z", passed, of: results.length, results }, null, 1) + "\n");
