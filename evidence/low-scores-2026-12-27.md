# Low scores, 27 December 2026

No paid calls. Each miner was asked ten questions of our own (tools/unseen-g, committed in 75d5566 before the first run), and so were the two best miners on its Intent that still answered. No rival's answer text is kept here.

| Miner | What we found | What changed |
|---|---|---|
| Footing, DNS records (0 in epoch 287) | Every call from the node around 07:07 UTC got a 200, and none from 26 December 12:00 got a 400. DS, DNSKEY and HTTPS are not record types the Intent allows, so their refusal cannot be the cause. The cause is not known: we keep no question text. | The common record types the resolver supports, and IPv6 reverse names, are answered for direct callers. |
| Supply (0) | Our figures matched. Slow: median 3.3 s and worst 6.4 s over ten tokens, where the rivals took under 1 s. PEPE was refused, and asked for "ETH" we wanted a contract address, though ether has none. | A silent provider is given up on sooner: median 1.7 s, worst 4.2 s over sixteen tokens. PEPE and stETH are listed. A chain's own coin is said to have no contract. |
| Balance (0) | Values agreed with both rivals and no field was missing. Two answers took near 3 s. Bitcoin is refused. | Only the shared provider timing. |
| Classify (0.14) | Ten of ten categories were the ones expected. 2.3 to 3.5 s. The node was never refused. | Nothing: no fault found. |
| Threat (0 on 24 December) | Ten of ten verdicts were right, in 0.3 to 1.7 s. The node got one 504 from us on 24 December at 08:29:56 UTC. | Nothing now: the 4.5 s limit on lookups, live since 27 December 00:10 UTC, covers that fault. |

Ten questions cannot show why an epoch scored what it did: the node's questions and grading are not published to us.
