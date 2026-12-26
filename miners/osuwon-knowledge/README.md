# Osuwon Knowledge

Answers questions about Telegraph from its public documentation: a short quotation and a link to the section.

- **Intent:** `TELEGRAPH_KNOWLEDGE_GENERAL`
- **Telegraph registration:** not registered yet
- **Live endpoint:** `https://osuwon-knowledge.ace-won.workers.dev/knowledge`, GET, no key and no account
- **Status page:** https://ace-coderr.github.io/osuwon/miners/knowledge/

## Try it

```bash
curl -s "https://osuwon-knowledge.ace-won.workers.dev/knowledge?question=How+do+I+register+a+miner+on+Telegraph"
```

The answer it gave on 26 December 2026, trimmed:

```json
{
  "answer": "“Registration is permissionless: anyone can register a miner. Once registered, Telegraph nodes automatically detect your YAML, validate it, and add you to the routing pool.” (Telegraph documentation, Registering as a Miner) https://anjoman.ai/docs/miners/miner-registration",
  "knowledge_topic": "telegraph",
  "brief": "Registration is permissionless: anyone can register a miner.",
  "found": true,
  "page": "Registering as a Miner",
  "section": null
}
```

The full answer also carries `sources`, `method`, `limits`, `generated_at` and a `sha256` of the answer.

## When it gives no figure

```bash
curl -s "https://osuwon-knowledge.ace-won.workers.dev/knowledge?question=How+many+employees+does+Telegraph+have"
```

Answers `HTTP 200` saying the documentation does not say, with `found: false`. A question that is not about Telegraph gets `knowledge_topic: "general"` and no answer.

## What it adds to the Intent

Other miners serve this Intent; we did not call them. This one uses no language model, so it cannot add anything the documentation does not contain. The price is that it only quotes: it does not combine or explain.

## Sources and licences

- [Telegraph's documentation](https://anjoman.ai/docs), read as Markdown from [its public source](https://github.com/telegraphprotocol/telegraph-docs). No licence is stated, so one short passage is quoted per answer, with a link

No language model. Nothing is written to Workers KV.
Details: [LICENSES.md](../../LICENSES.md). Our own code is [MIT](../../LICENSE).

## Limits

- Finds passages by shared words, not by meaning: it can quote a passage near the point and miss a better one. Read the linked page.
- Says "does not say" sometimes when the documentation does say it in other words.
- English only.
- Nothing from live pages, social media or the chain, so nothing about current miners or rankings.

## Tests and records

From the repository root, with Node 24 or later:

```bash
npm ci
node --test miners/osuwon-knowledge/test/*.test.ts
```

3 of 3 tests passed on 26 December 2026. They run without any account or network key.

- Scoring on cases committed before the code: first run 17 of 20; the same cases after fixes 19 of 20 (the miss is a correct passage that lacks the words our check expected); 12 new cases 9 of 12, then 12 of 12 after fixes. The cases check that the quoted words are in the cited page. There is no independent comparison. Results: [evidence/b3](../../evidence/b3.md)
- [Cases](../../tools/unseen-f/) and [the scorer](../../tools/unseen-f/run.mjs)

## Run your own copy

No account is needed. From the repository root, after `npm ci`:

```bash
cd miners/osuwon-knowledge
npx wrangler dev                         # runs the tests first, then serves http://localhost:8787
```

## Where the code is

- [src/](src): the miner
- [test/](test): its tests
- [SPEC.md](SPEC.md): method, answer fields and limits
- [miner.yaml](miner.yaml): the file to register with Telegraph
- [wrangler.toml](wrangler.toml): deployment settings
- [packages/core](../../packages/core): request handling, answer hashing and limits, shared by all miners

All miners: [the repository](../../README.md).
