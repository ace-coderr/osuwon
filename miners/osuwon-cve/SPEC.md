# osuwon-cve

**Intent:** `CVE_LOOKUP_CVSS` (hybrid: scored against a comparator, 3% tolerance)

## Weakness it fixes
Not ranked. The incumbent probed in MCP_EVIDENCE.md W30 (`patchsignal`) was right. The room is in carrying the
supporting facts (exploitation status, likelihood, disagreement) with their sources, not in correctness.

## Sources
| Source | Licence | Paid use | Condition |
|---|---|---|---|
| NVD CVE API 2.0 | NVD API terms | allowed | show the "not endorsed or certified by the NVD" notice |
| CISA KEV: the fields NVD copies into each record; `cisagov/kev-data` directly when NVD is unavailable | CC0-1.0 | allowed | no CISA logo or implied endorsement |
| FIRST EPSS API | published free for use | allowed | attribute FIRST EPSS |
| OSV, GitHub Advisory records only | CC-BY-4.0 | allowed | attribute and link the advisory |

Other OSV databases are not used: some carry non-commercial or share-alike terms. No language model.

## Answer fields
| Intent field | Path |
|---|---|
| `cve_id` | `result.cve_id` |
| `cvss_score` | `result.cvss_score` |
| `severity` | `result.severity` |
| `description` | `result.description` |
| `published` | `result.published` |
| `references` | `result.references` |

Extra: `cvss_version`, `cvss_vector`, `score_source`, `kev`, `epss`, `note` (disagreements and status).

## Score choice
CVSS 3.1, then 3.0, 4.0, 2.0; within a version NVD's own score first. A GitHub vector's score is computed with the
CVSS 3.x formula.

## Limits
- One CVE per request; 60 requests a minute per IP.
- NVD allows few anonymous requests (5 per 30 seconds per address) and Workers share addresses. Answers are cached
  for an hour. When NVD refuses, a GitHub advisory answers if one exists; otherwise a labelled 503.
- A CVE with no published score returns null, never an estimate.
- Exploitation status normally comes from the NVD record, which may lag CISA's list. Searching the 2 MB file cost
  57 to 78 ms of processing time per request (measured), over the 10 ms budget, so it is read only as a fallback.
