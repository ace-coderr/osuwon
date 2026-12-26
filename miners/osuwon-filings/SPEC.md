# osuwon-filings

Intent `REGULATORY_FILING_MONITOR_GENERAL`: a listed company's US SEC filings in a period.

## Request
| Field | Type | Meaning |
|---|---|---|
| `entity` | string, required | a listed company's name or ticker, or a question that names one |
| `period` | string, required | for example `last 12 months`, `2025`, `Q3 2026`, `since March 2026`, two dates |

## Answer
`answer`, then the Intent's fields: `entity`, `filing_count`, `filings` (titles, newest first, at most 40), `urls` (same
order); and `cik`, `period_from`, `period_to`, `forms`.

## What is counted
Every submission EDGAR lists under the company's CIK with a filing date in the period, both ends included: all form types,
amendments, and the Forms 3, 4, 5 and 144 that insiders file about the company. US (SEC) filings only. A period that is not
understood is read as the last 12 months, and the answer says so. A company that SEC's list does not carry, and any period before
1993, give `filing_count: null`.

## Access
SEC's fair access rules require a contact address in the User-Agent and no more than 10 requests a second. The address is the
Worker secret `SEC_CONTACT`, set by the owner and not in this repository; without it the miner answers 503. The company list is
kept for a day.

## Limits
30 requests a minute. 2 KB a request. No language model. For a very large filer whose older records are in more than two further
files, the count is given as "at least".
