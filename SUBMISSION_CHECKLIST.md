# Submission checklist: Season II Part 2, Miners and Pool tracks

Written 2026-12-22 from [RULES.md](RULES.md), checked against the live [rules page](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules),
[submission API](https://anjoman.ai/docs/using/hackathon-submission-api) and [Integrations page](https://anjoman.ai/dashboard/integrations) the same day.
Node figures were read about 12:50 UTC (queue positions a little later, ranks again at 14:58 UTC) and will move. **Deadline: 1 January 2027, 23:59 UTC.**

**Have** = done, with a link. **Partly** = something exists but would not satisfy a strict reviewer. **Missing** = nothing.

## Fix these first
1. **Our pool rows and their answers were public** from 20 to 22 December and remain in git history. See "Disclosure" below. Judges exclude
   "leaked" items, so the whole Pool entry is at risk. Removing the files reduced the exposure; it did not undo it.
2. **Only 4 of our 8 miners are live**, so only 4 can be counted today.
3. **No hackathon entry has been filed** that we know of, there is no demo video, and no contact name, email or Discord name is on file.
4. **Classify has no graded question.** It scored 0 in the node's epoch 249 ranking, cause [not established](evidence/classify-score.md), and 0.9944 (5th) in epoch 250. A counted capability needs 24 of 35 on quality.

## Miners track (6 awards of $250, one per entrant; ranked by the count of distinct working miners)

### What can be counted
| Miner | Registration | Intent | On the node | Node's test | Network rank and score | Counts today |
|---|---|---|---|---|---|---|
| [url](miners/osuwon-url/SPEC.md) | 6720 | URL_SCAN_VERDICT | live | 3 of 3 | 5th, 0.59 (epoch 249) | **yes** |
| [extract](miners/osuwon-extract/SPEC.md) | 6716 | CONTENT_EXTRACTION_GENERAL | live | 4 of 5 | 6th, 0.50 (epoch 249) | **yes** |
| [threat](miners/osuwon-threat/SPEC.md) | 6719 | THREAT_INTELLIGENCE_INDICATOR | live | 1 of 1 | 10th, 0.57 (epoch 249) | **yes** |
| [classify](miners/osuwon-classify/SPEC.md) | 6717 | TEXT_CLASSIFICATION_GENERAL | live | **no question graded** (accepted as inconclusive) | 5th, 0.99 (epoch 250); 0 in epoch 249 | **yes, no graded question** |
| [covenant](miners/osuwon-covenant/SPEC.md) | 6718 | CONTRACT_OBLIGATION_AUDIT_GENERAL | pending, queued at 175 | not asked | none | no |
| [cert](miners/osuwon-cert/SPEC.md) | 6896 | SSL_VERIFICATION_CERT | pending, queued at 183 | not asked | none | no |
| [krona](miners/osuwon-krona/SPEC.md) | 6897 | FX_NOW_SEK | pending, queued at 184 | not asked | none | no |
| [cve](miners/osuwon-cve/SPEC.md) | 6665 | CVE_LOOKUP_CVSS | **rejected** 12:40 UTC (third time on answers); **parked**, no resubmission | 1 of 2 | none | no |

Rank and score come from `GET /api/miners` on the node. They are the network's figures, not the hackathon's scorecard.
Cert's method is close to an existing miner's, so a judge could read it as a near-identical wrapper.

### Each counted miner must show
| Requirement | State | What we have | What is missing |
|---|---|---|---|
| Genuinely callable service for a canonical Intent | Have | [status page](https://ace-coderr.github.io/osuwon/), live Workers, registrations above | |
| Reviewers can test new inputs and failure cases | Partly | [Use it](https://ace-coderr.github.io/osuwon/use/) gives curl lines for the five that use no model | One direct-call example, for Classify, in [limits](evidence/reviewer-limits.md), none for Extract or Covenant; no list of failure cases per miner for a reviewer; **paste the reviewer key into the private submission form** (never into the repository) |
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
| Coverage and consumer outcomes | 15 | Eight Intents built, four live |
| Verified consumption through Telegraph | 10 | See below |
| Cost, latency, serving economics | 10 | **Partly**: price and CPU time, no response-time summary |
| Integration and documentation | 10 | Have: README, specs, schemas, site |

Consumption points, once per entrant:
| Point | State |
|---|---|
| Own first use (1) | Have: [MCP_EVIDENCE.md](MCP_EVIDENCE.md) sections 6 and 8 |
| Up to three independent consuming groups (3) | **Missing**: nobody else has used them |
| Three distinct inputs (1) | Have: eight |
| Use on two UTC dates (1) | **Missing**: all our calls to our miners are on 22 December |
| Verified ranked routing (2) | **Missing**: every call named the miner |
| Matched delivery and cost records (2) | Have: receipts, `billed_usd` and escrow balance |

### MCP evidence (required)
| Requirement | State | Notes |
|---|---|---|
| Installed from a platform on the Integrations page | Have | Claude Code, [section 6](MCP_EVIDENCE.md) |
| Real mission-related request, result, client and version, network, receipt | Have for url, threat, extract | Classify's calls (section 8) came from our own small stdio client. The Integrations page lists "Any MCP client", so they may count; redoing them from Claude Code removes the doubt |
| The same for cert and krona | Missing | Waiting until they are live. Covenant and CVE have none either |

### The entry form (one entry per registration, signed by the wallet that registered it, `0x935b…431e`)
| Field | State | Value or gap |
|---|---|---|
| `contactName`, `contactEmail`, `discordUsername` | **Missing** | yours to give |
| Anjoman account that has signed in once | **Unknown** | needed before any entry is accepted |
| `projectName` | Partly | "Osuwon", if you agree |
| `githubUrl` (public) | Have | https://github.com/ace-coderr/osuwon |
| `accessUrl` | Have | `https://osuwon-<name>.ace-won.workers.dev` |
| `howToRun` | Partly | [README.md](README.md) covers tests, not how a reviewer calls each miner |
| `evidence` | Partly | links exist; not written per miner |
| `publicSummary` | **Missing** | |
| `missions` (at least one) | Partly | suggestion: model-economy (threat, url, cert, cve), legal (covenant), business-commerce (extract, classify), asset-management (krona) |
| `details.pairs` | Partly | the table above; not written as an answer |
| `details.mcp` | Partly | see MCP evidence |
| `demoUrl` | **Missing** | |

Also asked by the rules: a complete contribution inventory (**Partly**: the README table, no single list), consent choices for public showcasing (**Missing**),
and progress on the mission's GitHub discussion (**Missing**: nothing we know of).

## Pool track (3 awards of $200; ranked by the count of distinct accepted items)

### What we have
282 rows on the node, sent by `0xCf2c…71EE` (22 December, 23:43 UTC): 185 `eligible` (145 round 1 question rows, 3 truth sources and 37 round 2 rows), 32 `admitted` and waiting for the next freeze, 51 held for review, 6 waiting for the material check and 8 rejected. 12 prepared invoice rows will not be sent, see [evidence/pool.md](evidence/pool.md).

| Intent | Eligible | Admitted, waiting |
|---|---|---|
| CVE_LOOKUP_CVSS | 50 (47 and 3 truth sources) | 0 |
| CODE_REVIEW_GENERAL | 36 | 0 |
| CODE_PATCH_VERIFY_GENERAL | 30 | 0 |
| CONTRACT_OBLIGATION_AUDIT_GENERAL | 20 | 0 |
| CONTENT_EXTRACTION_GENERAL | 18 | 0 |
| TEXT_CLASSIFICATION_GENERAL | 16 | 0 |
| REGRESSION_VERIFY_GENERAL | 14 | 12 |
| INVOICE_LEDGER_RECONCILE_GENERAL | 1 | 2 |
| RETURN_POLICY_VERIFY_GENERAL | 0 | 9 |
| SLA_COMPLIANCE_GENERAL | 0 | 9 |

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
| One signed submission **per row**, by the wallet that sent it | Drafted, not filed | drafted privately for the eligible and admitted rows, with a script; none signed or sent. The API takes 30 a minute. some drafts (code and contract rows) still need a mission-related MCP request |
| `contactName`, `contactEmail`, `discordUsername` | Set at filing | the script reads them when it sends; they are not stored with the drafts |
| `details.mcp` (required) | Partly | filled for CVE, extraction and classification rows; code and contract rows still need a request |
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
