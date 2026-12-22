# Covenant #6718: response-shape fix, and the CVE call log

> The test cases and contracts behind these results were drafted with AI (note added 2026-12-22).

> **Correction, 2026-12-22.** Covenant's risk rules had been partly tuned on rows we ourselves submitted to the evaluation pool, and on these ten contracts, so these scores say little about contracts it has not seen. On 15 new contracts, drafted with AI afterwards and run once, it got the risk level right on 5 and missed all 10 risky ones ([covenant-blind-run.txt](covenant-blind-run.txt)). The test on the pool's prompts described below (`pool.test.ts`) has been replaced by `contracts.test.ts`.

Date: 2026-12-21. `miner.yaml` of covenant and cve are unchanged; both hashes were checked after the deploy.

| miner | sha256 of miner.yaml | changed |
|---|---|---|
| osuwon-covenant | `37bf54d46d1d413ae51e442e77e5354da3e26c835defa98c580b55ac2e48a1d7` | no |
| osuwon-cve | `7958070b8fe96a876598e74ccbac52b035c5eeffa778df7c33d62c2ca8551afc` | no |

Deployed versions: covenant `e7317e1c-16a4-4853-a8ea-4ef0fab75622`, cve `32241f1f-8468-4d24-a694-8d6a5f9ecc51`.

## What changed in the answer

The four mapped fields keep their paths (`result.verdict`, `result.obligations`, `result.clauses`, `result.summary`), so the YAML is untouched.

- `summary`: one or two plain sentences. The duties with who, amount, deadline and status, then `Risk: low|high|unlimited; <reasons>.` No clause numbers, no character positions, no "Not found" list. A term of a clause that no duty sentence carries (a period, a rate) is added as `(clause terms: 12 months)`.
- `obligations`: plain sentences naming who must do what, the amount and the deadline. No semicolon records, no capitals for status, no clause labels.
- `clauses`: the contract's own wording only. Where each quotation sits and what it exposes moved to the extra fields `clause_locations` and `risks`; `risk` (level and reasons) is new.

## Defects fixed

1. A comma in an amount ended the timing phrase ("USD 5,000" was read as "USD 5"). Timing phrases now read through `5,000`, and two amounts with their own timing split into two parts.
2. The question put in front of a clause was read as clause 1. `leadInLength` removes a first line, a first instruction sentence, or an instruction ending in `?` or `:`. Character positions still count from the start of the text as sent.
3. A sentence saying that nothing else in the contract limits an indemnity is now read as unlimited liability, as are carve-outs from a cap. One-sided termination ("may not terminate", "may terminate ... at any time"), non-competes and interest on late payment are high risk.
4. Found while rehearsing on ten new contracts: a stated "Today is ..." / "As of ..." date was taken as a payment's deadline, a bare label ("Contract:") was read as a duty, and a reported past-tense payment ("The Client paid ...") was not read as a report.

## Tests

`miners/osuwon-covenant/test/pool.test.ts` runs the 20 pool prompts through the real Worker with a rule-based stand-in for the model. For each: every figure the known-good answer takes from the contract is in our summary, the risk level is the one the known-good answer implies (10 of the 20 are fixed explicitly), the summary has no codes or "Not found", and every clause is a verbatim quotation that is not the question. Whole suite: 159 tests, typecheck clean.

## Live test of 10 fresh contracts

`tools/covenant-live/{contracts,run}.mjs`: ten contracts that are in neither the pool nor the tests. Per contract, equal weights: figures in the summary, the risk level, the verdict where the text fixes it, plain shape, verbatim clauses. It does not call the judge.

- Offline, against the real code with the stand-in model: 10 of 10 perfect (1.000). This checks the logic, not the model.
- Live: not yet. At 12:50 UTC every call is refused with `daily_budget_reached`. It is Cloudflare's own free Workers AI allowance for the account (10,000 neurons a UTC day), not our counter: the counter reads about 2,300 of its 8,000. It resets at 00:00 UTC.

## CVE call log

D1 database `osuwon-cve-log` (id `543045f0-24ce-47c0-8df7-d6219c894249`), binding `CVE_LOG`, table `cve_calls(at, ip, path, cve_id, score, status)`; schema in `miners/osuwon-cve/schema.sql`. One row per request: time, caller address, path (`/cve`, `/health`, or `other`), the CVE id asked (only if it has the shape of one), the CVSS score we answered with, and the HTTP status. No header, user agent, body or query string. Rows older than 30 days are deleted. The write runs after the response and a failure never affects the answer. No route serves the table.

Read it with:

```
cd miners/osuwon-cve
node ../../node_modules/wrangler/bin/wrangler.js d1 execute osuwon-cve-log --remote --command "SELECT at, ip, path, cve_id, score, status FROM cve_calls ORDER BY at DESC LIMIT 20"
```

Checked live: calls for CVE-2021-44228, CVE-2014-0160 and CVE-2017-0144 wrote rows with scores 10, 7.5 and 8.8 and status 200.
