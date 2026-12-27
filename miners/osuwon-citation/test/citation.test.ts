import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.ts";
import { findArxiv, findDoi, fromArxiv, rank, readRequest, type Paper } from "../src/logic.ts";
import { verifyEnvelope } from "../../../packages/core/src/receipt.ts";

const cr = (DOI: string, title: string, more: Record<string, unknown> = {}) => ({ DOI, title: [title], issued: { "date-parts": [[2021]] }, type: "journal-article", ...more });
const atom = (id: string, title: string, year: number, author: string, more = "") =>
  `<feed><title>q</title><entry><id>http://arxiv.org/abs/${id}v2</id><title>${title}</title><published>${year}-06-12T00:00:00Z</published><author><name>${author}</name></author>${more}</entry></feed>`;
const dc = (id: string, title: string, year: number, family: string) => ({ data: { attributes: { doi: `10.48550/arxiv.${id}`, titles: [{ title }], publicationYear: year, publisher: "arXiv", creators: [{ familyName: family, givenName: "A", name: `${family}, A` }] } } });
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status });
let caller = 0;
/** `slot` false stands for another request having taken arXiv's three seconds. */
const ask = async (query: string, reply: (url: string) => Response | Promise<Response>, slot = true) => {
  const asked: string[] = [];
  const BUDGET = { prepare: () => ({ bind: () => ({ first: async () => null, run: async () => ({ meta: { changes: slot ? 1 : 0 } }) }) }) };
  const env = { FETCHER: async (url: string) => (asked.push(url), reply(url)), BUDGET };
  const res = await worker.fetch(new Request(`https://m.test/citation?query=${encodeURIComponent(query)}`, { headers: { "cf-connecting-ip": `10.0.2.${++caller}` } }), env);
  return { status: res.status, body: (await res.json()) as any, asked };
};

const TITLE = "Attention Is All You Need";
const copy = cr("10.65215/copy", TITLE, { type: "posted-content", issued: { "date-parts": [[2025]] }, author: [{ given: "Ashish", family: "Vaswani" }], "is-referenced-by-count": 65 });

test("for an exact title the earliest record comes first and a later copy is labelled", async () => {
  const { body } = await ask(TITLE, (url) =>
    url.includes("crossref") ? json({ message: { items: [copy] } })
      : url.includes("export.arxiv.org") ? new Response(atom("1706.03762", TITLE, 2017, "Ashish Vaswani"))
        : json(dc("1706.03762", TITLE, 2017, "Vaswani")));
  assert.deepEqual(body.result.dois, ["10.48550/arxiv.1706.03762", "10.65215/copy"]);
  assert.deepEqual(body.result.papers.map((p: any) => p.label), [null, "possible re-registration"]);
  assert.match(body.result.answer, /copy \[possible re-registration\]/);
  assert.ok(body.sources.some((s: any) => s.note?.startsWith("Thank you to arXiv")));
  assert.equal(await verifyEnvelope(body), true);
});

test("a journal version of a preprint is called that, not a re-registration", () => {
  const p = (doi: string, year: number, type: string, cited_by: number | null): Paper => ({ title: "Deep residual learning for image recognition", doi, year, authors: [], venue: null, type, url: "", retracted: null, retraction_notice_doi: null, cited_by, sources: ["Crossref"], surname: "He", label: null });
  const out = rank("deep residual learning for image recognition", [[p("10.1109/x", 2016, "proceedings-article", 200000)], [p("10.48550/arxiv.1512.03385", 2015, "preprint", null)]], null);
  assert.deepEqual(out.map((x) => [x.doi, x.label]), [["10.48550/arxiv.1512.03385", null], ["10.1109/x", "published version"]]);
});

test("another author's work of the same title stands apart, and a far more cited one comes first", () => {
  const p = (doi: string, year: number, surname: string, cited_by: number): Paper => ({ title: "A method for digital signatures", doi, year, authors: [], venue: null, type: "journal-article", url: "", retracted: false, retraction_notice_doi: null, cited_by, sources: ["Crossref"], surname, label: null });
  const out = rank("a method for digital signatures", [[p("10.1/thesis", 1970, "Other", 2), p("10.1/original", 1978, "Rivest", 9000), p("10.1/reprint", 1983, "Rivest", 4)]], null);
  assert.deepEqual(out.map((x) => [x.doi, x.label]), [["10.1/original", null], ["10.1/reprint", "possible re-registration"], ["10.1/thesis", null]]);
});

test("an arXiv original, which carries no citation count, is not pushed down by a cited namesake", () => {
  const p = (doi: string, year: number, surname: string, cited_by: number | null): Paper => ({ title: "Auto-Encoding Variational Bayes", doi, year, authors: [], venue: null, type: null, url: "", retracted: null, retraction_notice_doi: null, cited_by, sources: ["Crossref"], surname, label: null });
  const out = rank("auto-encoding variational bayes", [[p("10.61603/later", 2024, "Someone", 114)], [p("10.48550/arxiv.1312.6114", 2013, "Kingma", null)]], null);
  assert.deepEqual(out.map((x) => x.doi), ["10.48550/arxiv.1312.6114", "10.61603/later"]);
});

test("when arXiv's slot is taken it is not called, and DataCite is searched instead", async () => {
  const { body, asked } = await ask(TITLE, (url) =>
    url.includes("crossref") ? json({ message: { items: [] } }) : json({ data: [dc("1706.03762", TITLE, 2017, "Vaswani").data] }), false);
  assert.equal(asked.some((u) => u.includes("export.arxiv.org")), false);
  assert.deepEqual(body.result.dois, ["10.48550/arxiv.1706.03762"]);
});

test("an arXiv DOI that DataCite does not have is not listed", async () => {
  const { body } = await ask("wasserstein gan", (url) =>
    url.includes("crossref") ? json({ message: { items: [] } }) : url.includes("export.arxiv.org") ? new Response(atom("2701.00001", "Wasserstein GAN", 2027, "M Arjovsky")) : url.includes("doi.org") ? json({ responseCode: 100 }, 404) : json({}, 404));
  assert.deepEqual([body.result.found, body.result.dois], [false, []]);
});

test("an arXiv id is asked of arXiv, and of DataCite when arXiv cannot be asked", async () => {
  const reply = (url: string) => (url.includes("export.arxiv.org") ? new Response(atom("1706.03762", TITLE, 2017, "Ashish Vaswani")) : url.includes("doi.org/api") ? json({ responseCode: 1 }) : json(dc("1706.03762", TITLE, 2017, "Vaswani")));
  const free = await ask("arXiv:1706.03762v3", reply);
  assert.deepEqual([free.body.result.dois, free.asked.some((u) => u.includes("datacite"))], [["10.48550/arxiv.1706.03762"], false]);
  const taken = await ask("arXiv:1706.03762", reply, false);
  assert.deepEqual([taken.body.result.dois, taken.asked.length], [["10.48550/arxiv.1706.03762"], 1]);
  assert.match(taken.asked[0]!, /api\.datacite\.org\/dois\/10\.48550%2Farxiv\.1706\.03762$/);
});

test("a DOI Crossref lacks is tried at DataCite", async () => {
  const other = await ask("10.5281/zenodo.1", (url) => (url.includes("crossref") ? new Response("Resource not found.", { status: 404 }) : json({ data: { attributes: { doi: "10.5281/zenodo.1", titles: [{ title: "A data set" }] } } })));
  assert.deepEqual([other.body.result.dois, other.body.sources.map((s: any) => s.name)], [["10.5281/zenodo.1"], ["DataCite REST API"]]);
});

test("a search keeps titles on the topic and names only what answered", async () => {
  const { body } = await ask("graph neural networks", (url) =>
    url.includes("crossref") ? json({ message: { items: [cr("10.1/a", "Graph neural networks in chemistry"), cr("10.1/b", "A history of the teapot")] } }) : json({}, 429));
  assert.deepEqual(body.result.dois, ["10.1/a"]);
  assert.equal(body.result.total_matches, 1);
  assert.ok(body.limits.some((l: string) => l.startsWith("DataCite could not be asked")));
  assert.doesNotMatch(JSON.stringify(body), /openalex/i);
});

test("a title answered only by a near title says so", async () => {
  const { body } = await ask("dropout a simple way to prevent neural networks from overfitting", (url) =>
    url.includes("crossref") ? json({ message: { items: [cr("10.1/n", "Dropout: an effective approach to prevent neural networks from overfitting")] } }) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({}, 404));
  assert.match(body.result.answer, /None of these has exactly the title asked/);
});

test("a retraction notice is carried with the DOI asked", async () => {
  const { body } = await ask("10.1234/x", () => json({ message: cr("10.1234/x", "A claim", { "updated-by": [{ type: "retraction", DOI: "10.1/r" }] }) }));
  assert.deepEqual([body.result.papers[0].retracted, body.result.papers[0].retraction_notice_doi], [true, "10.1/r"]);
  assert.match(body.result.answer, /RETRACTED/);
});

test("nothing found is an empty result with no DOI", async () => {
  const { body } = await ask("qzxv vrelm", (url) => (url.includes("crossref") ? json({ message: { items: [cr("10.1/b", "A history of the teapot")] } }) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({ data: [] })));
  assert.deepEqual([body.result.found, body.result.dois, body.result.total_matches], [false, [], 0]);
});

test("sources that are down are an error, not an empty result", async () => {
  assert.ok((await ask("teapots", () => json({}, 500))).status >= 500);
  assert.equal((await ask("10.1234/y", (url) => (url.includes("crossref") ? json({}, 404) : json({}, 429)))).status, 503);
});

test("the request's words, years, DOI and arXiv id are read", () => {
  assert.deepEqual(readRequest("Find recent papers about soil microbes since 2022", 2026), { text: "soil microbes", from_year: 2022 });
  assert.equal(readRequest("find the paper titled Wasserstein GAN", 2026).text, "Wasserstein GAN");
  assert.equal(findDoi("see (doi:10.1000/abc.123)."), "10.1000/abc.123");
  assert.equal(findDoi("10.1016/S0140-6736(97)11096-0"), "10.1016/s0140-6736(97)11096-0");
  assert.equal(findArxiv("what is 2005.11401?"), "2005.11401");
  assert.equal(findArxiv("https://arxiv.org/abs/hep-th/9711200"), "hep-th/9711200");
  assert.equal(findArxiv("papers from 2019.2020 on pi = 3.14159"), null);
  assert.equal(fromArxiv(atom("1706.03762", "A &amp; B", 2017, "X Y", "<arxiv:doi>10.1/Pub</arxiv:doi>"))[0]!.published_doi, "10.1/pub");
});

test("question wording is taken off a topic or a title, and a title that asks a question is kept", () => {
  const searched = (q: string) => readRequest(q, 2026).text;
  assert.equal(searched("What papers discuss transformer models for protein folding?"), "transformer models for protein folding");
  assert.equal(searched("Who wrote Attention Is All You Need?"), "Attention Is All You Need");
  assert.equal(searched("Can you recommend some articles about urban heat islands?"), "urban heat islands");
  assert.equal(searched("What are some good papers on robot locomotion?"), "robot locomotion");
  assert.equal(searched("When was \"Adam: A Method for Stochastic Optimization\" published?"), "Adam: A Method for Stochastic Optimization");
  for (const title of ["Why Most Published Research Findings Are False", "What Is It Like to Be a Bat?", "Who Wrote the Dead Sea Scrolls?", "What Does the Research Say About Homework?", "Is there a replication crisis?"])
    assert.equal(searched(title), title.replace(/\?$/, ""));
});

test("an empty result with a source silent is not worded as though no paper exists", async () => {
  const { body } = await ask("qzxv vrelm", (url) => (url.includes("crossref") ? json({}, 500) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({ data: [] })));
  assert.equal(body.result.found, false);
  assert.match(body.result.answer, /Crossref did not answer in time, so this is not a finding/);
  assert.doesNotMatch(body.result.answer, /No paper matching/);
});

test("recent or latest in a question lists recent papers first, and nothing else changes", async () => {
  const year = new Date().getUTCFullYear();
  const old = cr("10.1/old", "Graph neural networks and molecules", { issued: { "date-parts": [[year - 11]] }, "is-referenced-by-count": 900 });
  const fresh = cr("10.1/new", "Graph neural networks applied to molecules", { issued: { "date-parts": [[year - 1]] } });
  const asked: string[] = [];
  const reply = (url: string) => {
    if (url.includes("api.crossref.org")) asked.push(url);
    return url.includes("api.crossref.org") ? json({ message: { items: url.includes("from-pub-date") ? [fresh] : [old] } }) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({ data: [] });
  };
  const recent = await ask("recent research on graph neural networks for molecules", reply);
  assert.deepEqual(recent.body.result.dois, ["10.1/new", "10.1/old"]);
  assert.match(recent.body.result.answer, /listed first/);
  assert.equal(asked.filter((u) => u.includes(`from-pub-date:${year - 3}`)).length, 1);
  asked.length = 0;
  const plain = await ask("papers on graph neural networks for molecules", reply);
  assert.deepEqual([plain.body.result.dois, asked.length], [["10.1/old"], 1]);
  assert.doesNotMatch(plain.body.result.answer, /listed first/);
});

test("a title without the subject comes after those with it, and an addendum is not listed", async () => {
  const items = [
    cr("10.1/water", "Health effects of drinking water"),
    cr("10.1/add", "Addendum: microplastics in drinking water and health"),
    cr("10.1/a", "Microplastics in drinking water"),
    cr("10.1/b", "Microplastics and health: drinking water supplies"),
    cr("10.1/c", "Microplastics in drinking water treatment"),
  ];
  const reply = (url: string) => (url.includes("api.crossref.org") ? json({ message: { items } }) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({ data: [] }));
  const { body } = await ask("microplastics in drinking water health effects", reply);
  assert.equal(body.result.dois.includes("10.1/add"), false);
  assert.equal(body.result.dois.at(-1), "10.1/water");
  assert.equal((await ask("latest research on microplastics in drinking water", reply)).body.result.searched.text, "microplastics in drinking water");
});

test("the contact address goes to Crossref alone, in the user agent, and into no answer or address", async () => {
  const seen: { url: string; agent: string }[] = [];
  const FETCHER = async (url: string, init?: { headers?: Record<string, string> }) => {
    seen.push({ url, agent: init?.headers?.["user-agent"] ?? "" });
    return url.includes("api.crossref.org") ? json({ message: { items: [cr("10.1/x", "Peat carbon")] } }) : url.includes("export.arxiv.org") ? new Response("<feed></feed>") : json({ data: [] });
  };
  const env = { FETCHER, CROSSREF_CONTACT: "someone@example.org" };
  const res = await worker.fetch(new Request("https://m.test/citation?query=peat+carbon", { headers: { "cf-connecting-ip": "10.0.3.1" } }), env);
  const text = await res.text();
  assert.equal(text.includes("someone"), false);
  assert.equal(seen.some((r) => r.url.includes("someone")), false);
  for (const r of seen) assert.equal(r.agent.includes("mailto:someone@example.org"), r.url.includes("api.crossref.org"), r.url);
  assert.ok(seen.some((r) => r.url.includes("api.crossref.org")) && seen.some((r) => !r.url.includes("api.crossref.org")));
});
