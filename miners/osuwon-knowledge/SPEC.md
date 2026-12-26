# osuwon-knowledge

Intent `TELEGRAPH_KNOWLEDGE_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `question` | string, required | A question about Telegraph. |

## Answer
`answer`, then the Intent's fields `answer`, `knowledge_topic`, `sources`, `brief`; and `found`, `page`, `section`.

## Method
Up to three of the 44 pages are picked by their titles and headings and some words of our own, read at the time of asking (kept 15 minutes), and split into paragraphs, list items and table rows. The passage sharing most with the question's words is quoted, at most two sentences and 45 words, if it holds most of them. Only page titles and headings are kept in this repository.

## Limits
40 requests a minute. 2 KB a request. No language model. Finds passages by shared words, not by meaning: it can quote a passage near the point and miss a better one. Read the linked page. Says "does not say" sometimes when the documentation does say it in other words. English only. Nothing from live pages, social media or the chain, so nothing about current miners or rankings.
