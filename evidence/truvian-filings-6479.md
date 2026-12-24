# Truvian Filings (miner #6479) and Woolworths' notice of 14 December 2026

23 December 2026. A record of what was done, in order; the call was made at the end of the day.

**At first the paid MCP call was not made.** The Telegraph MCP server did not start in that session (connection timeout), so
nothing was paid and nothing was claimed as a second source.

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

**The paid call, 21:12 UTC.** Made once through the MCP, $0.01, and it succeeded: see section 12 of
[MCP_EVIDENCE.md](../MCP_EVIDENCE.md). The case now cites it for the title and date of the 14 December notice, credited to
MrNetwork. Of the four announcements listed for that day, only this one is about the cyber incidents.

**Title compared, 24 December.** Our saved copy of the filing is headed "Woolworths Group provides further update on
criminal cyber incidents". The listing's title is the same words without "Woolworths Group provides". So the two agree on
subject and date, but not word for word.

**Title closed, 24 December.** Market Index lists the notice of 14 December 2026, 9:17am, as "Further update on criminal
cyber incidents": word for word what the miner returned. That was read by hand; the site refuses automated requests, so we
did not re-read it. The difference above is between the filing's own heading and the title it is listed under.

**Cite the date with the title.** The next notice, of 16 December 2026, is listed under the same title. A title alone does
not say which of the two is meant.
