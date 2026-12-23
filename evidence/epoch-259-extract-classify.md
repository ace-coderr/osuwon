# Extract and Classify in epoch 259 (23 December 2026)

Read on 23 December from the node's miner list and from our own call records (table `calls`), 15:30 to 18:30 UTC.

| | Extract | Classify |
|---|---|---|
| Score and rank | 0, 7th of 20 (6 scored above 0) | 0.0993, 3rd of 18 (5 above 0, 13 at 0) |
| Scored at | 17:56:56 | 17:11:10 |
| Requests from the node's address | one: `POST /extract` at 17:36:13 | one: `POST /classify` at 16:56:11 |
| Status | 200 | 200 |
| Errors or refusals | none recorded | none recorded |

- **Budget:** 780.7 of 10,000 neurons counted for the day (read after both requests), so neither our limits nor the backup provider came into it. The backup is used only when the day's allowance is used up.
- **Model failure:** Classify answers with an error when its model fails, so its 200 means a model answered. Extract answers 200 even then, with the fields rules can read and a note saying so.
- **Not recorded:** the request and the answer (by design), the model used, the response time, and whether an answer was empty. Cloudflare's Workers logs would show warnings and times; reading them needs a dashboard sign-in, which was not done.

No fault was found in what can be read, so nothing was changed. Why the scores are what they are is not known.
