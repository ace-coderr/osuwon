# osuwon-citation

**Intent:** `ACADEMIC_SEARCH_GENERAL` (judgment). Request: `query` (a topic, a title, a request for papers, or a DOI); optional `limit` (1 to 10) and
`from_year`. Response fields: `answer`, `paper_titles`, `dois`, `total_matches`, `brief`. No language model, no key.

## Method
- A DOI in the query is looked up in Crossref and OpenAlex. Otherwise both are searched (Crossref by title), and results are kept only if their title shares
  the words asked. "since 2023" or "in the last two years" sets the first year.
- Results are merged by DOI. One title is listed once, the most cited record standing for it.
- `retracted` is true when either source records a retraction, withdrawal or removal; the notice's DOI is given.
- Every title and DOI is as the index gives it. No abstract is returned and no finding is summarised.
- `total_matches` counts what passed the title test among the first 20 from each index, not all that exist.

## Sources and terms (read 2026-12-24)
| Source | What the terms say | Conditions met |
|---|---|---|
| [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | public pool without a key, one list request at a time; metadata facts free to reuse; includes Retraction Watch notices | cached an hour; only bibliographic facts returned, no abstracts |
| [OpenAlex](https://help.openalex.org/) | CC0; a small shared daily allowance without a key | cached an hour; when refused, the answer says it rests on Crossref alone |

## Limits
- **OpenAlex usually refuses** the keyless requests from Cloudflare's shared addresses, so most answers rest on Crossref alone. A key needs an account,
  which has not been created.
- Only works with a DOI. A copy or re-registration can appear where the first publisher registered none.
- A paper with thousands of authors costs about 20 ms of processor time, over the free plan's 10 ms; the requests tried went through.
