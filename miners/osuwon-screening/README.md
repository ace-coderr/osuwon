# Osuwon Screening

Checks a name against the OFAC SDN and Consolidated lists and the UK Sanctions List, and keeps exact matches apart from similar names.

- **Intent:** `SANCTIONS_SCREENING_MATCH_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-screening.ace-won.workers.dev/screen`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/screening/

## Try it

```bash
curl -s "https://osuwon-screening.ace-won.workers.dev/screen?name=Banco%20Nacional%20de%20Cuba"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "Yes, the name \"Banco Nacional de Cuba\" matches a sanctions list entry exactly: BANCO NACIONAL DE CUBA (OFAC SDN entry 306, CUBA); it appears on OFAC SDN. A name match is not proof of the same person or company: check the entry's identifiers.",
  "name": "Banco Nacional de Cuba",
  "matched": true,
  "matches": [
    {
      "name": "BANCO NACIONAL DE CUBA",
      "list": "OFAC SDN",
      "entry": "306",
      "list_date": "2026-12-18",
      "match": "exact",
      "score": 1,
      "why": "the listed name",
      "type": "entity",
      "programme": "CUBA"
    },
    {
      "name": "BANCO NACIONAL",
      "list": "OFAC SDN",
      "entry": "26549",
      "list_date": "2026-12-18",
      "match": "possible",
      "score": 0.53,
      "why": "the name asked has more words",
      "type": "entity",
      "programme": "NICARAGUA"
    }
  ],
  "match_score": 1
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-screening.ace-won.workers.dev/screen?name=John%20Smith"
```

Answers `matched: false` and lists any similar names as possible. A similar name is never called a match, and no one is called sanctioned on one.

## What it adds to the Intent

Several miners here screen more lists than this one, including the UN and EU lists. This one gives each entry its list, number and list date and keeps similar names apart from matches. It is alternative supply.

## Sources and licences

- US Treasury OFAC, SDN and Consolidated (non-SDN) lists with their alias files
- UK Sanctions List (FCDO). Contains public sector information licensed under the Open Government Licence v3.0.

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- The UN Security Council list is not read: its site allows personal, non-commercial use only. UN designations that the UK applies appear on the UK list.
- The EU list is not read.
- A name match is not proof of identity, and no match is not clearance.
- Lists are refreshed twice a day; each entry carries its list's date.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-screening/test/*.test.ts
```

7 of 7 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first score 18 of 20 (sc01–sc20), 10 of 12 on new cases, then 7 of 8 on a third set. Results: [evidence/b1](../../evidence/b1/)
- [Cases](../../tools/unseen-d/screening.json) and [the scorer](../../tools/unseen-d/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-screening
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

The lists are read from a Workers KV namespace; `node tools/screening/build.mjs --out lists.json` downloads and indexes them.

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
