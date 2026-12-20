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
- Text at most 8000 characters; 2 to 30 categories of at most 80 characters; 30 requests a minute per IP.
- Answers within 40 s or returns a labelled 504; each model attempt has 12 s.
- One label only. If none fits, the closest is returned.
