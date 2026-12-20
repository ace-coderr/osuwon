# New-Intent route (2026-12-20). Nothing was submitted.

Sources: `telegraph-contracts` at `67761a0` (`LibIntentProposalOps.sol`, `LibIntentCatalog.sol`, `IntentCatalogFacet.sol`), the [Intents docs](https://anjoman.ai/docs/using/intents), on-chain reads, and event logs from Blockscout.

## Two ways in

| | `proposeIntent` | `registerIntent` |
|---|---|---|
| Signature | `proposeIntent(string intent, string description, Spec spec)` | same arguments, returns the id |
| Approval | admin calls `approveIntent` (may edit) or `rejectIntent` | none |
| Bond | $1 test USDC (`intentProposalParams()` = 1000000, not kept on reject); released on approve, reject or `withdrawProposal` | $1 test USDC (`registerIntentUsd()` = 1000000), held while the intent exists |
| Undo | withdraw while pending | `retireIntent` within 7 days |
| Extra rule | name not already an intent | also refused if the same question (keys, template, format) exists |

Released bonds are withdrawable with `withdrawMinerBond()` after 2 days.

**Both require the name to extend a registered prefix.** `getPrefixes()` returns 134 prefixes and none is for tariff, duty or landed cost. New prefixes are admin-only. So `TARIFF_DUTY_LOOKUP_*` and `LANDED_COST_ESTIMATE_*` **would revert today** ("no registered prefix"). Choose one:

- ask the admin (community channel) for new prefixes, or
- use an existing judgment prefix, for example `FINANCIAL_DATA_TARIFF_DUTY`. A judgment prefix takes no spec, so there is no exact-value checking.

## Spec format

`(uint8 comparatorCode, uint32 toleranceBps, uint64 scale, string[] questionKeys, string questionTemplate, string label, string fusion, string responseFormat, string truthParams)`

- Comparator: 0 exact, 1 absolute difference, 2 relative difference, 3 pass/fail. Codes 1 and 2 need tolerance > 0.
- Judgment intents take **no** spec (empty strings, empty keys, scale 0). Deterministic ones need scale > 0, keys and a template. Hybrid also needs `fusion`.
- The description is required. The router classifies questions against it, so give an example and say what it is not.

## Real examples

- **Current diamond:** no `IntentProposed`, `IntentProposalResolved` or `IntentCreated` events found.
- **Retired diamond** `0x3624EB012B5E998BB57B6bE6C9Cfc9c4bc5eb99b`: test proposals on 2026-10-28 (approve, reject and withdraw all exercised), and five on 2026-11-14 with no resolution event, none of them in today's catalogue: `WEATHER_CHECK_SOIL_MOISTURE`, `WEATHER_CHECK_SOIL_TEMPERATURE`, `WEATHER_FORECAST_GROWING_DEGREE_DAYS`, `SATELLITE_IMAGERY_ANALYSIS_CROP_HEALTH`, [`FINANCIAL_DATA_COMMODITY_SPOT`](https://sepolia.etherscan.io/tx/0x499f68bc6486ee2e544ea24fe0ad055b999ea7b8a4ce8e6078539dbee985e3b0).

## Draft 1: TARIFF_DUTY_LOOKUP (deterministic, needs a new prefix)

Name: `TARIFF_DUTY_LOOKUP_UK` (one intent per tariff, because each has its own keys and source).

Description:
> Query names a UK commodity code and asks for the third-country (MFN) import duty rate as a percentage. Example: "What is the UK third-country duty for commodity 8471300000?" → TARIFF_DUTY_LOOKUP_UK. Not: classifying a product into a code. Not: preferential, anti-dumping or VAT rates. Not: a total landed cost.

Spec:

```json
{
  "comparatorCode": 0,
  "toleranceBps": 0,
  "scale": 10000,
  "questionKeys": ["8471300000", "6109100010", "8703231000"],
  "questionTemplate": "What is the UK third-country import duty rate, in percent, for commodity code {key}?",
  "label": "TARIFF_DUTY_LOOKUP_UK third-country duty",
  "fusion": "",
  "responseFormat": "{\"fields\":[{\"name\":\"rate_pct\",\"description\":\"UK third-country ad valorem duty rate for commodity {key}, in percent\",\"type\":\"number\",\"unit\":\"percent\",\"range\":[0,1000],\"scored\":true}]}",
  "truthParams": "{}"
}
```

Only the first code has been checked against the source. Check the others, and pick codes with plain percentage duties, before any submission. A US version (`TARIFF_DUTY_LOOKUP_US`, HTS codes) would be a second intent.

To be ranked, a deterministic intent needs **truth sources from 3 different contributors** in the evaluation pool; one person cannot activate it alone. Candidate sources: the UK Trade Tariff API (OGL v3) and the USITC HTS search API.

## Draft 2: LANDED_COST_ESTIMATE (judgment, needs a new prefix; no on-chain spec)

Name: `LANDED_COST_ESTIMATE_GENERAL`.

Description:
> Query gives goods, their value, freight, insurance, origin and destination, and asks for the total landed import cost with each charge itemised. Example: "Landed cost of $10,000 FOB laptops shipped by sea to the US with $800 freight and $50 insurance" → LANDED_COST_ESTIMATE_GENERAL. Not: only the duty rate for a code. Not: a carrier's shipping quote. Not: currency conversion.

Suggested miner request and answer (lives in the miner YAML, not on chain):

```json
{
  "request": {
    "hs_code": "string, optional",
    "goods_description": "string",
    "origin_country": "ISO 3166-1 alpha-2",
    "destination_country": "ISO 3166-1 alpha-2",
    "goods_value": "number",
    "currency": "ISO 4217",
    "incoterm": "FOB | CIF | EXW",
    "freight": "number",
    "insurance": "number",
    "transport_mode": "sea | air | road | rail"
  },
  "answer": {
    "lines": [{"name": "string", "basis": "string", "rate": "number or null", "amount": "number", "source_url": "string"}],
    "total": "number",
    "currency": "string",
    "rate_date": "date",
    "assumptions": ["string"],
    "not_included": ["string"]
  }
}
```

## Is it worth it for the hackathon?

**No.** The rules count contributions to *supported canonical Intents*, approval (or a new prefix) is outside our control, and the docs say bounties use only existing Intents. The same service can be offered today as a Miner on an existing Intent.
