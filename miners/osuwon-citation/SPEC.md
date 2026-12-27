# osuwon-citation

**Intent:** `ACADEMIC_SEARCH_GENERAL` (judgment). Request: `query` (a topic, a title, a request for papers, a DOI or an arXiv id); optional `limit`
(1 to 10) and `from_year`. Response fields: `answer`, `paper_titles`, `dois`, `total_matches`, `brief`. No language model, no key.

## Method
- A DOI is looked up where it is registered: Crossref, or DataCite. An arXiv id or arXiv DOI is asked of arXiv, or of DataCite when arXiv cannot be asked.
- Crossref is told a contact address, which it asks of callers in its faster pool. It is the Worker secret `CROSSREF_CONTACT`, set by the owner and not in this repository; it is sent to Crossref alone, in the user agent. Without it the miner works as before. A copy you run yourself can set its own: `npx wrangler secret put CROSSREF_CONTACT`.
- Otherwise Crossref (by title) and arXiv (by title phrase) are asked in parallel. Results are kept only if their title shares the words asked.
  "since 2023" or "in the last two years" sets the first year. Results are merged by DOI.
- **A title asked word for word:** each work (by first author) starts with its earliest record. A later record is labelled `published version` (a journal
  or proceedings record within five years of a preprint), `possible re-registration` (any other later year) or `another record with this title`.
  A record with no citation count, as arXiv's have none, is never pushed below a later namesake.
- **Speed:** when arXiv holds a title of five words or more word for word, Crossref is waited for only until 2.5 seconds, and the answer says so if it
  had not answered. A published version or later copy may then be missing.
- `retracted` is true when Crossref records a retraction, withdrawal or removal; the notice's DOI is given.
- Every title and DOI is as the source gives it. An arXiv DOI is arXiv's own form for its id, and is listed only if doi.org or DataCite has it.
- `total_matches` counts what passed the title test among the first 20 from Crossref and the first 5 from arXiv, not all that exist.

## Sources and terms (read 2026-12-24)
| Source | What the terms say | Conditions met |
|---|---|---|
| [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) | public pool without a key; metadata facts free to reuse; includes Retraction Watch notices | cached an hour; only bibliographic facts returned, no abstracts |
| [arXiv API](https://info.arxiv.org/help/api/tou.html) | metadata CC0; at most one request every three seconds, one connection, across all of a service's machines; acknowledgement asked | a lease in the database gives one slot every three seconds to the whole service, with a shorter timeout; cached a day; acknowledged below and in answers |
| [DataCite REST API](https://support.datacite.org/docs/api) | metadata CC0; 500 requests in five minutes from one address without an email | named in answers; used when arXiv's slot is taken, and for DOIs registered there |
| [doi.org](https://www.doi.org/the-identifier/resources/factsheets/doi-resolution-documentation) | public resolution of DOIs | asked only whether an arXiv DOI resolves |

Thank you to arXiv for use of its open access interoperability. This project is not endorsed by arXiv.

## Limits
- **Speed:** a lookup of a DOI or arXiv id takes about a second, a well-known paper by title 1 to 4 seconds, a new topic search 5 to 10: Crossref's
  search is the slow part.
- Only works with a DOI in Crossref, or on arXiv. Some well-known papers have no DOI (the JMLR paper on dropout is one); the answer then says that no
  record has exactly the title.
- A copy or re-registration can appear where the first publisher registered none. The label is a prompt to check, not a finding about either record.
- Processor time is 5 to 22 ms a search, over the free plan's 10 ms on most; the requests tried went through.
- When arXiv's slot is taken, the DataCite title search that stands in can take longer than Crossref, or not answer.
