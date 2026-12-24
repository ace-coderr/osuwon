// Scores one of the four miners against its twenty cases: node run.mjs <name> <base url> [out.json]
// The cases and their expected answers were committed before the code they score was written.
// A second set for a miner is named after the fourth argument: node run.mjs citation <base url> out.json citation-2
import { readFileSync, writeFileSync } from "node:fs";

const [name, base, out, set = name] = process.argv.slice(2);
const cases = JSON.parse(readFileSync(new URL(`${set}.json`, import.meta.url), "utf8"));
const UA = { "user-agent": "research-client/1.0" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const getJson = async (url, headers = {}) => {
  const res = await fetch(url, { headers: { ...UA, ...headers }, signal: AbortSignal.timeout(40_000) });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const lower = (s) => String(s ?? "").toLowerCase();
const plain = (s) => lower(s).replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const eq = (wrong, label, got, want) => { if (got !== want) wrong.push(`${label}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };

const checks = {
  async registry(e, r, wrong) {
    for (const k of ["found", "registration_id", "active", "jurisdiction", "lei_status", "match", "ambiguous"]) if (k in e) eq(wrong, k, r[k] ?? null, e[k]);
    const listed = (r.candidates ?? []).map((c) => c.registration_id);
    if (e.min_candidates && listed.length < e.min_candidates) wrong.push(`only ${listed.length} candidates`);
    if (e.candidate && !listed.includes(e.candidate)) wrong.push(`candidates lack ${e.candidate}`);
  },
  async almanac(e, r, wrong) {
    eq(wrong, "found", r.found, e.found);
    if (!e.found) return void (r.temperature_c === null || wrong.push("a temperature without a place"));
    const at = r.location ?? {};
    if (e.country_code) eq(wrong, "country", at.country_code, e.country_code);
    if (e.lat !== null && !(Math.abs(at.latitude - e.lat) < 0.5 && Math.abs(at.longitude - e.lon) < 0.5)) wrong.push(`at ${at.latitude},${at.longitude}, expected ${e.lat},${e.lon}`);
    const others = r.other_places ?? [];
    if (e.other_country && !others.some((o) => o.country_code === e.other_country)) wrong.push(`no other place in ${e.other_country}`);
    if (e.min_other && others.length < e.min_other) wrong.push(`only ${others.length} other places`);
    if (typeof r.temperature_c !== "number") return void wrong.push("no temperature");
    if (Math.abs(r.temperature_f - (r.temperature_c * 9 / 5 + 32)) > 0.06) wrong.push("Fahrenheit does not match Celsius");
    if (!(Math.abs(Date.now() - Date.parse(r.time)) < 2 * 3600_000)) wrong.push(`time read is ${r.time}`);
    // MET Norway asked directly, at the coordinates the miner says it used.
    const met = await getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${Number(at.latitude).toFixed(4)}&lon=${Number(at.longitude).toFixed(4)}`, { "user-agent": "research-client/1.0 github.com/ace-coderr/osuwon" });
    const step = met.body?.properties?.timeseries?.find((s) => Date.parse(s.time) === Date.parse(r.time));
    const direct = step?.data?.instant?.details?.air_temperature;
    if (typeof direct !== "number" || Math.abs(direct - r.temperature_c) > 0.35) wrong.push(`MET Norway gives ${direct} for ${r.time}, miner ${r.temperature_c}`);
  },
  async citation(e, r, wrong) {
    const dois = (r.dois ?? []).map(lower);
    if (e.found !== undefined) eq(wrong, "found", r.found, e.found);
    if (e.no_dois && (dois.length || (r.paper_titles ?? []).length)) wrong.push(`named ${dois.length} DOIs`);
    if (e.first_doi) eq(wrong, "first DOI", dois[0], e.first_doi);
    if (e.first_doi_any && !e.first_doi_any.includes(dois[0])) wrong.push(`first DOI ${dois[0]}, expected one of ${e.first_doi_any.join(", ")}`);
    if (e.max_results && dois.length > e.max_results) wrong.push(`${dois.length} results`);
    if (e.title && !lower(r.paper_titles?.[0]).includes(lower(e.title))) wrong.push(`title ${r.paper_titles?.[0]}`);
    if (e.retracted !== null && e.retracted !== undefined) eq(wrong, "retracted", r.papers?.[0]?.retracted, e.retracted);
    if (e.has_doi && !dois.includes(e.has_doi)) wrong.push(`lacks ${e.has_doi}`);
    if (e.that_doi_retracted) eq(wrong, "retraction flag", r.papers?.find((p) => lower(p.doi) === e.has_doi)?.retracted, true);
    if (e.min_results && dois.length < e.min_results) wrong.push(`only ${dois.length} results`);
    if (e.year_from && (r.papers ?? []).some((p) => !(p.year >= e.year_from))) wrong.push(`years ${(r.papers ?? []).map((p) => p.year).join(",")}`);
    if (e.title_word && (r.paper_titles ?? []).filter((t) => lower(t).includes(e.title_word)).length < 2) wrong.push("titles off the topic");
    if ((r.brief ?? "").length > 80) wrong.push("brief over 80 characters");
    // Nothing invented: each DOI returned is looked up again and its title compared.
    for (const [i, d] of dois.slice(0, 3).entries()) {
      await sleep(1100);
      const cr = await getJson(`https://api.crossref.org/works/${encodeURIComponent(d)}`);
      let title = cr.body?.message?.title?.[0];
      if (!title) title = (await getJson(`https://api.datacite.org/dois/${encodeURIComponent(d)}`)).body?.data?.attributes?.titles?.[0]?.title;
      const a = plain(title), b = plain(r.paper_titles?.[i]);
      if (!title) wrong.push(`${d} is not known to Crossref or DataCite`);
      else if (!a.includes(b.slice(0, 40)) && !b.includes(a.slice(0, 40))) wrong.push(`${d} has another title: ${title.slice(0, 60)}`);
    }
  },
  async mailguard(e, r, wrong) {
    eq(wrong, "lookup_ok", r.lookup_ok, e.lookup_ok);
    if (e.status) eq(wrong, "status", r.status, e.status);
    if (e.read_as) eq(wrong, "domain", r.domain, e.read_as);
    if ("mx" in e) eq(wrong, "MX present", r.mx?.present, e.mx);
    if (e.null_mx) eq(wrong, "null MX", r.mx?.null_mx, true);
    if ("spf" in e) eq(wrong, "SPF", r.spf?.present ? r.spf.all : null, e.spf);
    if ("dmarc" in e) eq(wrong, "DMARC", r.dmarc?.present ? r.dmarc.policy : null, e.dmarc);
    if (e.lookup_ok) eq(wrong, "DKIM checked", r.dkim?.checked, false);
  },
};

const results = [];
for (const c of cases) {
  const wrong = [];
  let got = null;
  let ms = null;
  try {
    const started = Date.now();
    const res = await getJson(`${base}/${name}?${new URLSearchParams(c.q)}`);
    ms = Date.now() - started;
    got = res.body;
    eq(wrong, "HTTP", res.status, c.expect.http ?? 200);
    if (c.expect.code) eq(wrong, "error code", res.body?.error?.code, c.expect.code);
    else if (res.status === 200) await checks[name](c.expect, res.body.result, wrong);
  } catch (error) {
    wrong.push(`the call failed: ${error.message}`);
  }
  results.push({ id: c.id, ok: wrong.length === 0, ms, wrong, result: got?.result ?? got?.error ?? null });
  console.log(c.id, `${ms} ms`, wrong.length ? `WRONG  ${wrong.join("; ")}` : "ok");
  await sleep(1500);
}
const score = `${results.filter((r) => r.ok).length} of ${results.length}`;
console.log(`\n${name}: ${score}`);
if (out) writeFileSync(out, JSON.stringify({ miner: name, at: new Date().toISOString(), score, results }, null, 1) + "\n");
