import { invalidInput, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import type { Db } from "../../../packages/core/src/budget.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { arxivDoi, findArxiv, findDoi, fromArxiv, fromCrossref, fromDataCite, isArxivDoi, plainTitle, rank, readRequest, recentSince, titleKey, write, type Paper } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
  /** A contact address for Crossref's faster pool, kept as a Worker secret and sent to Crossref alone. */
  CROSSREF_CONTACT?: string;
}

const AGENT = "osuwon-citation/1.0 (+https://github.com/ace-coderr/osuwon)";
const HOSTS = ["api.crossref.org", "api.datacite.org", "export.arxiv.org", "doi.org"];
const CROSSREF = "https://api.crossref.org/works";
const DATACITE = "https://api.datacite.org/dois";
const ARXIV = "https://export.arxiv.org/api/query";
const RESOLVER = "https://doi.org/api/handles";
const CR_FIELDS = "DOI,title,author,issued,container-title,type,updated-by,is-referenced-by-count";
const DC_FIELDS = "fields%5Bdois%5D=doi,titles,creators,publicationYear,publisher,types,citationCount&disable-facets=true";
/** arXiv asks for no more than one request every three seconds from all of a service's machines together. */
const ARXIV_GAP = 3000;
/** A title this long, found word for word on arXiv, is taken to be specific enough not to wait long for Crossref. */
const SPECIFIC_WORDS = 5;
const PATIENCE = 2500;

/** Answers already fetched, kept in this instance for ten minutes. */
const kept = new Map<string, { at: number; text: string | null }>();

const cached = (url: string, env: Env) => {
  const held = env.FETCHER ? undefined : kept.get(url);
  return held && Date.now() - held.at < 600_000 ? held : undefined;
};

/** The body; null: the source has no such record. A refusal or a failure is thrown, so that silence is never read as "no such paper". */
async function get(url: string, env: Env, timeoutMs: number, cacheTtl = 3600): Promise<string | null> {
  const held = cached(url, env);
  if (held) return held.text;
  const host = new URL(url).hostname;
  // Crossref asks for a contact address in the user agent. It is never put in an address, and a request that carries
  // it may not be sent on to any other host.
  const contact = host === "api.crossref.org" ? env.CROSSREF_CONTACT?.trim() : undefined;
  const agent = contact ? `${AGENT.slice(0, -1)}; mailto:${contact})` : AGENT;
  const res = await safeFetch(url, { allow: contact ? ["api.crossref.org"] : HOSTS, timeoutMs, maxBytes: 900_000, cacheTtl, headers: { "user-agent": agent }, fetcher: env.FETCHER });
  if (res.status === 429) throw unavailable(`${host} is limiting requests just now`);
  if (res.status !== 200 && res.status !== 404) throw upstreamError(`${host} answered ${res.status}`);
  const text = res.status === 404 ? null : res.text;
  if (kept.size >= 40) kept.delete(kept.keys().next().value!);
  if (!env.FETCHER) kept.set(url, { at: Date.now(), text });
  return text;
}

async function json(url: string, env: Env, timeoutMs: number): Promise<any | null> {
  const text = await get(url, env, timeoutMs);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw upstreamError(`${new URL(url).hostname} sent an answer that is not JSON`);
  }
}

/** Takes the one arXiv slot of the last three seconds, for every instance of the miner. No database, no arXiv. */
async function arxivSlot(db: Db | undefined): Promise<boolean> {
  if (!db) return false;
  try {
    const done: any = await db.prepare("INSERT INTO lease (name, at) VALUES ('arxiv', ?1) ON CONFLICT(name) DO UPDATE SET at = ?1 WHERE lease.at <= ?1 - ?2").bind(Date.now(), ARXIV_GAP).run();
    return done?.meta?.changes === 1;
  } catch (error) {
    console.warn("arXiv slot unavailable", (error as Error)?.message);
    return false;
  }
}

const crossrefByDoi = async (doi: string, env: Env) => {
  const body = await json(`${CROSSREF}/${encodeURIComponent(doi)}`, env, 9_000);
  return body ? fromCrossref(body.message) : null;
};
const dataciteByDoi = async (doi: string, env: Env) => {
  const body = await json(`${DATACITE}/${encodeURIComponent(doi)}`, env, 9_000);
  return body ? fromDataCite(body.data?.attributes) : null;
};

/** arXiv's answer to a query, or null when it cannot be asked just now. An answer already held takes no slot. */
async function arxiv(search: string, env: Env): Promise<ReturnType<typeof fromArxiv> | null> {
  const url = `${ARXIV}?${search}`;
  if (!cached(url, env) && !(await arxivSlot(env.BUDGET))) return null;
  try {
    // Given less time than the gap between slots, so one request is in flight at most.
    return fromArxiv((await get(url, env, 2_500, 86_400)) ?? "");
  } catch (error) {
    console.warn("arXiv", (error as Error)?.message);
    return null;
  }
}

/** An arXiv paper by its identifier: from arXiv, or else from DataCite, which holds arXiv's DOIs. */
async function byArxivDoi(doi: string, env: Env): Promise<Paper | null> {
  const id = doi.slice(arxivDoi("").length);
  const found = await arxiv(`id_list=${encodeURIComponent(id)}&max_results=1`, env);
  const paper = found?.find((f) => f.paper.doi === doi)?.paper;
  return paper && (await registered(doi, env)) !== false ? paper : dataciteByDoi(doi, env);
}

/** Whether the DOI resolves, as doi.org answers. null: it could not say. */
async function registered(doi: string, env: Env): Promise<boolean | null> {
  try {
    return (await get(`${RESOLVER}/${doi.split("/").map(encodeURIComponent).join("/")}?type=URL`, env, 2_000, 86_400)) !== null;
  } catch {
    return null;
  }
}

interface Preprints {
  source: "arXiv" | "DataCite";
  papers: Paper[];
  published: Map<string, string>;
}

/** Title matches among arXiv papers: from arXiv when it can be asked, else from DataCite. */
async function preprints(words: string, env: Env): Promise<Preprints> {
  const phrase = encodeURIComponent(`"${words}"`);
  const found = await arxiv(`search_query=ti:${phrase}&max_results=5`, env);
  if (found) return { source: "arXiv", papers: found.map((f) => f.paper), published: new Map(found.flatMap((f) => (f.published_doi ? [[f.paper.doi, f.published_doi] as const] : []))) };
  const body = await json(`${DATACITE}?query=titles.title:${phrase}&client-id=arxiv.content&sort=relevance&page%5Bsize%5D=5&${DC_FIELDS}`, env, 6_000);
  return { source: "DataCite", papers: (body?.data ?? []).map((d: any) => fromDataCite(d.attributes)).filter(Boolean), published: new Map() };
}

const settle = <T>(work: Promise<T>) => work.then((value) => ({ ok: true as const, value }), (error: unknown) => ({ ok: false as const, error }));
const sleep = (ms: number) => new Promise<null>((done) => setTimeout(() => done(null), ms));

export const miner = createMiner<Env>({
  miner: "osuwon-citation",
  version: "1.0.0",
  intent: "ACADEMIC_SEARCH_GENERAL",
  path: "/citation",
  maxBodyBytes: 4_000,
  perMinute: 20,
  deadlineMs: 20_000,
  browser: true,
  health: (env) => ({ upstreams: ["api.crossref.org", "export.arxiv.org", "api.datacite.org", "doi.org"], crossref_contact_set: Boolean(env.CROSSREF_CONTACT?.trim()) }),
  async answer(params, env) {
    const started = Date.now();
    const query = requireText(params, "query", 400);
    const limit = params.limit?.trim() ? Number(params.limit) : 5;
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw invalidInput("limit must be a whole number from 1 to 10");
    const year = new Date().getUTCFullYear();
    const given = params.from_year?.trim() ? Number(params.from_year) : null;
    if (given !== null && !(Number.isInteger(given) && given >= 1500 && given <= year)) throw invalidInput("from_year must be a year");

    const doi = findDoi(query);
    const arxivId = doi ? null : findArxiv(query);
    const asked = readRequest(query, year);
    const fromYear = given ?? asked.from_year;
    const used = new Set<string>();
    const missing: string[] = [];
    const notes: string[] = [];
    let papers: Paper[];
    let total: number;
    const direct = doi ?? (arxivId ? arxivDoi(arxivId) : null);

    if (direct) {
      // arXiv's DOIs are registered with DataCite; any other is looked for at Crossref first.
      let paper = isArxivDoi(direct) ? await byArxivDoi(direct, env) : await crossrefByDoi(direct, env);
      if (!paper && !isArxivDoi(direct)) paper = await dataciteByDoi(direct, env);
      papers = paper ? [paper] : [];
      for (const s of paper?.sources ?? (isArxivDoi(direct) ? ["DataCite"] : ["Crossref", "DataCite"])) used.add(s);
      if (paper?.sources[0] === "arXiv") used.add("doi.org");
      total = papers.length;
    } else {
      const words = plainTitle(asked.text);
      const early = settle(preprints(words.split(" ").slice(0, 25).join(" "), env));
      const titled = (from: number | null) =>
        settle(json(`${CROSSREF}?query.title=${encodeURIComponent(asked.text)}&rows=20&select=${CR_FIELDS}&filter=type:journal-article,type:proceedings-article,type:posted-content,type:book-chapter,type:book${from ? `,from-pub-date:${from}` : ""}`, env, 12_000));
      const crossref = titled(fromYear);
      // Crossref's own order is by the words alone, so recent work is asked for as well, beside the usual search.
      const since = fromYear ? null : recentSince(query, year);
      const lately = since ? titled(since) : null;
      const a = await early;
      const exact = a.ok && words.split(" ").length >= SPECIFIC_WORDS && a.value.papers.some((p) => titleKey(p.title) === words);
      const c = exact ? await Promise.race([crossref, sleep(Math.max(0, PATIENCE - (Date.now() - started)))]) : await crossref;
      const r = lately && c !== null ? await lately : null;

      const lists: Paper[][] = [];
      if (c === null) {
        notes.push("Crossref had not answered in time, so a published version or a later copy may not be listed.");
      } else if (c.ok) {
        used.add("Crossref");
        lists.push((c.value?.message?.items ?? []).map(fromCrossref).filter(Boolean));
      } else missing.push("Crossref");
      if (r?.ok) {
        used.add("Crossref");
        lists.push((r.value?.message?.items ?? []).map(fromCrossref).filter(Boolean));
      }
      if (a.ok) {
        used.add(a.value.source);
        lists.push(a.value.papers);
      } else {
        missing.push("DataCite");
        if (c !== null && !c.ok) throw c.error;
      }
      // The published version the authors named on arXiv, when Crossref's search did not bring it.
      if (c === null && a.ok) {
        const named = a.value.papers.filter((p) => titleKey(p.title) === words).map((p) => a.value.published.get(p.doi)).filter(Boolean).slice(0, 1) as string[];
        const more = await Promise.all(named.map((d) => settle(crossrefByDoi(d, env))));
        const got = more.flatMap((m) => (m.ok && m.value ? [m.value] : []));
        if (got.length) used.add("Crossref"), lists.push(got);
      }

      const ranked = rank(asked.text, lists, fromYear, query, since);
      if (since && ranked.some((p) => p.year !== null && p.year >= since)) notes.push(`Recent work was asked for, so papers from ${since} on are listed first.`);
      papers = ranked.slice(0, limit);
      // The sources' own totals count any shared word, millions for a plain title, so only what passed the test is counted.
      total = ranked.length;

      // A DOI built from an arXiv id is listed only if it resolves.
      const unseen = papers.filter((p) => p.sources.length === 1 && p.sources[0] === "arXiv");
      if (unseen.length) {
        const checked = await Promise.all(unseen.map((p) => registered(p.doi, env)));
        const absent = new Set(unseen.filter((_, i) => checked[i] === false).map((p) => p.doi));
        if (checked.some((x) => x !== null)) used.add("doi.org");
        papers = papers.filter((p) => !absent.has(p.doi));
        total -= absent.size;
      }
    }

    const written = write(direct ?? asked.text, papers, Boolean(direct));
    // With a source silent, an empty result says nothing about whether the paper exists, and is not worded as if it did.
    const silent = !papers.length && missing.length ? `${missing.join(" and ")} did not answer in time, so this is not a finding that there is no such paper.` : null;
    const answer = silent ? `Nothing to show for "${asked.text.slice(0, 120)}": ${silent}` : written.answer;
    const brief = silent ? "A source did not answer in time; try again." : written.brief;
    // A request that reads as a title, answered only by titles close to it, is told so: the work itself may have no DOI.
    const title = direct ? [] : plainTitle(asked.text).split(" ");
    const close = (t: string) => {
      const have = new Set(titleKey(t).split(" "));
      return title.filter((w) => have.has(w)).length >= 0.7 * title.length;
    };
    if (title.length >= 6 && !papers.some((p) => titleKey(p.title) === title.join(" ")) && papers.some((p) => close(p.title))) notes.push("None of these has exactly the title asked.");
    const sources: Source[] = [];
    if (used.has("Crossref")) sources.push({ name: "Crossref REST API, with Retraction Watch notices", url: CROSSREF, licence: "bibliographic facts, free to reuse" });
    if (used.has("arXiv")) sources.push({ name: "arXiv API", url: ARXIV, licence: "metadata CC0 1.0", note: "Thank you to arXiv for use of its open access interoperability." });
    if (used.has("DataCite")) sources.push({ name: "DataCite REST API", url: DATACITE, licence: "CC0 1.0" });
    if (used.has("doi.org")) sources.push({ name: "doi.org resolver (that an arXiv DOI resolves)", url: "https://doi.org", licence: "public DOI resolution" });
    return {
      inputs: { query, ...(fromYear && { from_year: String(fromYear) }) },
      sources,
      method: direct
        ? "Looks the DOI up at Crossref or, for arXiv's and others, at arXiv and DataCite. Every title and DOI is as the source gives it; arXiv's DOIs are its own form for its ids, checked at doi.org. No language model."
        : "Searches titles in Crossref and among arXiv papers (arXiv's API, or DataCite), keeps results whose title shares the words asked, and merges them by DOI. For a title asked word for word, the earliest record of each work comes first and later ones are labelled. No language model.",
      result: {
        found: papers.length > 0,
        answer: notes.length && papers.length ? `${answer} ${notes.join(" ")}` : answer,
        paper_titles: papers.map((p) => p.title),
        dois: papers.map((p) => p.doi),
        total_matches: total,
        brief,
        papers: papers.map(({ surname: _, ...p }) => p),
        searched: { text: direct ?? asked.text, from_year: fromYear, direct_lookup: Boolean(direct) },
        reason: answer,
      },
      limits: [
        "Only works with a DOI in Crossref, or an arXiv paper. A paper missing here may still exist.",
        "Relevance is judged by the words of the title, not by reading the paper. No claim is made about what a paper found or how good it is.",
        "retracted comes from Crossref's records; false means they mark none, and null that no source consulted records it. Neither means the paper is sound.",
        "\"Possible re-registration\" means a later record with the same title and first author. It is a prompt to check, not a finding about either record.",
        "total_matches counts the results that passed the word test among the first 20 from Crossref and the first 5 from arXiv, not all that exist.",
        ...notes,
        ...(missing.length ? [`${missing.join(" and ")} could not be asked just now.`] : []),
      ],
    };
  },
});

export default { fetch: miner.fetch };
