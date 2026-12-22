# osuwon-extract

**Intent:** `CONTENT_EXTRACTION_GENERAL`

## Weakness it fixes
The ranked leader scores 0.915, so this is not an empty field. In MCP_EVIDENCE.md W46, `livecert` returned every
field empty on a receipt (W47, `praman`, was right). This miner aims to be right on general documents, not one
domain.

## Sources and models
| Used | Licence | Paid use |
|---|---|---|
| `@cf/mistralai/mistral-small-3.1-24b-instruct` (Workers AI), primary | Apache-2.0 | allowed |
| `@cf/ibm-granite/granite-4.0-h-micro` (Workers AI), fallback | Apache-2.0 | allowed |

Links are fetched only from the allow-list in `packages/core/src/text.ts`. A Wikipedia article is read as plain text
from Wikipedia's API (CC BY-SA content, credited through the caller's link); other pages are read up to 120 kB.

## Method
The model finds the requested fields; a value is kept only if it appears in the document. Totals, tax, dates,
emails, phone and invoice numbers are also read by rule, and the rule wins.

## Answer fields
| Intent field | Path | Content |
|---|---|---|
| `title` | `result.title` | the document's title if it has one |
| `content` | `result.content` | the text read, up to 4000 characters |
| `url` | `result.url` | the link fetched, if any |
| `entities` | `result.entities` | "type: value" |
| `brief` | `result.brief` | "name: value" pairs, at most 80 characters, values never cut |

Extra: `fields`, a map of every requested field to its value or null; `rates`, present when a tax is written with its rate
("VAT 7.5% = 13,500": `fields.vat` is the amount, `rates.vat` is `7.5%`).

## Limits
- At most 8000 characters and about 2,000 tokens to the model; the dearest request is under 50 neurons.
- Answers within 45 s or returns a labelled 504; each model attempt has 20 s.
- If the model's reply is cut off, the fields are kept and the entity list is left to the rules.
- Values are copied, never computed or converted.
- `brief` drops later fields when they do not fit; `fields` holds them all.
- No images or PDFs; send their text.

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
  database, never its content, and no route serves them.

## Model use
A requested field is read by rule or from a "Label: value" line where possible; the model is asked only for the others,
Granite first and Mistral only for fields Granite left empty, with a reply cap of about 50 + 45 tokens a field. The
document cap is now 2,000 tokens. If the model cannot answer, fields rules can read are still returned and the rest are null.
Measured offline on 10 recorded inputs: 51.8 -> 12.4 neurons reserved per request (20.9 if every field needs the larger model), 22.5 -> 8.8 typical.
