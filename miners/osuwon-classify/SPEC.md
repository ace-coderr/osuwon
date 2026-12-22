# osuwon-classify

**Intent:** `TEXT_CLASSIFICATION_GENERAL`

## Weakness it fixes
Not ranked (new supply). In MCP_EVIDENCE.md W29 a support-ticket question could not be served (HTTP 503,
`no_compatible_miner`).

## Sources and models
| Used | Licence | Paid use |
|---|---|---|
| `@cf/mistralai/mistral-small-3.1-24b-instruct` (Workers AI), primary | Apache-2.0 | allowed |
| `@cf/ibm-granite/granite-4.0-h-micro` (Workers AI), fallback | Apache-2.0 | allowed |

## Method
Two readings with the category list in opposite order, and a third if they differ. A reply naming a label outside
the list is discarded. A word-overlap check breaks ties.

Confidence is a fixed level for the pattern of agreement (0.95 agree with word support, 0.85 agree, 0.7 or 0.6
majority, 0.5 single reading, 0.35 no agreement). It is an ordering, not a measured probability; the ten
node-check cases are too few to calibrate it.

## Answer fields
| Intent field | Path |
|---|---|
| `category` | `result.category` |
| `reason` | `result.reason` |
| `confidence` | `result.confidence` |

## Limits
- Text at most 6000 characters, about 1,750 tokens with the categories; up to 30 categories, each cut at 200 characters.
- Labels are separated by commas, semicolons, bars or new lines; failing those by "or", "/" or "vs". A single label is
  weighed against "other", and the answer says so. `categories` is required, as the Intent defines it.
- Answers within 40 s or returns a labelled 504; each model attempt has 12 s.
- One label only. If none fits, the closest is returned.

## Cost limits
- 20 requests a minute per IP. The node's addresses (`NODE_IPS`) are exempt. A request with the reviewer key in
  `x-reviewer-key` (a Worker secret, given to judges privately) may make 60.
- The three model miners share a daily count of neurons, kept in our own database (it matched Cloudflare's own
  figure to within one neuron). The public may use 2,000 of them, 500 from any one address; reviewer requests have a
  separate 2,000; the node is held only to the day's 10,000, Cloudflare's whole free allowance, so at least 6,000 are
  left for it. A full share is a 429 `daily_budget_reached`, which resets at 00:00 UTC. A call Cloudflare itself refuses
  with error 4006 spent nothing and is not counted.
- Where a model is needed it is the small Granite model first (Apache-2.0, about 20 times cheaper per input token); the
  larger Mistral model reads only what the small one could not. Rules go before both: see "Model use" below.
- If the optional Worker secret `BACKUP_AI_KEY` (a free Groq key) is set, a call that Cloudflare refuses with 4006 is
  sent to Groq's `openai/gpt-oss-20b` (Apache-2.0) instead, and the answer's `sources` says so. Without the secret nothing
  is ever sent outside Cloudflare.
- Each request's time, source address, method, route, status and client name are kept for a week in the same
  database, never its content, and no route serves them. For a request refused with a 4xx, the error code and our reason are kept
  with it, with no text of the caller's; repeats of the per-minute refusal within a minute are not written.

## Model use
Two readings by Granite with the labels in opposite order; Mistral reads once, only if they disagree and the text is
short (at most 1,000 tokens). Measured offline on our recorded inputs: 28.9 -> 2.5 neurons reserved per request, 21.7 -> 1.7 typical (evidence/neurons-*.json).
