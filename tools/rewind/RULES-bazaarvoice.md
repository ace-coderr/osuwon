# Rewind: rules fixed before the second run (Bazaarvoice)

The same question and method as the first case ([RULES.md](RULES.md)), for another supplier: going back to before an incident, which shops could be seen
relying on the supplier later affected, using only what was published then? These rules were committed before any listed shop was looked up.

## Cut-off

24 November 2026, 00:00 UTC. [Bazaarvoice's notice](https://www.bazaarvoice.com/press/cybersecurity-incident-nov-2026) says it became aware of the activity on
24 November and first told its clients on 25 November. The earliest public notice found is from the German retailer dm on 29 November, as reported by
[SC Media](https://www.scworld.com/brief/german-retailer-dm-reports-data-breach-at-third-party-service-provider-bazaarvoice). The cut-off is set at the day of
detection, so it comes before any notice the company or a shop could have published. No public notice or claim naming Bazaarvoice before that day was found.

## Evidence

Common Crawl, read by byte range from data.commoncrawl.org under its [terms of use](https://commoncrawl.org/terms-of-use).

| Crawl | Announced | Used |
|---|---|---|
| CC-MAIN-2026-43 | 21 October 2026 | yes |
| CC-MAIN-2026-47 | 23 November 2026 | yes |
| CC-MAIN-2026-51 | 18 December 2026 | no: published after the cut-off |

Only facts are kept: domain, capture time, crawl, host seen and URL. No page is stored.

## Pages read per shop

As in the first case: in each crawl, newest first, the shop's captures (with or without `www`) with status 200, HTML, before the cut-off, from at most the first
four index blocks. The latest home page, then up to three pages with `/product` in the path, then others in index order: five at most. A shop stops at its first detection.

## Detection

The captured page body points at a host under `bazaarvoice.com` other than `www.bazaarvoice.com` (`//host`, also when escaped inside a script).
A link to `bazaarvoice.com` or `www.bazaarvoice.com` alone is noted and does not count. HTTP headers are not read. The code is `run.mjs`.

## Shops

- **Blind list:** 300 Australian and New Zealand retail domains. Source: Wikidata (CC0), asked for retailers and nothing about Bazaarvoice: items tied to Australia or
  New Zealand that are a retailer, retail chain, online shop, department store or supermarket chain, not dissolved, with a website under `.au` or `.nz`; food
  service, fuel, cinemas, hotels, banks and the like removed by type; ranked by number of Wikipedia language editions; the first 300 of 421 after removing the trial
  domains and their brand variants. Some shops on it were also on the first case's list; no page was kept from that run.
  SHA-256 of the list: `d3d173fa12783b9dca10976b7b34dfcce2105f48071b2a90bcdb74227bfd9c83`
- **Trial list:** 9 domains already looked at or read about beside Bazaarvoice before these rules were written. Labelled "trial, not blind" and never part of the
  blind score.
  SHA-256 of the list: `a478f6c623644621d2ad5e6a4a87220954309fd25570be02769909bc6044908e`

The names stay private. No shop is named unless a public source confirms it was affected.

## Confirmations

Collected only after the run and after the first result is saved: names reported as affected by this incident are matched against both whole lists, whether or not
the shop was detected. For each match: the retailer's own notice first, then ABC News, each with a link and date.

- **Confirmed:** the retailer or ABC News says its customers' data was involved in the Bazaarvoice incident.
- **Stated not affected:** the retailer or ABC News says it was not.
- **Unknown:** anything else. Unknown is never counted as right or wrong.

## Score

Of confirmed shops with at least one page read, how many were detected. Also shown: missed, confirmed with no usable page, and the share of all shops with a usable
page where the supplier was seen. No precision or Brier score unless at least 20 shops are stated not affected.

## Run

Once, on a local machine, one request at a time and at least 0.6 seconds apart. The first result is saved unchanged and its hash published. A request that fails is
retried up to five times; there is no second run.

A supplier's widget on a page shows that the shop used the supplier then. It does not show that the shop was breached, or that any data was taken.

## First result

The run finished on 23 December 2026 at 10:01 UTC. SHA-256 of the saved first result, committed before any confirmation was looked for:
`05a3c27799e7a44633706faaa2e6bbaa3a84103a07699dd53fa41dd3f586b0aa`

## The miss, looked at afterwards

One confirmed shop on the blind list, Noel Leeming, was not found. Common Crawl held 26 captures of its pages before the cut-off (10 in CC-MAIN-2026-47, 16 in CC-MAIN-2026-43): category and other pages, and no product page. The ten read were read again, the same captures, and none mentions Bazaarvoice or carries its markup; all load a tag manager, and what a tag manager adds in a browser is not in a saved page. Neither the rule nor the score was changed.
