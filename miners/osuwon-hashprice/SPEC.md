# osuwon-hashprice

Intent `MINING_HASHPRICE_VERIFY_GENERAL`.

## Request
| Field | Type | Meaning |
|---|---|---|
| `block_height` | integer, required | Bitcoin block height, from 0. |

## Answer
`answer`, then the Intent's fields `hashprice_sats_per_ph_day`, `block_height`, `hashrate_eh_s`, `hashprice_usd_per_ph_day`; and `difficulty`, `reward_sats`, `subsidy_sats`, `fees_sats`, `hashprice_sats_subsidy_only`, `block_hash`, `block_time`, `agree`.

## Method
hashprice (sats per PH/s per day) = (subsidy + fees of that block, in sats) × 144 ÷ (difficulty × 2^32 ÷ 600 ÷ 10^15). The reward is taken from mempool.space and checked against the sum of the coinbase outputs from Blockstream. The height may be written in words (`height 880000`, `the 880000th block`, `genesis block`); a year on its own is not taken for a height.

## Limits
40 requests a minute. 2 KB a request. No language model. One block's fees, which vary a great deal; sites that average over a day give other figures. Expected earning at that difficulty, not what a miner was paid. No US dollar figure. No independent published hashprice per block was found to compare with; the checks recompute it from Blockstream's figures.
