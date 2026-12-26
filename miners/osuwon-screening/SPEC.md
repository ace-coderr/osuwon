# osuwon-screening

Intent `SANCTIONS_SCREENING_MATCH_GENERAL`: whether a name is on a sanctions list.

## Request
| Field | Type | Meaning |
|---|---|---|
| `name` | string, required, up to 256 characters | a person, company or vessel, or a question that names one |

## Answer
`answer`, then `name`, `matched`, `matches` (at most 10), `lists`, `match_score`; and `exact_entries`, `possible_entries`.
Each match has `name` (as listed), `list`, `entry`, `list_date`, `match` (`exact` or `possible`), `score`, `why`, `type`,
`programme` and, on the UK list, `date_designated`.

## Matching
Names are compared as words, with accents, case, punctuation and apostrophes removed.
- **Exact:** the same words, in any order, as a listed name or a strong alias; for companies, legal forms such as Ltd or LLC are
  left aside. Only an exact match sets `matched` to `true`.
- **Possible:** a weak alias; a one-word name of a person; a common transliteration spelling; one letter different; one name with
  more words than the other; one word alone, as a surname. Possible entries are listed, never counted as a match.

## Lists
OFAC SDN and Consolidated (non-SDN), each with its alias file, and the UK Sanctions List. Refreshed twice a day by
`tools/screening/build.mjs`, which writes only when a list has changed. The UN list is not read: its terms allow personal,
non-commercial use only. Only names, aliases, the entry number, type, programme and the UK designation date are kept: no birth
dates, addresses or identity numbers.

## Limits
30 requests a minute. 2 KB a request. No language model. A name match is not proof of identity; no match is not clearance.
