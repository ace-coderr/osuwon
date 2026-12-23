# Workers KV usage (23 December 2026)

The free plan allows 1,000 writes a day for the whole account. Alert emails said 50% had been used.

**Which operation and why.** Writes. Most of them are not from this project: another Worker on the same account runs every minute and, by its own code, writes about 624 times a day (a status copy every 3 minutes, 480, and a heartbeat every 10 minutes, 144). That is 62% of the allowance on its own.

The times of the alerts agree. 624 writes a day reaches 500 at about 19:15 UTC, and the alerts of 17, 18 and 19 December, before this project's lists existed, came at 19:22 to 19:26. Since this project began they have come earlier, between 17:06 and 18:50. Cloudflare's usage page itself was not read: it needs a dashboard sign-in.

**This project.** The scheduled job already wrote a list only when it had changed. It now also:

- rewrites the record of when the lists were fetched only when a list it covers changed, or after 6 hours (it was rewritten in both namespaces on every run);
- replaces the Tor exit list at most every 3 hours;
- logs how many writes it made (the first run after the change: 3).

GitHub starts the hourly job far less often than hourly (3 or 4 scheduled runs on 22 and 23 December), so this project's writes are estimated at well under 5% of the allowance, not counting one write for each CVE looked up for the first time.

**Reads.** Threat and URL now hold the lists and their record in memory for 10 minutes, and go on using the held copy if KV does not answer. A freshly started URL Worker that cannot read KV still reports a link its other checks flag, and answers a retryable 503 instead of calling any link safe.

**Not yet under 30%.** That needs the other Worker to write less often (every 10 minutes for the status and every 30 for the heartbeat would be about 192 a day). It is a separate project and was not changed.
