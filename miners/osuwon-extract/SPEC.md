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
- At most 8000 characters, and about 2,800 tokens; the dearest request is near 150 neurons.
- Answers within 45 s or returns a labelled 504; each model attempt has 20 s.
- If the model's reply is cut off, the fields are kept and the entity list is left to the rules.
- Values are copied, never computed or converted.
- `brief` drops later fields when they do not fit; `fields` holds them all.
- No images or PDFs; send their text.

## Cost limits
- 20 requests a minute per IP. The node's addresses (`NODE_IPS`) are exempt.
- The three model miners share a daily count of neurons. From 8,000 only the node's addresses are answered, up to
  10,000; others get a 429 `daily_budget_reached`, which resets at 00:00 UTC.
- Each request's time, source address, method, route, status and client name are kept for a week in the same
  database, never its content, and no route serves them.
