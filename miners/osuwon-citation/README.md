# Osuwon Citation

Finds papers on a topic or by title, or looks up a DOI or arXiv id, with titles and DOIs exactly as the sources give them, and marks retractions.

- **Intent:** `ACADEMIC_SEARCH_GENERAL`
- **Telegraph registration:** 7118, live, approved 24 December after passing 5 of 5 graded questions (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/7118))
- **Live endpoint:** `https://osuwon-citation.ace-won.workers.dev/citation`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/citation/

## Try it

```bash
curl -s "https://osuwon-citation.ace-won.workers.dev/citation?query=10.1016%2FS0140-6736%2897%2911096-0"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "RETRACTED: Ileal-lymphoid-nodular hyperplasia, non-specific colitis, and pervasive developmental disorder in children (AJ Wakefield et al., 1998, The Lancet), doi:10.1016/s0140-6736(97)11096-0 [RETRACTED]. It is RETRACTED (notice doi:10.1016/s0140-6736(10)60175-4).",
  "dois": [
    "10.1016/s0140-6736(97)11096-0"
  ]
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-citation.ace-won.workers.dev/citation"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "query is required", "retryable": false}}`

## What it adds to the Intent

Many miners here read Crossref, and a few also mention retractions. This one states a retraction in the answer itself, gives titles and DOIs exactly as the sources do, and lists an original ahead of later re-registrations of it.

## Sources and licences

- Crossref REST API, with Retraction Watch notices: Bibliographic facts, free to reuse
- arXiv API: Metadata CC0 1.0. Thank you to arXiv for use of its open access interoperability.
- DataCite REST API: CC0 1.0
- doi.org resolver: Public DOI resolution

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- A new topic search can take 5 to 10 seconds; a lookup about one.
- Relevance is judged by the words of the title; no paper is read.
- Only works with a DOI in Crossref, or on arXiv. “Not marked retracted” is not “sound”.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-citation/test/*.test.ts
```

16 of 16 tests passed on 26 December 2026. They run without any account or network key.

- [new-miners-24dec.md](../../evidence/new-miners-24dec.md): cases committed first, first scores and fixes
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-citation
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner. `index.ts` takes the request; the work is in `logic.ts`
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file registered with Telegraph. The node holds its hash, so it is not edited
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all thirteen

All thirteen miners: [the repository](../../README.md).
