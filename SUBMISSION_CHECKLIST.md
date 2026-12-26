# Submission checklist: Season II Part 2, Miners and Pool tracks

Written 2026-12-22 from [RULES.md](RULES.md), checked against the live [rules page](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules),
[submission API](https://anjoman.ai/docs/using/hackathon-submission-api) and [Integrations page](https://anjoman.ai/dashboard/integrations) the same day.
Miner states below were read on 26 December and ranks on 25 December about 07:10 UTC; both will move; a rank holds for its epoch only. Pool counts were read about 07:35 UTC. **Deadline: 1 January 2027, 23:59 UTC.**

**Have** = done, with a link. **Partly** = something exists but would not satisfy a strict reviewer. **Missing** = nothing.

## Fix these first
1. **Our pool rows and their answers were public** from 20 to 22 December and remain in git history. See "Disclosure" below. Judges exclude
   "leaked" items, so the whole Pool entry is at risk. Removing the files reduced the exposure; it did not undo it.
2. **All 13 of our registrations are live** (26 December). Mailguard, rejected on 24 December and resubmitted on 25 December, was accepted without a graded question.
3. **No hackathon entry has been filed** that we know of, there is no demo video, and contact details are kept outside this repository.
4. **Classify, Covenant, Footing and Mailguard were accepted with no graded question** (inconclusive). Covenant scored 0 in epoch 265 and, in epoch 263, where the leader scored 0.93;
   cause not established. [Classify](evidence/classify-score.md) scored 0 in its first epoch (249) and 0.97 in epoch 262. A counted capability needs 24 of 35 on quality.
5. **Every live miner now has a Telegraph MCP call of ours** ([MCP_EVIDENCE.md](MCP_EVIDENCE.md)); Krona's and Footing's are in section 13, Almanac's in section 16, CVE's in section 20.

## Miners track (6 awards of $250, one per entrant; ranked by the count of distinct working miners)

### What can be counted
| Miner | Registration | Intent | On the node | Node's test | Network rank and score | Counts today |
|---|---|---|---|---|---|---|
| [url](miners/osuwon-url/SPEC.md) | 6720 | URL_SCAN_VERDICT | live | 3 of 3 | 7th, 0.59 (epoch 269) | **yes** |
| [extract](miners/osuwon-extract/SPEC.md) | 6716 | CONTENT_EXTRACTION_GENERAL | live | 4 of 5 | 12th, **0** (epoch 271) | **yes** |
| [threat](miners/osuwon-threat/SPEC.md) | 6719 | THREAT_INTELLIGENCE_INDICATOR | live | 1 of 1 | 20th, **0** (epoch 264) | **yes** |
| [classify](miners/osuwon-classify/SPEC.md) | 6717 | TEXT_CLASSIFICATION_GENERAL | live | **no question graded** (accepted as inconclusive) | 5th, 1.00 (epoch 271) | **yes, no graded question** |
| [covenant](miners/osuwon-covenant/SPEC.md) | 6718 | CONTRACT_OBLIGATION_AUDIT_GENERAL | live | **no question graded** (accepted as inconclusive) | 7th, **0** (epoch 271) | **yes, no graded question** |
| [cert](miners/osuwon-cert/SPEC.md) | 6896 | SSL_VERIFICATION_CERT | live | 1 of 1 | 11th, 1.00 (epoch 271) | **yes** |
| [krona](miners/osuwon-krona/SPEC.md) | 6897 | FX_NOW_SEK | live | 1 of 1 | 31st, 0.90 (epoch 271) | **yes** |
| [footing](miners/osuwon-footing/SPEC.md) | 7039 | DNS_RECORD_LOOKUP_GENERAL | live | none graded at registration (grade_error) | 14th, 1.00 (epoch 271) | **yes** |
| [almanac](miners/osuwon-almanac/SPEC.md) | 7089 | WEATHER_CHECK_TEMPERATURE | live | 3 of 3 | 8th, 0.82 (epoch 271) | **yes** |
| [registry](miners/osuwon-registry/SPEC.md) | 7088 | CORPORATE_REGISTRY_LOOKUP_GENERAL | live | 3 of 3 | 12th, 1.00 (epoch 270) | **yes** |
| [mailguard](miners/osuwon-mailguard/SPEC.md) | 7090 | EMAIL_SECURITY_GENERAL | **waiting** (rejected 24 December 19:33 UTC, resubmitted 25 December) | first attempt 0 of 3 (answered 2) | none | no |
| [citation](miners/osuwon-citation/SPEC.md) | 7118 | ACADEMIC_SEARCH_GENERAL | live | 5 of 5 | 26th, **0** (epoch 271) | **yes** |
| [cve](miners/osuwon-cve/SPEC.md) | 6665 | CVE_LOOKUP_CVSS | live, accepted 25 December 17:12 UTC, after rejections on 21 and 22 December | 1 of 1 | 17th, 1.00 (epoch 278, 26 December) | **yes** |

Rank and score come from `GET /api/miners` and `/leaderboard/miners` on the node, each for the epoch named. They are the network's figures, not the hackathon's scorecard.
Cert's method is close to an existing miner's, so a judge could read it as a near-identical wrapper.

### Each counted miner must show
| Requirement | State | What we have | What is missing |
|---|---|---|---|
| Genuinely callable service for a canonical Intent | Have | [status page](https://ace-coderr.github.io/osuwon/), live Workers, registrations above | |
| Reviewers can test new inputs and failure cases | Partly | [Use it](https://ace-coderr.github.io/osuwon/use/) gives curl lines for the miners that use no model | The private drafts give one sample call and one error case per miner, and say the reviewer key is available on request; no fuller list of failure cases |
| Quality, at least 24 of 35, on unseen inputs | Partly | Node tests above; our own cases, drafted with AI, in [tools/node-check](tools/node-check) | Our cases are not independent testing. Classify has no graded question |
| Quality, availability and serving conditions stated | Partly | Limits in each SPEC and answer; rate limits in each YAML | Only `/health` since 22 December; no availability figure for real answers |
| Sources, licences, reused components | Have | [LICENSES.md](LICENSES.md) | |
| Actual network, costs, limitations | Partly | Sepolia testnet; $0.01 a call; limits per miner | One short statement of serving cost (Cloudflare free plan, 10,000 neurons a day shared by Extract, Covenant and Classify) |
| Distinct new work in Part 2 | Have | [commit history](https://github.com/ace-coderr/osuwon/commits/main), all from 20 December | |

### Entry score, at least 70 of 100
| Criterion | Points | State |
|---|---|---|
| Independently tested quality | 35 | Depends on the judges' own tests |
| Reliability, uptime, capacity | 20 | **Weak**: an [uptime log](https://ace-coderr.github.io/osuwon/evidence/#uptime) of `/health` every 30 minutes starts on 22 December, taken from Cloudflare itself. [CPU timings](evidence/cpu.md), [cert and krona](evidence/cert-krona.md): CVE, Extract, Cert and Krona have each gone over 10 ms |
| Coverage and consumer outcomes | 15 | Thirteen Intents built, twelve live |
| Verified consumption through Telegraph | 10 | See below |
| Cost, latency, serving economics | 10 | **Partly**: price and CPU time, no response-time summary |
| Integration and documentation | 10 | Have: README, specs, schemas, site |

Consumption points, once per entrant:
| Point | State |
|---|---|
| Own first use (1) | Have: [MCP_EVIDENCE.md](MCP_EVIDENCE.md) sections 6, 8, 9, 11, 13 and 16 |
| Up to three independent consuming groups (3) | **Partly**: three other participants each paid for one call to Footing #7039 ([section 15](MCP_EVIDENCE.md)). One of them, Truvian, is our partner, as each team pays for the other's miners, so whether it counts as independent is for the judges |
| Three distinct inputs (1) | Have: nine |
| Use on two UTC dates (1) | Have for url, threat, extract and classify: 22 and 23 December (section 9) |
| Verified ranked routing (2) | **Missing**: every call named the miner |
| Matched delivery and cost records (2) | Have: receipts, `billed_usd` and escrow balance |

### MCP evidence (required)
| Requirement | State | Notes |
|---|---|---|
| Installed from a platform on the Integrations page | Have | Claude Code, [section 6](MCP_EVIDENCE.md) |
| Real mission-related request, result, client and version, network, receipt | Have for url, threat, extract, classify | Classify's calls of 22 December (section 8) came from our own small stdio client; section 9 repeats them from Claude Code |
| The same for covenant, cert, krona, footing and almanac | Have | Covenant and Cert: section 11. Krona and Footing: section 13. Almanac: section 16. CVE has none |

### The entry form (one entry per registration, signed by the wallet that registered it, `0x935b…431e`)
| Field | State | Value or gap |
|---|---|---|
| `contactName`, `contactEmail`, `discordUsername` | Have | kept outside this repository |
| Anjoman account that has signed in once | **Unknown** | needed before any entry is accepted |
| `projectName` | Drafted | one name per miner ("Osuwon Krona: ..."), if you agree |
| `githubUrl` (public) | Have | https://github.com/ace-coderr/osuwon |
| `accessUrl` | Have | `https://osuwon-<name>.ace-won.workers.dev` |
| `howToRun` | Drafted | one sample call and one error case per miner, in the private drafts |
| `evidence` | Drafted | written per miner in the private drafts |
| `publicSummary` | Drafted | per miner |
| `missions` (at least one) | Drafted | one or two per miner; your choice to confirm |
| `details.pairs` | Drafted | per miner, refreshed from the node |
| `details.mcp` | Drafted | every draft carries at least one paid call with its receipt |
| `demoUrl` | **Missing** | |

Also asked by the rules: a complete contribution inventory (**Partly**: the README table, no single list), consent choices for public showcasing (**Missing**),
and progress on the mission's GitHub discussion (**Partly**: claimed on 22 December; `/progress` posted on 22 and 24 December on [mission #266](https://github.com/telegraphprotocol/bounties/issues/266#issuecomment-8027618882) and
[mission #195](https://github.com/telegraphprotocol/bounties/issues/195#issuecomment-8027583912); the next on each is due **before 27 December, 10:00 Lagos** (09:00 UTC), or the claim lapses).

## Pool track (3 awards of $200; ranked by the count of distinct accepted items)

### What we have
282 rows on the node, sent by `0xCf2c…71EE` (22 and 23 December): 217 `eligible`, 57 held for review and 8 rejected. 12 prepared invoice rows will not be sent, see [evidence/pool.md](evidence/pool.md).

| Intent | Eligible | Held for review | Rejected |
|---|---|---|---|
| CVE_LOOKUP_CVSS | 50 (47 and 3 truth sources) | 0 | 0 |
| CODE_REVIEW_GENERAL | 36 | 4 | 0 |
| CODE_PATCH_VERIFY_GENERAL | 30 | 16 | 2 |
| REGRESSION_VERIFY_GENERAL | 26 | 11 | 5 |
| CONTRACT_OBLIGATION_AUDIT_GENERAL | 20 | 0 | 0 |
| CONTENT_EXTRACTION_GENERAL | 18 | 0 | 0 |
| TEXT_CLASSIFICATION_GENERAL | 16 | 0 | 0 |
| SLA_COMPLIANCE_GENERAL | 9 | 12 | 1 |
| RETURN_POLICY_VERIFY_GENERAL | 9 | 7 | 0 |
| INVOICE_LEDGER_RECONCILE_GENERAL | 3 | 7 | 0 |

`eligible` is the node's check, not the judges' acceptance.

### Disclosure (send this with the entry)
- The round 2 rows were drafted with AI too. They are labelled `generated`, so the node classes them `unverified`.
- All 145 question rows were drafted with AI. They were labelled `executed_code`, `self_written` or `public_record`, not `generated`, and the pool documentation gives no way to change a label after upload. The answers were checked by running code, or by script against the text, NVD and the CISA KEV list.
- All 145 question rows and their answers were in our public repository from the first push on 20 December (21:02 UTC) until 22 December,
  and **remain in git history**.
- The 20 contract rows were used to test our covenant miner, and its rules were changed until it passed them. Our earlier covenant scores (0.993, 1.000) were partly tuned that way. That word list got 5 of 15 unseen risk levels right ([record](evidence/covenant-blind-run.txt)). It was replaced by a model judgement: 17 of 20 on a further unseen set, 9 of 10 risky caught ([record](evidence/covenant-risk-run.txt)).
- We added rows to four Intents we also run miners for.
- We uploaded three CVE truth sources while running a CVE miner; the node checks that miner against truth sources.

The full wording is at the top of [evidence/pool.md](evidence/pool.md).

### Requirements
| Requirement | State | What we have | What is missing |
|---|---|---|---|
| Valid, distinct, useful | Partly | [evidence/pool.md](evidence/pool.md): highest overlap between prompts 0.32 within an Intent; all 47 CVE prompts are worded differently | Judges may still call 47 CVSS look-ups near-paraphrases |
| **Not leaked** | **At risk** | rows removed from the current files on 22 December | they stay in git history; see "Disclosure" |
| Provenance and reference validity | Partly | Text drafted with AI; answers checked by running code or by script; 29 of 145 re-checked by the same AI | No person or outside check; the labels sent do not say the text was drafted with AI; CVE scores are as of 20 December |
| Scope, diversity, reproducibility | Have | seven Intents; [tools/pool](tools/pool) holds the method; rebuilding needs the private case files | |
| Batch IDs, counts, provenance, review evidence | Partly | [upload log](evidence/pool-submissions.jsonl), [row ids](pool/row-ids.json) | `details.inventory` drafted privately, not filed |
| Measurement validity at least 28 of 40 | Partly | each row has a better and a worse answer | no baseline run showing the rows separate good from bad answers |
| Demonstrated improvement (part of 20 points) | **Missing** | | |

### The entry
| Requirement | State | Notes |
|---|---|---|
| One signed submission **per row**, by the wallet that sent it | Drafted, not filed | drafted privately for the 217 eligible rows, with a script; none signed or sent. The API takes 30 a minute. every draft now names a mission-related MCP request |
| `contactName`, `contactEmail`, `discordUsername` | Set at filing | the script reads them when it sends; they are not stored with the drafts |
| `details.mcp` (required) | Drafted | filled in every row draft; for service-level and return-policy rows it names the calls in [MCP_EVIDENCE.md](MCP_EVIDENCE.md) section 10 |
| `details.inventory`, `evidence` | Drafted | one per entry; no demo link yet |
| 2 to 5 minute demo or equivalent | **Missing** | |

## The demo video

**How long:** 2 to 5 minutes, or an accessible equivalent. The rules' "Submit your work" section asks for real functionality, plus evidence for every
claimed contribution, with representative inputs and results, relevant error cases, costs and limitations.

**One video or one per track:** the rules do not say. They list the demo among what a submission includes, entries are filed one item at a time, and
each has its own `demoUrl` (optional in the API, asked for by the rules). Our reading: make **one for Miners and one for Pool**, each 2 to 5 minutes,
and give every entry in a track the same link. One combined video is a risk we would not take.

**It must show** (from that sentence, plus "disclose ... actual network" under "What qualifies"):
1. Real functionality: live calls, not slides.
2. Representative inputs and their results.
3. Relevant error cases.
4. Costs.
5. Limitations, and that the network is the Sepolia testnet.

Evidence for every claimed contribution is also required; it can sit in the `evidence` field, and the video should not claim anything it does not show.

A plan that covers it (our suggestion, not a rule), Miners: the status page read from the node (30 s); one call through Claude Code with its receipt,
paying $0.01 (60 s); one direct call to each other live miner (60 s); two errors, such as `localhost` to URL and `EUR` to Krona (40 s); costs,
limits and testnet (30 s). Pool: the node's list of our rows, one row per Intent family and how its truth was checked, the rebuild script, limits.
