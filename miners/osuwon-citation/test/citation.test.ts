import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { findDoi, rank, readRequest, type Paper } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const cr = (DOI: string, title: string, more: Record<string, unknown> = {}) => ({ DOI, title: [title], issued: { "date-parts": [[2021]] }, type: "journal-article", ...more });
let caller = 0;
const ask = async (query: string, reply: (url: string) => Response) => {
  const env = { FETCHER: async (url: string) => reply(url) };
  const res = await worker.fetch(new Request(`https://m.test/citation?query=${encodeURIComponent(query)}`, { headers: { "cf-connecting-ip": `10.0.2.${++caller}` } }), env);
  return { status: res.status, body: (await res.json()) as any };
};
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });

test("a search keeps titles on the topic and names only what an index returned", async () => {
  const { body } = await ask("graph neural networks", (url) =>
    url.includes("crossref") ? json({ message: { items: [cr("10.1/a", "Graph neural networks in chemistry"), cr("10.1/b", "A history of the teapot")] } }) : json({}, 429));
  assert.deepEqual(body.result.dois, ["10.1/a"]);
  assert.equal(body.result.total_matches, 1);
  assert.ok(body.limits.some((l: string) => l.startsWith("OpenAlex could not be asked")));
  assert.equal(await verifyEnvelope(body), true);
});

test("of one title, the most cited stands for the work, not a reprint", () => {
  const p = (doi: string, cited_by: number): Paper => ({ title: "A method for digital signatures", doi, year: 1978, authors: [], venue: null, type: null, url: "", retracted: false, retraction_notice_doi: null, cited_by, sources: ["Crossref"] });
  assert.deepEqual(rank("a method for digital signatures", [[p("10.1/reprint", 4), p("10.1/original", 9000)]], null).map((x) => x.doi), ["10.1/original"]);
});

test("a retraction notice is carried with the DOI asked", async () => {
  const { body } = await ask("10.1234/x", (url) => (url.includes("crossref") ? json({ message: { items: [cr("10.1234/x", "A claim", { "updated-by": [{ type: "retraction", DOI: "10.1/r" }] })] } }) : json({}, 404)));
  assert.deepEqual([body.result.papers[0].retracted, body.result.papers[0].retraction_notice_doi], [true, "10.1/r"]);
  assert.match(body.result.answer, /RETRACTED/);
});

test("nothing found is an empty result with no DOI", async () => {
  const { body } = await ask("qzxv vrelm", (url) => (url.includes("crossref") ? json({ message: { items: [cr("10.1/b", "A history of the teapot")] } }) : json({ results: [] })));
  assert.deepEqual([body.result.found, body.result.dois, body.result.total_matches], [false, [], 0]);
});

test("both indexes down is an error; one missing a DOI while the other is down settles nothing", async () => {
  const down = await ask("teapots", () => json({}, 500));
  assert.ok(down.status >= 500);
  const half = await ask("10.1234/y", (url) => (url.includes("crossref") ? json({}, 404) : json({}, 429)));
  assert.equal(half.status, 503);
});

test("the request's words and years are read, and a DOI is found in a sentence", () => {
  assert.deepEqual(readRequest("Find recent papers about soil microbes since 2022", 2026), { text: "soil microbes", from_year: 2022 });
  assert.equal(findDoi("see (doi:10.1000/abc.123)."), "10.1000/abc.123");
  assert.equal(findDoi("10.1016/S0140-6736(97)11096-0"), "10.1016/s0140-6736(97)11096-0");
});
