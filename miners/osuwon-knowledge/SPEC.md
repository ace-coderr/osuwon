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

A question asking what a miner, validator, intent, epoch, evaluator, escrow, receipt or MCP is, is answered from the passage of the documentation that says so, read from its page at the time of asking. The documentation gives an epoch's length rather than a definition, and the answer says that.

Common how, when, where and how-much questions (registering, ranking, earnings and their split, validation, disqualification and return, updating, the bond, paying, epoch length, escrow, test USDC, miner ids, hackathon dates) are answered the same way, from the passage that answers each. Any other question is matched by the words it shares with a passage, which can pick one beside the point.

## Limits
40 requests a minute. 2 KB a request. No language model. Finds passages by shared words, not by meaning: it can quote a passage near the point and miss a better one. Read the linked page. Says "does not say" sometimes when the documentation does say it in other words. English only. Nothing from live pages, social media or the chain, so nothing about current miners or rankings.
