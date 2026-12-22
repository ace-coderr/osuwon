# The node now requires input_schema and output_schema (2026-12-22)

> The test cases and contracts behind these results were drafted with AI (note added 2026-12-22).

Rejection text, identical for osuwon-covenant (6718, 05:34:29 UTC) and osuwon-cve (6665, 05:47:18 UTC):
`YAML schema validation failed: [(root): Must validate "then" as "if" was valid (root): input_schema is required (root): output_schema is required]`

## What triggers it
The node does not publish the schema, and the documentation (YAML Configuration, updated 8 December 2026) still lists both fields as optional, so this is read from the node's records:

- 909 registrations were read on 2026-12-22 at 05:59 UTC. Only our two carry this error.
- **It is a new rule, not a fault in one file.** osuwon-cve passed the schema check on 21 December at 19:14 with the same bytes. A miner without the schemas was still accepted on
  22 December at 04:24. From 05:21 every YAML seen accepted declares both, including two by an author whose earlier ones (last at 03:39) had none.
- **It is not about POST, a request body or the Intent.** covenant is POST with a body, cve is GET with a query parameter, and both were refused.
- What the two share is `kind: miner`, `protocol: generic` and `intent_mapping`. The documentation has another condition on `kind` ("For kind: validator, requires polling.interval_seconds"), so
  the likeliest `if` is **`kind: miner`**, that is, every miner. This is an inference; no accepted counter-example after 05:21 was found, and none that would separate the three.

## Our six files
| Miner | Registration | Both schemas | Next updateMiner or registerMiner |
|---|---|---|---|
| covenant | 6718, rejected | **added** | passes this rule |
| cve | 6665, rejected by this rule | no | **fails** until they are added |
| extract | 6716, live | no | **would fail** |
| threat | 6719, live | no | **would fail** |
| url | 6720, live | no | **would fail** |
| classify | 6717, pending since 21 December | no | **would fail** |

The three live ones stay active; the rule is applied when a YAML is submitted. They were not changed.

## Covenant's schemas
`input_schema`: one required string, `contract`, the Intent's only published parameter. `output_schema`: the whole answer, with `result.verdict` limited to the Intent's four values and
`obligations`, `clauses` and `summary` as the Intent types them. 20 live answers (the 10 recorded cases and the 10 fresh contracts) were checked against it with a JSON Schema validator: 20 of 20 match.
`tools/yaml-check/check.mjs` now applies the rule and checks that the schemas agree with the declared parameters and the mapped paths.

New sha256: `0xc886701f946ebe202e04cd4a76eb0f496ab3b4029e9a668251e11c5f428e2ffa` (was `0x37bf54d4...`).

## Since then (22 December, about 07:00 UTC)

- `miners/osuwon-cve/miner.yaml` now has both schemas. Six live answers, including an unknown and a rejected CVE, fit them. It is ready to be submitted again.
- Extract, threat, URL and classify keep their `miner.yaml` unchanged, because the node checks that file against the hash registered with it. Each has a `miner.v2.yaml` with both schemas, to be submitted **only at that miner's next edit**.
- Classify is registered (6717). An earlier version of this note said it was not.
- Covenant was submitted again at 06:57 UTC with the file that has both schemas (hash `0xc886701f…`). The node took it: status `pending`, queued for its test.
- CVE was submitted again at 07:16 UTC with both schemas and is queued. Classify was accepted at 07:47 UTC with no graded question (the node recorded its test as inconclusive); its `miner.yaml` has no schemas, so use `miner.v2.yaml` at its next edit.

## CVE's resubmission, decided 2026-12-22 12:40 UTC
`GET /api/miners/6665/validation`: `rejected`, `"answered 2 of 2; 1 of 2 graded answers matched the reference within tolerance; needs 2"`.
This is the third rejection on answers. Nothing was changed or resubmitted.
