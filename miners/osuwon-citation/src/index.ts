import { invalidInput, unavailable, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import { safeFetch, type Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { findDoi, fromCrossref, fromOpenAlex, join, rank, readRequest, write, type Paper } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const AGENT = "osuwon-citation/1.0 (+https://github.com/ace-coderr/osuwon)";
const CROSSREF = "https://api.crossref.org/works";
const OPENALEX = "https://api.openalex.org/works";
const CR_FIELDS = "DOI,title,author,issued,container-title,type,updated-by,is-referenced-by-count";
const OA_FIELDS = "doi,title,publication_year,authorships,primary_location,is_retracted,type,cited_by_count";

/** null: the index has no such record. A refusal or a failure is thrown, so that silence is never read as "no such paper". */
async function read(url: string, env: Env): Promise<any | null> {
  const host = new URL(url).hostname;
  const res = await safeFetch(url, { allow: ["api.crossref.org", "api.openalex.org"], timeoutMs: 15_000, maxBytes: 900_000, cacheTtl: 3600, headers: { "user-agent": AGENT, accept: "application/json" }, fetcher: env.FETCHER });
  if (res.status === 404) return null;
  if (res.status === 429) throw unavailable(`${host} is limiting requests just now`);
  if (res.status !== 200) throw upstreamError(`${host} answered ${res.status}`);
  try {
    return JSON.parse(res.text);
  } catch {
    throw upstreamError(`${host} sent an answer that is not JSON`);
  }
}

export const miner = createMiner<Env>({
  miner: "osuwon-citation",
  version: "1.0.0",
  intent: "ACADEMIC_SEARCH_GENERAL",
  path: "/citation",
  maxBodyBytes: 4_000,
  perMinute: 20,
  deadlineMs: 20_000,
  browser: true,
  health: () => ({ upstreams: ["api.crossref.org", "api.openalex.org"] }),
  async answer(params, env) {
    const query = requireText(params, "query", 400);
    const limit = params.limit?.trim() ? Number(params.limit) : 5;
    if (!Number.isInteger(limit) || limit < 1 || limit > 10) throw invalidInput("limit must be a whole number from 1 to 10");
    const year = new Date().getUTCFullYear();
    const given = params.from_year?.trim() ? Number(params.from_year) : null;
    if (given !== null && !(Number.isInteger(given) && given >= 1500 && given <= year)) throw invalidInput("from_year must be a year");

    const doi = findDoi(query);
    const asked = readRequest(query, year);
    const fromYear = given ?? asked.from_year;
    const calls = doi
      ? [
          // Asked as a filtered list, so only the fields used are sent: a whole record carries every reference. A comma would split the filter.
          read(doi.includes(",") ? `${CROSSREF}/${encodeURIComponent(doi)}` : `${CROSSREF}?filter=doi:${encodeURIComponent(doi)}&select=${CR_FIELDS}`, env),
          read(`${OPENALEX}/doi:${encodeURIComponent(doi)}?select=${OA_FIELDS}`, env),
        ]
      : [
          read(`${CROSSREF}?query.title=${encodeURIComponent(asked.text)}&rows=20&select=${CR_FIELDS}&filter=type:journal-article,type:proceedings-article,type:posted-content,type:book-chapter,type:book${fromYear ? `,from-pub-date:${fromYear}` : ""}`, env),
          read(`${OPENALEX}?search=${encodeURIComponent(asked.text)}&per-page=20&select=${OA_FIELDS}${fromYear ? `&filter=from_publication_date:${fromYear}-01-01` : ""}`, env),
        ];
    const [cr, oa] = await Promise.allSettled(calls);
    if (cr!.status === "rejected" && oa!.status === "rejected") throw cr!.reason;
    const crossref: any = cr!.status === "fulfilled" ? cr!.value : null;
    const openalex: any = oa!.status === "fulfilled" ? oa!.value : null;

    let papers: Paper[];
    let total: number;
    if (doi) {
      const a = crossref ? fromCrossref(crossref.message.items ? crossref.message.items[0] : crossref.message) : null;
      const b = openalex ? fromOpenAlex(openalex) : null;
      // One index without the DOI settles nothing while the other could not be asked.
      if (!a && !b && (cr!.status === "rejected" || oa!.status === "rejected")) throw unavailable("one index has no such DOI and the other could not be asked; try again shortly");
      papers = a && b ? [join(a, b)] : a ? [a] : b ? [b] : [];
      total = papers.length;
    } else {
      const a: Paper[] = (crossref?.message?.items ?? []).map(fromCrossref).filter(Boolean);
      const b: Paper[] = (openalex?.results ?? []).map(fromOpenAlex).filter(Boolean);
      const ranked = rank(asked.text, [a, b], fromYear);
      papers = ranked.slice(0, limit);
      // The indexes' own totals count any shared word, millions for a plain title, so only what passed the test is counted.
      total = ranked.length;
    }

    const missing = [cr!.status === "rejected" ? "Crossref" : null, oa!.status === "rejected" ? "OpenAlex" : null].filter(Boolean);
    const { answer, brief } = write(doi ?? asked.text, papers, Boolean(doi));
    const sources: Source[] = [];
    if (crossref) sources.push({ name: "Crossref REST API, with Retraction Watch notices", url: CROSSREF, licence: "bibliographic facts, free to reuse" });
    if (openalex) sources.push({ name: "OpenAlex", url: OPENALEX, licence: "CC0 1.0" });
    return {
      inputs: { query, ...(fromYear && { from_year: String(fromYear) }) },
      sources,
      method: doi
        ? "Looks the DOI up in Crossref and OpenAlex. Every title and DOI is as those indexes give it. No language model."
        : "Searches Crossref and OpenAlex, keeps results whose title shares the words asked, and merges them by DOI. Every title and DOI is as those indexes give it. No language model.",
      result: {
        found: papers.length > 0,
        answer,
        paper_titles: papers.map((p) => p.title),
        dois: papers.map((p) => p.doi),
        total_matches: total,
        brief,
        papers,
        searched: { text: doi ?? asked.text, from_year: fromYear, direct_lookup: Boolean(doi) },
        reason: answer,
      },
      limits: [
        "Only what Crossref and OpenAlex index, and only works with a DOI. A paper missing here may still exist.",
        "Relevance is judged by the words of the title, not by reading the paper. No claim is made about what a paper found or how good it is.",
        "retracted is as the sources record it; false means neither marks it, not that the paper is sound.",
        "A DOI is listed as the index holds it: a copy or later re-registration can appear where the first publisher registered none.",
        "total_matches counts the results that passed the word test among the first 20 from each index, not all that exist.",
        ...(missing.length ? [`${missing.join(" and ")} could not be asked just now, so this rests on one index.`] : []),
      ],
    };
  },
});

export default { fetch: miner.fetch };
