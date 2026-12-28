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

## Changed on 27 December
- A time written with no offset is now read as UTC, and the answer says so; Pacific only when the question says Pacific,
  PT, PST or PDT. The two lines of `miner.yaml` that said Pacific now say UTC, so its hash changed, from
  `209aed16…` to `4e1969c62c5398b8615dfea7ff0d7b07dd35a938aef795a074fc4e9660bd2d03`.
- A question naming only CAISO or California now gets the SP15 hub's figure, named as such.
- 30 node and hour pairs, daylight saving changes among them, gave the same figure, hour and count of hours as CAISO's
  OASIS asked directly.

## Accepted on 28 December

The miner was resubmitted with the new `miner.yaml` (hash `4e1969c6…`). At 02:05 UTC on 28 December the node approved it:
3 graded questions asked and answered, 2 passed, 2 needed
([node record](https://devnode.telegraphprotocol.com/api/miners/7300/validation)). The node does not publish its questions,
so **we cannot show which change, if any, made the difference**. The changes above are what is different from the rejected
registration.

