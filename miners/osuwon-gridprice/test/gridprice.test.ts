import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import worker from "../src/index.ts";
import { fromPacific, nodeIn, prices, unzip, when } from "../src/logic.ts";

/** A zip of one file as CAISO writes it: sizes left out of the local header, given in the directory. */
function zip(name: string, text: string): Uint8Array {
  const data = deflateRawSync(Buffer.from(text)), n = Buffer.from(name);
  const local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
  dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + data.length, 16);
  return new Uint8Array(Buffer.concat([local, n, data, dir, n, end]));
}
const HEAD = "INTERVALSTARTTIME_GMT,INTERVALENDTIME_GMT,OPR_DT,OPR_HR,OPR_INTERVAL,NODE_ID_XML,NODE_ID,NODE,MARKET_RUN_ID,LMP_TYPE,XML_DATA_ITEM,PNODE_RESMRID,GRP_TYPE,POS,MW,GROUP";
const row = (start: string, node: string, type: string, v: number) => `${start},,,,0,${node},${node},${node},DAM,${type},,${node},ALL_APNODES,0,${v},1`;
const csv = (node: string) => [HEAD, row("2026-12-20T18:00:00-00:00", node, "LMP", 38.7636), row("2026-12-20T18:00:00-00:00", node, "MCE", 23.63871), row("2026-12-20T18:00:00-00:00", node, "MCC", 14.57647)].join("\n");

let caller = 0;
async function ask(params: Record<string, string>, fetcher: (url: string) => Promise<Response>) {
  const res = await worker.fetch(new Request(`https://m.test/gridprice?${new URLSearchParams(params)}`, { headers: { "cf-connecting-ip": `10.3.0.${++caller}` } }), { FETCHER: fetcher, RETRY_MS: 0 } as never);
  return { status: res.status, body: (await res.json()) as any };
}
const serves = (bytes: Uint8Array) => async () => new Response(bytes);

test("the price and its parts are read from CAISO's zip", async () => {
  const { body } = await ask({ node_or_zone: "NP15", interval_start: "2026-12-20T18:00:00Z" }, serves(zip("x.csv", csv("TH_NP15_GEN-APND"))));
  assert.deepEqual([body.lmp_usd_per_mwh, body.node_or_zone, body.interval_start, body.energy_usd_per_mwh, body.currency], [38.7636, "TH_NP15_GEN-APND", "2026-12-20T18:00:00Z", 23.63871, "USD"]);
  assert.match(body.answer, /\$38\.76 per MWh/);
  assert.equal((await unzip(zip("y.xml", "<a/>"))).name, "y.xml");
  assert.equal(prices(csv("A_B"), "C_D").length, 0);
});

test("names, node ids and other operators", () => {
  const is = (text: string) => { const n = nodeIn(text); return "node" in n ? n.node : "elsewhere" in n ? "elsewhere" : "all" in n ? "all" : null; };
  assert.deepEqual(
    ["NP15", "SP 15 hub", "PG&E", "San Diego", "southern california edison", "Southern California", "th_zp26_gen-apnd", "CAPTJACK_5_N003", "ERCOT Houston hub", "PJM", "CAISO", "Los Angeles", "my node"].map(is),
    ["TH_NP15_GEN-APND", "TH_SP15_GEN-APND", "DLAP_PGAE-APND", "DLAP_SDGE-APND", "DLAP_SCE-APND", "TH_SP15_GEN-APND", "TH_ZP26_GEN-APND", "CAPTJACK_5_N003", "elsewhere", "elsewhere", "all", null, null],
  );
});

test("a hub or load area id without its ending is completed", () => {
  assert.deepEqual(["TH_NP15", "th_sp15_gen", "DLAP_PGAE"].map((t) => (nodeIn(t) as { node: string }).node), ["TH_NP15_GEN-APND", "TH_SP15_GEN-APND", "DLAP_PGAE-APND"]);
});

test("times are read as written, Pacific when no offset is given", () => {
  const at = (text: string) => { const w = when(text, Date.parse("2026-12-26T20:30:00Z")); return w && [new Date(w.start).toISOString().slice(0, 16), w.hours]; };
  assert.deepEqual(at("2026-12-20T18:00:00Z"), ["2026-12-20T18:00", 1]);
  assert.deepEqual(at("2026-12-20T00:00:00-08:00"), ["2026-12-20T08:00", 1]);
  assert.deepEqual(at("2026-07-15 14:00"), ["2026-07-15T21:00", 1]);
  assert.deepEqual(at("July 4, 2026 6pm"), ["2026-07-05T01:00", 1]);
  assert.deepEqual(at("2026-12-10"), ["2026-12-10T08:00", 24]);
  assert.deepEqual(at("2026-11-01"), ["2026-11-01T07:00", 25]);
  assert.deepEqual(at("tomorrow 5pm"), ["2026-12-28T01:00", 1]);
  assert.deepEqual(at("HE18 2026-12-20"), ["2026-12-21T01:00", 1]);
  assert.deepEqual(at(""), ["2026-12-26T20:00", 1]);
  assert.deepEqual(at("12/20/2026 18:00"), ["2026-12-21T02:00", 1]);
  assert.deepEqual(at("Dec 20 6pm"), ["2026-12-21T02:00", 1]);
  assert.deepEqual(at("Dec 30 6pm"), ["2025-12-31T02:00", 1]);
  assert.deepEqual(at("2026/12/20 18:00"), ["2026-12-21T02:00", 1]);
  assert.deepEqual(at("2026-12-20 hour 18"), ["2026-12-21T01:00", 1]);
  assert.equal(at("2026-02-30"), null);
  assert.equal(at("soon"), null);
  assert.deepEqual(at("20261220T1800Z"), ["2026-12-20T18:00", 1]);
  assert.deepEqual(at("20261220T10:00-0800"), ["2026-12-20T18:00", 1]);
  assert.equal(new Date(fromPacific(2026, 3, 8, 12)).toISOString().slice(11, 16), "19:00");
});

test("no data, a future day and another operator get no price; a busy CAISO is asked again", async () => {
  const empty = zip("e.xml", "<m:ERROR><m:ERR_CODE>1000</m:ERR_CODE></m:ERROR>");
  for (const params of [{ node_or_zone: "NOT_A_NODE_1", interval_start: "2026-12-20T18:00:00Z" }, { node_or_zone: "NP15", interval_start: "2027-03-01T00:00:00Z" }, { node_or_zone: "ERCOT", interval_start: "2026-12-20T18:00:00Z" }, { node_or_zone: "NP15", interval_start: "soon" }]) {
    const r = await ask(params, serves(empty));
    assert.deepEqual([r.status, r.body.lmp_usd_per_mwh], [200, null], params.node_or_zone);
  }
  let tries = 0;
  const busy = async () => (++tries < 2 ? new Response("wait", { status: 429 }) : new Response(zip("x.csv", csv("TH_SP15_GEN-APND"))));
  const { body } = await ask({ node_or_zone: "SP15", interval_start: "2026-12-20T18:00:00Z" }, busy);
  assert.deepEqual([body.lmp_usd_per_mwh, tries], [38.7636, 2]);
});
