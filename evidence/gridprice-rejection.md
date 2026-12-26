# Grid Price rejected (registration 7300, 26 December 2026)

The node's words, decided at 22:56 UTC: "answered 4 of 4; 1 of 4 graded answers scored at least halfway from the
known-bad to the known-good answer; needs 3. This will NOT be retried: fix the miner and re-submit the registration with
updateMiner()."

## What is known
- Every request from the node was answered with HTTP 200 (our request log, 22:53 to 22:56 UTC).
- The log keeps no question, and the node does not publish its graded questions. **The cause is not established.**

## Possible causes, none shown
- A time written without an offset is read as Pacific, the market's own. A checker reading it as UTC would expect another hour.
- A question naming only "CAISO" or "California" gets the three hub prices and no single figure.

## Changed since
Two forms of input that returned no price now do: a hub or load area id without its ending (`TH_NP15`, `DLAP_PGAE`) and a
compact time (`20261220T1800Z`). Neither is shown to have been asked. `miner.yaml` is unchanged and nothing has been
resubmitted.
