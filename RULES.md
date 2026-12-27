# Season II Part 2 rules (captured 2026-12-20)

Summary in our own words. The source pages win if anything here differs.

Sources, read in the browser pane without signing in:
[rules](https://anjoman.ai/dashboard/hackathon/season-2/part-2/rules),
[missions](https://anjoman.ai/dashboard/hackathon/season-2/part-2/missions),
[submission API docs](https://anjoman.ai/docs/using/hackathon-submission-api).
The website's submission form needs sign-in and was **not** viewed; the fields below come from the API docs.

## Dates and prizes

- Open 17 December 2026 00:00 UTC, closes **1 January 2027 23:59 UTC**. 18 missions.
- Appeals: 72 hours after your own provisional result notice.

| Track | Awards | Total |
|---|---|---|
| Miners / Providers | 6 × $250 | $1,500 |
| Evaluator Adapters | 3 × $250 | $750 |
| Evaluation Pool Material | 3 × $200 | $600 |
| Smart Contract Security | 1 × $150 | $150 |

## Can one person win more than one award?

- **Across tracks: yes**, for distinct work.
- **Within one track: no.** The rules say: "Each independent group may win one award per track."
- So the most one entrant can take is one Miner, one Adapter, one Pool and the Security award: $850.
- The same result is counted once across missions and tracks. Work already rewarded cannot win again.
- Old work may be reused (with rights and attribution) but needs a distinct new contribution made during Part 2.
- Unfilled prizes stay unawarded. Qualifying does not guarantee payment.

## Judging

**Quality is only the entry bar. Judges then rank by volume of distinct, working, independently verified units.**

| Track | What is counted | Tie-break |
|---|---|---|
| Miners | Distinct working Miner services. Aliases, extra wallets and near-identical wrappers do not count | capability breadth, mission relevance, measured quality, repeat use, reliability |
| Adapters | Distinct evaluation capabilities: new coverage or a verified improvement. Renames and minor versions count once | validity, coverage, reproducible improvement |
| Pool | Distinct accepted items with valid references. Duplicates, paraphrases, superficial or leaked items are excluded | coverage of cases and edge cases, reference validity, reproducibility |
| Security | The single strongest verified in-scope finding: severity, realistic impact, reproducibility, exploitability | first complete private report wins between duplicates |

Exact ties in the three main tracks go to a witnessed random draw.

### Scorecards

Entry needs **≥70/100**. Each counted Miner capability needs **≥24/35** on quality; each adapter or material batch needs **≥28/40** on measurement validity.

| Miner criterion | Points |
|---|---|
| Independently tested intelligence quality | 35 |
| Reliability, uptime, capacity | 20 |
| Capability coverage and consumer outcomes | 15 |
| Verified consumption through Telegraph | 10 |
| Cost, latency, serving economics | 10 |
| Integration and documentation | 10 |

Consumption points (once per entrant): up to 4 for qualifying use (1 for your own first use, +1 for each of up to 3 independent consuming groups), 2 for repeat use (≥3 distinct inputs; 2 UTC dates), 2 for verified ranked routing, 2 for matched delivery and cost records.

| Evaluator criterion (adapters and material, scored separately) | Points |
|---|---|
| Valid measurements, discrimination, baseline evidence | 40 |
| Integrity and anti-manipulation | 20 |
| Repeatability and protocol compatibility | 15 |
| Useful coverage and demonstrated improvement | 20 |
| Documentation and integration | 5 |

Adapters and material can qualify **before canonical activation** if reviewers can reproduce compatibility and value. Ranking or payout claims need real network evidence.

## MCP evidence (required for all three main tracks)

Install Telegraph MCP, use it for a real mission-related request, and include: the request, the actual result, client and version, network, and delivery or accounting evidence (receipt or spend record). Never include keys or confidential prompts. No separate MCP prize. The security challenge does not need it.

## Submission fields

Submit on the website, or per item through `POST https://backend.telegraphprotocol.com/hackathon/signed/submissions` (miners, adapters) or `/hackathon/signed/eval-submissions` (pool), signed by the wallet that registered the item. The signed message starts `Telegraph Hackathon S2P2`.

| Field | Tracks | Required |
|---|---|---|
| `contactName`, `contactEmail`, `discordUsername` | all | yes |
| `projectName`, `githubUrl` (**public** repo), `accessUrl`, `howToRun`, `evidence`, `publicSummary` | Miner, Adapter | yes |
| `missions` (at least one of the 18 slugs) | Miner, Adapter | yes |
| `details.mcp` | all | yes |
| `details.pairs` (each Miner–Intent pair, quality, availability) | Miner | yes |
| `details.consumption` | Miner | no |
| `details.intent`, `details.version`, `details.baseline` | Adapter | yes |
| `details.inventory` (batch IDs, counts, provenance, review evidence) | Pool | asked for by the rules, not enforced by the API |
| `demoUrl`, `liveUrl`, `contentLinks` | all | no |

Limits: 4,000 characters per text answer, 500 per link, 20,000 for `details`. The rules also ask for a **2–5 minute demo** (or accessible equivalent), a full contribution inventory, sources, licences, reused components, network, costs and limitations.

## Missions

Exchange, Stablecoin, Institutional Markets, Legal, Conflict Intelligence, Resources and Agriculture, Consumer Platform, Commodities, Personal Agent, Model Economy, Autonomous Systems, Mining and Power, Asset Management, Web3 Native and DeFi, Consumer Automation, Business & Commerce, Healthcare & Life Sciences, Science & Engineering.

Business & Commerce lists "tariff/duty and landed-cost research" as intelligence to explore, and says these are not registered Intent names: use an existing Intent only if the contract fits.

## Security challenge

Its scope and reporting path are in [telegraph-contracts](https://github.com/telegraphprotocol/telegraph-contracts) (`AUDIT_GUIDE.md`, `SECURITY.md`).
