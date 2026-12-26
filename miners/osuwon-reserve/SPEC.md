# osuwon-reserve

Intent `ASSET_RESERVE_ATTESTATION_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `asset` | string, required | The tokenized asset: its symbol, name or contract address. |
| `block` | string, optional | An Ethereum block number to read at; the latest when left out. |

## Answer
`answer`, then the Intent's fields `attested_reserve`, `asset`, `block`, `source`; and `attested_reserve_units`, `unit`, `asset_name`, `issuer`, `attested_from`, `block_number`, `contract`, `round_id`, `updated_at`, `age_hours`, `token_supply_ethereum`, `agree`, `attestation_not_audit`.

## Method
The asset is matched by symbol, name, custodian, token address or feed address against 22 feeds. latestRoundData() and decimals() are read at one block from two providers and compared. attested_reserve is the figure in millionths of the reserve's unit (BTC, ETH, USD, or the feed's own count for KAU, KAG and two others). Where the token's contract on Ethereum is known and answers with its symbol, its totalSupply() at the same block is shown with the ratio.

## Limits
40 requests a minute. 2 KB a request. No language model. An attestation by the parties named, not an audit; nothing is checked against banks, vaults or wallets. Only assets with a feed on Chainlink's Ethereum list of 26 December 2026 get a figure. The supply shown is Ethereum's alone, so it does not prove the reserve covers every chain. A feed can be hours or days old; the answer gives the time. Public nodes keep only recent blocks for some reads.
