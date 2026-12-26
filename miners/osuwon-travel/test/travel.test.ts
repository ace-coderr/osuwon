import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { airportsIn, flightIn, minutes, parse } from "../src/logic.ts";

const XML = `<AIRPORT_STATUS_INFORMATION><Update_Time>Sat Dec 26 19:24:49 2026 GMT</Update_Time>
<Delay_type><Name>Ground Stop Programs</Name><Ground_Stop_List><Program><ARPT>ATL</ARPT><Reason>WX:Thunderstorms</Reason><End_Time>3:15 pm EST</End_Time></Program></Ground_Stop_List></Delay_type>
<Delay_type><Name>Ground Delay Programs</Name><Ground_Delay_List><Ground_Delay><ARPT>SFO</ARPT><Reason>other</Reason><Avg>1 hour and 29 minutes</Avg><Max>6 hours and 56 minutes</Max></Ground_Delay></Ground_Delay_List></Delay_type>
<Delay_type><Name>General Arrival/Departure Delay Info</Name><Arrival_Departure_Delay_List><Delay><ARPT>MCO</ARPT><Reason>VOL:Volume</Reason><Arrival_Departure Type="Departure"><Min>31 minutes</Min><Max>45 minutes</Max><Trend>Increasing</Trend></Arrival_Departure></Delay></Arrival_Departure_Delay_List></Delay_type>
<Delay_type><Name>Airport Closures</Name><Airport_Closure_List><Airport><ARPT>LAX</ARPT><Reason>!LAX 05/277 LAX AD AP CLSD TO NON SKED TRANSIENT GA ACFT EXC PPR</Reason><Start>May 27 at 18:26 UTC.</Start><Reopen>May 28 at 16:00 UTC.</Reopen></Airport><Airport><ARPT>ASE</ARPT><Reason>!ASE 1/1 ASE AD AP CLSD</Reason><Start>x</Start><Reopen>Dec 27 at 12:00 UTC.</Reopen></Airport></Airport_Closure_List></Delay_type></AIRPORT_STATUS_INFORMATION>`;

let caller = 0;
async function ask(asked: string, xml = XML) {
  const res = await worker.fetch(new Request(`https://m.test/travel?${new URLSearchParams({ route_or_flight: asked })}`, { headers: { "cf-connecting-ip": `10.4.0.${++caller}` } }), { FETCHER: async () => new Response(xml) } as never);
  return { status: res.status, body: (await res.json()) as any };
}

test("each kind of entry is read, and a closure to private aircraft is not a disruption", async () => {
  const read = parse(XML)!;
  assert.equal(read.updated, "2026-12-26T19:24:49Z");
  assert.equal(minutes("6 hours and 56 minutes"), 416);
  for (const [asked, disrupted, status, delay] of [["ATL", true, "ground stop", null], ["sfo", true, "ground delay program", 89], ["MCO", true, "delays", 31], ["LAX", false, "no FAA delay reported", null], ["ASE", true, "closed", null], ["DEN", false, "no FAA delay reported", null]] as const) {
    const { body } = await ask(asked);
    assert.deepEqual([body.disrupted, body.status, body.delay_minutes], [disrupted, status, delay], asked);
  }
});

test("names, cities, routes and flight numbers", () => {
  assert.deepEqual(airportsIn("New York"), ["JFK", "LGA", "EWR"]);
  assert.deepEqual(airportsIn("jfk-lax"), ["JFK", "LAX"]);
  assert.deepEqual(airportsIn("Miami to Boston"), ["MIA", "BOS"]);
  assert.deepEqual(airportsIn("Chicago O'Hare"), ["ORD"]);
  assert.deepEqual(airportsIn("Is there an FAA ground stop at KATL?"), ["ATL"]);
  assert.deepEqual(airportsIn("Washington Dulles"), ["IAD"]);
  assert.deepEqual(airportsIn("LHR"), []);
  assert.deepEqual(airportsIn("any delays at ord today"), ["ORD"]);
  assert.deepEqual(airportsIn("sfo delays"), ["SFO"]);
  assert.deepEqual(airportsIn("Myrtle Beach"), ["MYR"]);
  assert.deepEqual([flightIn("DL404"), flightIn("Is Delta flight 404 late"), flightIn("ATL"), flightIn("I-95 traffic")], ["DL404", "Delta 404", null, null]);
});

test("a flight gets no verdict of its own; other countries and days get none", async () => {
  assert.equal((await ask("Is DL404 delayed today, and is there an FAA ground stop at ATL?")).body.disrupted, true);
  assert.equal((await ask("DL404 from DEN")).body.disrupted, null);
  assert.equal((await ask("DL404")).body.disrupted, null);
  for (const asked of ["Heathrow", "Lagos", "LHR", "Will Denver be delayed tomorrow?", "Penn Station"]) {
    const r = await ask(asked);
    assert.deepEqual([r.status, r.body.disrupted], [200, null], asked);
  }
});
