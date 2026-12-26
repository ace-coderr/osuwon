import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { dayFrom, nearest, placeAsked, usable, withoutDates } from "../src/logic.ts";
import { airportsNear, dayOf } from "../src/reports.ts";
import { placeFromText } from "../../../packages/geo/src/ask.ts";

const now = new Date("2026-12-26T12:00:00Z");
test("one day is read from the words, and no day is not guessed", () => {
  assert.deepEqual(["2025-07-01", "July 4, 2026", "4th of July 2026", "yesterday"].map((t) => dayFrom(t, now)), ["2025-07-01", "2026-07-04", "2026-07-04", "2026-12-25"]);
  for (const text of ["July", "last week", "2025-02-30", "from 2025-07-01 to 2025-07-03"]) assert.equal(dayFrom(text, now), null, text);
});

test("the date is taken out of a question before the place is read", () => {
  for (const [asked, place] of [["What was the high in Chicago on 2025-01-20?", "Chicago"], ["New York on July 4, 2026", "New York"], ["Miami yesterday", "Miami"], ["What was the maximum temperature recorded in Sydney on 1 July 2025?", "Sydney"], ["Phoenix, AZ", "Phoenix, AZ"]] as const) assert.equal(placeFromText(withoutDates(asked)), place, asked);
  assert.deepEqual(["2025-07-01T00:00:00Z", "2025/7/1", "07/01/2025", "20250701"].map((t) => dayFrom(t, now)), ["2025-07-01", "2025-07-01", null, null]);
});

test("the place is read from everyday phrasings, and a name made of those words is kept", () => {
  const d = "4 September 2026";
  for (const [asked, place] of [
    [`maximum temperature Addis Ababa, ${d}`, "Addis Ababa"], [`max temp London ${d}`, "London"], [`London high ${d}`, "London"], [`Chicago's high on ${d}`, "Chicago"],
    [`${d} high in Sao Paulo`, "Sao Paulo"], [`How hot did it get in Nairobi on ${d}?`, "Nairobi"], [`verify the high in Rome on ${d} was 31C`, "Rome"],
    [`The forecast said 35 degrees for Dubai on ${d}; what was actually recorded?`, "Dubai"], [`What temperature did Stockholm hit on ${d}?`, "Stockholm"],
    [`daily high for Jakarta, Indonesia on ${d}`, "Jakarta, Indonesia"], [`recorded temperature, Seoul, ${d}`, "Seoul"], [`Kano weather ${d}`, "Kano"],
    [`High Point, NC on ${d}`, "High Point, NC"], [`Temple, Texas on ${d}`, "Temple, Texas"], [`joburg ${d}`, "Johannesburg"],
  ] as const) assert.equal(placeAsked(asked), place, asked);
});

const row = (station: string, latitude: number, tmax: string, attributes = ",,W") => ({ STATION: station, NAME: `${station} FIELD, NJ US`, LATITUDE: String(latitude), LONGITUDE: "-74", TMAX: tmax, TMAX_ATTRIBUTES: attributes, TMIN: "20.0", TMIN_ATTRIBUTES: ",,W", PRCP: "0.0", PRCP_ATTRIBUTES: ",,W" });

test("a value that failed the quality check or comes from ECA&D is not used", () => {
  assert.equal(usable("30.0", ",,E"), null);
  assert.equal(usable("30.0", ",I,W"), null);
  assert.equal(usable(undefined, ",,W"), null);
  assert.deepEqual(usable(" 30.0", ",,W"), { value: 30, source: "W" });
  const best = nearest([row("A", 40.71, "31.0", ",,E"), row("B", 40.8, "32.5"), row("C", 41.2, "29.0"), row("D", 45, "10.0")], 40.71, -74, 80);
  assert.deepEqual([best?.station_id, best?.temp_max_c, best?.precipitation_mm, best?.station_name], ["B", 32.5, 0, "B FIELD, NJ US"]);
  assert.ok(Math.abs(best!.distance_km - 10) < 0.2);
});

let caller = 0;
const ask = async (location: string, date: string, fetcher: unknown) => {
  // The airport archive answers with no reports unless a test gives it some.
  const both = async (url: string, init?: unknown) => (url.includes("mesonet.") && !(fetcher as any).archive ? new Response("station,valid,tmpf\n") : (fetcher as any)(url, init));
  const res = await worker.fetch(new Request(`https://m.test/weather?${new URLSearchParams({ location, date })}`, { headers: { "cf-connecting-ip": `10.4.0.${++caller}` } }), { FETCHER: both } as any);
  return { status: res.status, body: (await res.json()) as any };
};
const noaa = async (url: string) => {
  if (url.includes("/search/")) return new Response(JSON.stringify({ results: [{ startDate: "1990-01-01", endDate: "2026-12-26", stations: [{ id: "USW00094741" }], location: { coordinates: [-74.05, 40.85] } }] }));
  return new Response(JSON.stringify([row("USW00094741", 40.85, "33.9")]));
};
const listed = (id: string, latitude: number, endDate = "2026-12-26T00:00:00") => ({ startDate: "1990-01-01T00:00:00", endDate, stations: [{ id, name: `${id} FIELD` }], location: { coordinates: [-74, latitude] } });
const stationsAt = (list: unknown[], rows: unknown[]) => async (url: string) => new Response(JSON.stringify(url.includes("/search/") ? { results: list } : rows.filter((r: any) => url.includes(r.STATION))));

test("an airport station is taken before a nearer volunteer one, and a volunteer value is not passed off for the day", async () => {
  const rows = [row("USC00280001", 40.72, "6.1", ",,H"), row("USW00094741", 40.85, "11.1")];
  const both = await ask("40.71, -74.00", "2026-07-01", stationsAt([listed("USC00280001", 40.72), listed("USW00094741", 40.85)], rows));
  assert.deepEqual([both.body.station_id, both.body.temp_max_c], ["USW00094741", 11.1]);
  // The airport has not reported the day: no figure, and why.
  const late = await ask("40.71, -74.00", "2026-12-21", stationsAt([listed("USC00280001", 40.72), listed("USW00094741", 40.85, "2026-12-16T23:59:59")], rows));
  assert.deepEqual([late.status, late.body.temp_max_c], [200, null]);
  assert.match(late.body.answer, /has not reported 2026-12-21/);
  // No airport anywhere near: the volunteer station is used, and the answer says what it is.
  const alone = await ask("40.71, -74.00", "2026-07-02", stationsAt([listed("USC00280001", 40.72)], rows));
  assert.equal(alone.body.temp_max_c, 6.1);
  assert.match(alone.body.answer, /volunteer station/);
});

test("the answer names the station and its distance; an unfinished or unnamed day gets no figure", async () => {
  const given = await ask("40.71, -74.00", "2025-07-01", noaa);
  assert.deepEqual([given.status, given.body.temp_max_c, given.body.station_id, given.body.date], [200, 33.9, "USW00094741", "2025-07-01"]);
  assert.match(given.body.answer, /33\.9 °C, at USW00094741 FIELD, NJ US .* km away/);
  for (const date of ["2999-01-01", "sometime"]) {
    const none = await ask("40.71, -74.00", date, noaa);
    assert.deepEqual([none.status, none.body.temp_max_c], [200, null], date);
  }
});

const lines = (station: string, day: string, temps: [number, number][]) => temps.map(([h, f]) => `${station},${day} ${String(h).padStart(2, "0")}:50,${f.toFixed(2)}`);
const wholeDay: [number, number][] = [[0, 70], [3, 68], [6, 69], [9, 75], [11, 80], [12, 82.4], [14, 86], [16, 84], [19, 77], [22, 72]];

test("a day is taken from airport reports only when enough of it was reported, and a lone spike is left out", () => {
  assert.deepEqual(dayOf(lines("LOS", "2026-07-15", wholeDay), "LOS", "2026-07-15"), { high: 30, low: 20, reports: 10 });
  // Evening reports only, as at Lagos on 26 June 2026: no figure.
  assert.equal(dayOf(lines("LOS", "2026-06-26", [[18, 82.4], [19, 80.6], [21, 78.8], [23, 78.8]]), "LOS", "2026-06-26"), null);
  // Eight hours, none in the afternoon.
  assert.equal(dayOf(lines("LOS", "2026-06-26", [0, 1, 2, 3, 4, 5, 6, 7].map((h) => [h, 70])), "LOS", "2026-06-26"), null);
  assert.equal(dayOf(lines("LOS", "2026-07-15", [...wholeDay, [15, 122]]), "LOS", "2026-07-15")!.high, 30);
  assert.equal(dayOf(lines("LOS", "2026-07-15", wholeDay), "ABV", "2026-07-15"), null);
});

test("the airports near a place are listed nearest first, across the date line too", () => {
  assert.equal(airportsNear(6.45, 3.39, 80)[0]!.id, "DNMM");
  assert.equal(airportsNear(51.47, -0.45, 10)[0]!.id, "EGLL");
  assert.ok(airportsNear(-16.8, 179.9, 500).some((a) => a.id.startsWith("NF")));
});

test("where NOAA has nothing usable the airport's reports answer, and say so", async () => {
  const archive = Object.assign(async (url: string) => (url.includes("mesonet.") ? new Response(["station,valid,tmpf", ...lines("DNMM", "2026-07-15", wholeDay)].join("\n")) : new Response(JSON.stringify({ results: [] }))), { archive: true });
  const r = await ask("6.45, 3.39", "2026-07-15", archive);
  assert.deepEqual([r.status, r.body.temp_max_c, r.body.temp_min_c, r.body.station_id, r.body.precipitation_mm], [200, 30, 20, "DNMM", null]);
  assert.match(r.body.answer, /30 °C, at .*\(DNMM\), .* km away, from 10 airport weather reports .*Iowa Environmental Mesonet/);
  assert.match(r.body.station_source, /Iowa/);
});

test("an archive that does not answer is said, with a usable 200", async () => {
  const down = Object.assign(async (url: string) => (url.includes("mesonet.") ? new Response("Too Many Requests", { status: 429 }) : new Response(JSON.stringify({ results: [] }))), { archive: true });
  const r = await ask("6.45, 3.39", "2026-07-16", down);
  assert.deepEqual([r.status, r.body.temp_max_c], [200, null]);
  assert.match(r.body.answer, /did not answer/);
});

test("NOAA's Global Summary of the Day is not used outside the United States", () => {
  assert.equal(usable("30.0", ",,S", "UKM00003770"), null);
  assert.equal(usable("36.4", "H,,2", "MXM00076680"), null);
  assert.deepEqual(usable("30.0", ",,S", "USW00094741"), { value: 30, source: "S" });
});

test("no station with a usable high is said, not filled in", async () => {
  const none = async () => new Response(JSON.stringify({ results: [] }));
  const r = await ask("10, 10", "2025-07-01", none);
  assert.deepEqual([r.status, r.body.temp_max_c], [200, null]);
  assert.match(r.body.answer, /no station within 80 km/);
});
