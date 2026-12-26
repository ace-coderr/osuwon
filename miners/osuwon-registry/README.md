# Osuwon Registry

Looks a company up in GLEIF’s identifier records: legal name, LEI, register number, jurisdiction, address and whether it is active.

- **Intent:** `CORPORATE_REGISTRY_LOOKUP_GENERAL`
- **Telegraph registration:** 7088, live, approved 24 December after passing 3 of 3 graded questions (node read on 26 December 2026; [current record](https://devnode.telegraphprotocol.com/api/miners/7088))
- **Live endpoint:** `https://osuwon-registry.ace-won.workers.dev/registry`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/registry/

## Try it

```bash
curl -s "https://osuwon-registry.ace-won.workers.dev/registry?company=Tesco%20PLC&jurisdiction=United%20Kingdom"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "legal_name": "TESCO PLC",
  "registration_id": "2138002P5RNKC5W2JZ46",
  "registry_number": "00445790",
  "active": true,
  "jurisdiction": "GB",
  "reason": "TESCO PLC is active. LEI 2138002P5RNKC5W2JZ46, register number 00445790, jurisdiction GB."
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it refuses

```bash
curl -s "https://osuwon-registry.ace-won.workers.dev/registry"
```

`HTTP 400` `{"error": {"code": "invalid_input", "message": "company is required", "retryable": false}}`

## What it adds to the Intent

Many miners here also read GLEIF, and some add national registers. This one refuses to choose between live companies of one name, lists similar names without picking, and says that absence from GLEIF does not mean a company does not exist. It is alternative supply.

## Sources and licences

- GLEIF LEI records API: CC0 1.0

No language model.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Only organisations that hold a Legal Entity Identifier. Not being there does not mean a company does not exist.
- An index of identifiers, not the company register: no directors or owners.
- A similar name is only listed, and two live companies of one name are not chosen between.
- A lapsed record may be out of date.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-registry/test/*.test.ts
```

11 of 11 tests passed on 26 December 2026. They run without any account or network key.

- [new-miners-24dec.md](../../evidence/new-miners-24dec.md): cases committed first, first scores and fixes
- [MCP_EVIDENCE.md](../../MCP_EVIDENCE.md): our paid calls through Telegraph, with receipts

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-registry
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
