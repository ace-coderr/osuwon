# Gas and Transaction: the shared provider change, 27 December 2026

No paid calls. Ten questions each (tools/unseen-h, committed before the first run), asked of the versions live before and after the deploy. A request now gets 1 s on its first try, not 5 s. Both miners' registered miner.yaml files are unchanged; the copies the node holds match the repository.

| | Calls | Median | Mean | Worst | Wrong | Not cross-checked |
|---|---|---|---|---|---|---|
| Gas before | 30 | 0.3 s | 1.28 s | 6.6 s | 0 | 2 |
| Gas after | 30 | 0.3 s | 0.80 s | 4.6 s | 0 | 2 |
| Transaction before | 10 | 0.4 s | 0.72 s | 3.3 s | 1 | 2 |
| Transaction after the change | 10 | 0.3 s | 0.37 s | 0.7 s | 1 | 2 |
| Transaction after two fixes | 10 | 0.4 s | 0.89 s | 4.8 s | 0 | 3 |

Old transactions were compared in both orders, since whichever version ran second did better: over 31 lookups each way the two timings came out about level, so the change was kept.

The one wrong answer in both earlier rows was a Polygon transaction with 505 logs: its receipt is 322 KB and replies over 200 KB were refused, so we answered 502. A receipt of up to 2 MB is now read. Some provider machines also say at once that there is no such old transaction; each is now asked a second time. On 20 old transactions the two providers then agreed on 19, from 17.

Still so: PublicNode refuses receipts on Arbitrum and OP Mainnet without a paid token, so transactions there are read from one provider and the answer says so. On BNB Smart Chain, Pocket Network's machines give 0.05 or 0.1 gwei, so some gas answers say the two disagree.
