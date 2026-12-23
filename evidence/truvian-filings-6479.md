# Truvian Filings (miner #6479) and Woolworths' notice of 14 December 2026

23 December 2026. A record of what was and was not done.

**The paid MCP call was not made.** The Telegraph MCP server did not start in that session (connection timeout), so nothing
was paid and nothing is claimed as a second source. The Woolworths case cites only the filing we read.

**Checked before any call.** `entity` and `period` are required; `question` and `query` are optional. The registered YAML
describes SEC EDGAR and UK Companies House filings only.

**A free request to the miner's public address** (not through the node, no payment): `entity=Woolworths Group`,
`period=2026-12-01 to 2026-12-20`. It answered with ASX announcements, which the registered YAML does not describe. Among
them, dated 14 December 2026: "Further update on criminal cyber incidents", marked price-sensitive. That matches the date of
the filing we cite. It is a title in a list: it does not confirm the quoted sales figure. The service names asx.com.au as
where it read this.

**Later the same day, about 21:08 UTC.** The server had been timing out because it took 14 to 16 seconds to start through
`npx`, against a limit of 30. It now starts from an installed copy of the same version (2.4.3) in 3 to 5 seconds. The
running session still held the failed start, so the call had still not been made and nothing had been paid.
