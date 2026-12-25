# osuwon-cve

**Intent:** `CVE_LOOKUP_CVSS` (hybrid: scored against a comparator, 3% tolerance)

## Weakness it fixes
Not ranked. The incumbent probed in MCP_EVIDENCE.md W30 (`patchsignal`) was right. The room is in carrying the
supporting facts (exploitation status, likelihood, disagreement) with their sources, not in correctness.

## Sources
| Source | Licence | Paid use | Condition |
|---|---|---|---|
| NVD CVE API 2.0 | NVD API terms | allowed | show the "not endorsed or certified by the NVD" notice |
| CISA KEV: the fields NVD copies into each record; a snapshot of CISA's list built into the Worker when NVD is unavailable | CC0-1.0 | allowed | no CISA logo or implied endorsement |
| FIRST EPSS API | published free for use | allowed | attribute FIRST EPSS |
| OSV: GitHub Advisory records | CC-BY-4.0 | allowed | attribute and link the advisory |
| OSV: its CVE record converted from NVD and CVE List data, only when NVD cannot answer | CC-BY-4.0 | allowed | attribute and link |

Other OSV databases are not used: some carry non-commercial or share-alike terms. No language model.

## Two layouts
`GET /cve` is the full answer, which the site uses; the table below is its layout. `GET /cve/score` (25 December 2026, the one `miner.yaml` names) is the same
lookup laid out flat: `cve_id`, `cvss_score`, `severity`, `cvss_version` in words, `description`, `published`, `references`, `answer` (one sentence), `sources`,
`limits`, `sha256`. There the CVSS v3 score is the only number: a v4.0 or v2.0 score gives `null` and the sentence says why.

## Answer fields
| Intent field | Path on `/cve` |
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
- NVD allows few anonymous requests (5 per 30 seconds per address) and Workers share addresses. A complete answer is
  cached for 6 hours (10 minutes if a supporting source failed) and kept 7 days. If NVD refuses, the kept answer is
  served and says so; failing that, OSV's record or a GitHub advisory answers; failing that, a labelled 503.
- A free NVD API key, set as the secret `NVD_API_KEY`, raises that limit. It is set in production (`nvd_key: true` in `/health`).
- Answers within 15 s or returns a labelled 504; each upstream has 5 s.
- A CVE with no published score returns null, never an estimate.
- Exploitation status comes from the NVD record, which may lag CISA's list; the built-in snapshot is used only when
  NVD cannot answer, and is as old as its date in `/health`.
- Processing time of an uncached lookup is about 15 ms at the 95th percentile (evidence/cpu.md).
