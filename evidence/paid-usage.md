# Paid calls to our miners, counted from the node (29 December 2026)

The node publishes a block for each epoch, and each block lists every paid call it settled: the payer's wallet, the miner,
the amount and the receipt hash. This counts the calls to our thirty miners from epoch 237, in which we first registered,
to epoch 304, the newest block published when we counted: 20 December 19:42 to 29 December 19:08 UTC. All of it is **test
USDC** on Sepolia, $0.01 a call. No real money changed hands.

## What it shows

- **556 paid calls:** 475 from 11 outside wallets and 81 from our own two. Of ours, 39 are from our paying wallet and 42
  from our second, which pays for Telegraph Cascade's calls. Cascade's calls are our own use, never outside use.
- **Most of Footing's outside calls come from one user: 96%.** Footing had 455 paid calls from 7 outside wallets:
  AdversarialEval 435, Faultline 12, Truvian 3, Knock-on 1, Countersign 1, and two wallets we cannot name, with 2 and 1.
  AdversarialEval's 435 calls carried 48 different requests. Another 43 calls to Footing are our own.
- **Truvian is a partner.** The two projects use and pay for each other's miners, so its 8 calls here are real paid use
  and not use by someone with no tie to us.
- **All five named users are fellow builders.** We restored Telegraph Cascade on 27 December as a community continuation
  and pay for its calls from our second wallet (below). Its list of
  [who built what](https://github.com/ace-coderr/telegraph-cascade#who-built-what) has a miner in it from each of the five.
  So none of the named use should be read as use by people with no tie to us.
- **Payments have gone both ways.** Up to block 304, our second wallet paid AdversarialEval's miners (#7054, #7055) for 30
  calls, Truvian's (#7052, #7065) for 41, Countersign's (#6762, #6596) for 16 and Knock-on's author's (#7040) for 3, from
  block 291 on. Before that our paying wallet had paid Truvian's for 4. Our wallets have paid Kelly's (Faultline) for none.
  All 455 outside calls to Footing were made by block 291.
- **Six outside wallets are unknown.** We do not know who holds them and do not guess. One sent Knowledge the same request
  nine times in epoch 289. One paid for 2 calls to Tx in epoch 301, and one for 3 calls, all the same request, to Almanac
  in epoch 303.
- **Who chose the miner.** Every outside call to Footing, URL and Threat named it. For 18 calls the node chose our miner:
  Knowledge 9, Registry 3 (Truvian), Almanac 3, Tx 2 and Extract 1.
- **What a count does not show:** that anyone relies on a miner, why they called, or that two wallets are two people.

The demo video says 470 outside calls by 28 December. That was the count then; the 5 since are the Tx and Almanac calls.

## Per miner

| Miner | Paid calls | Ours | Outside | Outside wallets | Outside calls by payer |
|---|---|---|---|---|---|
| footing | 498 | 43 | 455 | 7 | AdversarialEval 435, Faultline 12, Truvian 3, unknown 1 2, Knock-on 1, unknown 3 1, Countersign 1 |
| knowledge | 10 | 1 | 9 | 1 | unknown 4 9 |
| almanac | 4 | 1 | 3 | 1 | unknown 6 3 |
| registry | 4 | 1 | 3 | 1 | Truvian 3 |
| tx | 3 | 1 | 2 | 1 | unknown 5 2 |
| extract | 4 | 3 | 1 | 1 | unknown 2 1 |
| threat | 4 | 3 | 1 | 1 | Truvian 1 |
| url | 4 | 3 | 1 | 1 | Truvian 1 |
| classify | 4 | 4 | 0 | 0 | - |
| covenant | 2 | 2 | 0 | 0 | - |
| balance | 1 | 1 | 0 | 0 | - |
| cert | 1 | 1 | 0 | 0 | - |
| citation | 1 | 1 | 0 | 0 | - |
| currency | 1 | 1 | 0 | 0 | - |
| cve | 1 | 1 | 0 | 0 | - |
| forecast | 1 | 1 | 0 | 0 | - |
| gas | 1 | 1 | 0 | 0 | - |
| gridprice | 1 | 1 | 0 | 0 | - |
| hashprice | 1 | 1 | 0 | 0 | - |
| krona | 1 | 1 | 0 | 0 | - |
| mailguard | 1 | 1 | 0 | 0 | - |
| screening | 1 | 1 | 0 | 0 | - |
| sensor | 1 | 1 | 0 | 0 | - |
| sla | 1 | 1 | 0 | 0 | - |
| storm | 1 | 1 | 0 | 0 | - |
| supply | 1 | 1 | 0 | 0 | - |
| travel | 1 | 1 | 0 | 0 | - |
| unemployment | 1 | 1 | 0 | 0 | - |
| weather | 1 | 1 | 0 | 0 | - |

## Per outside payer

| Payer | Paid calls | Miners | Epochs | Blocks dated | Different requests | Miner chosen by the node |
|---|---|---|---|---|---|---|
| AdversarialEval | 435 | footing 435 | 264 to 291 | 2026-12-24 to 2026-12-27 | footing 48 | - |
| Faultline | 12 | footing 12 | 270 to 291 | 2026-12-25 to 2026-12-27 | footing 4 | - |
| unknown 4 | 9 | knowledge 9 | 289 to 289 | 2026-12-27 to 2026-12-27 | knowledge 1 | knowledge 9 |
| Truvian | 8 | footing 3, registry 3, url 1, threat 1 | 265 to 280 | 2026-12-24 to 2026-12-26 | footing 3, registry 2, url 1, threat 1 | registry 3 |
| unknown 6 | 3 | almanac 3 | 303 to 303 | 2026-12-29 to 2026-12-29 | almanac 1 | almanac 3 |
| unknown 1 | 2 | footing 2 | 267 to 271 | 2026-12-24 to 2026-12-25 | footing 1 | - |
| unknown 5 | 2 | tx 2 | 301 to 301 | 2026-12-29 to 2026-12-29 | tx 2 | tx 2 |
| Countersign | 1 | footing 1 | 287 to 287 | 2026-12-27 to 2026-12-27 | footing 1 | - |
| Knock-on | 1 | footing 1 | 272 to 272 | 2026-12-25 to 2026-12-25 | footing 1 | - |
| unknown 2 | 1 | extract 1 | 280 to 280 | 2026-12-26 to 2026-12-26 | extract 1 | extract 1 |
| unknown 3 | 1 | footing 1 | 285 to 285 | 2026-12-26 to 2026-12-27 | footing 1 | - |

## Our own wallets

| Payer | Paid calls | Miners | Epochs | Blocks dated |
|---|---|---|---|---|
| our second wallet | 42 | footing 42 | 293 to 302 | 2026-12-28 to 2026-12-29 |
| our paying wallet | 39 | 29 miners | 248 to 293 | 2026-12-22 to 2026-12-28 |

Our second wallet, `0x29d3ccf7926e49b5ba97a7ddfbaf1d8954884287`, pays for Telegraph Cascade's calls with our Anjoman key. It
is counted as ours from its first call on 27 December. Its calls to our own miners are all to Footing.

We have paid for a test call to 29 of the 30 miners. Filings is the one without: both tries failed and neither was billed.

Our owner wallet, which holds the thirty registrations, paid for no call in these blocks.

## How to repeat the count

With Python 3.9 or later, from a clone of this repository. No key, account or payment is needed.

```
python tools/paid-usage/count.py --to 304 --details
```

Leave out `--to` to count every block published by now. By hand: `https://devnode.telegraphprotocol.com/v1/blocks/304`,
field `body.deliveries`, keeping the entries whose `miner_id` is one of ours (the ids are in
[site/data/status.json](../site/data/status.json)). Our payments to other builders' miners are the deliveries in the same blocks
whose `payer` is one of our two wallets and whose `miner_id` is the number given above.

A wallet is named only where its owner handed us the hash of one of their own calls ([MCP_EVIDENCE.md](../MCP_EVIDENCE.md),
section 15). The script looks up that call, takes the wallet from the node's record, and counts every call from the same
wallet under that name. A call is counted as naming the miner when the node records it as direct, or as routed with the
miner given by the caller.
