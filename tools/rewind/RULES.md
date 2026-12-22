# Rewind: rules fixed before the run

Question: going back to before an incident, which shops could be seen relying on the supplier later affected, using only what was published then?
First case: Yotpo, December 2026. These rules were committed before any listed shop was looked up.

## Cut-off

10 December 2026, 00:00 UTC. The earliest notice found is Yotpo's email to its customers of 10 December, as quoted by
[netalico.com](https://netalico.com/blogs/netalico-digest/yotpo-security-incident-december-2026) and [trustnothing.au](https://trustnothing.au/blog/yotpo-december-2026).
Yotpo's own [notice](https://www.yotpo.com/blog/notice-of-security-incident/) was published on 11 December at 22:59 UTC. If an earlier notice turns up, the cut-off moves earlier.

## Evidence

Common Crawl, read by byte range from data.commoncrawl.org under its [terms of use](https://commoncrawl.org/terms-of-use) (last updated 7 March 2024).

| Crawl | Announced | Used |
|---|---|---|
| CC-MAIN-2026-43 | 21 October 2026 | yes |
| CC-MAIN-2026-47 | 23 November 2026 | yes |
| CC-MAIN-2026-51 | 18 December 2026 | no: published after the cut-off |

Only facts are kept: domain, capture time, crawl, host seen and URL. No page is stored.

## Pages read per shop

In each crawl, newest first: the shop's captures (with or without `www`) with status 200, HTML, before the cut-off, from at most the first four index blocks.
The latest home page, then up to three pages with `/product` in the path, then others in index order: five at most. A shop stops at its first detection.

## Detection

The captured page body points at a host under `yotpo.com` other than `www.yotpo.com` (`//host`, also when escaped inside a script).
A link to `yotpo.com` or `www.yotpo.com` alone is noted and does not count. HTTP headers are not read. The code is `run.mjs`.

## Shops

- **Blind list:** 150 domains. Source: Wikidata (CC0), which the selection does not ask about Yotpo: items tied to Australia that are a retailer, retail chain, online shop, department store or supermarket chain, not dissolved, with a website under `.au`; food service, fuel, cinemas, hotels, banks and the like removed by type; ranked by number of Wikipedia language editions; the first 150 after removing the trial domains and their brand variants.
  SHA-256 of the list: `13215d47cd0bbdf26db9b68fbb89a0883822a4aac08b4317307a2e41ab7a7084`
- **Trial list:** 31 domains seen in an earlier trial. Labelled "trial, not blind" and never part of the blind score.
  SHA-256 of the list: `e0746d9a1c34ba309d678674825940e2f4fb3658d09becb2791cf206e9d5af8b`

The names stay private. No shop is named unless a public source confirms it was affected.

## Confirmations

Collected only after the run, the same way for every shop: names reported in public news coverage and incident trackers are matched against both whole lists, whether or not the shop was detected.
For each match: the retailer's own notice first, then ABC News, each with a link and date.

- **Confirmed:** the retailer or ABC News says its customers' data was involved in the Yotpo incident.
- **Stated not affected:** the retailer or ABC News says it was not.
- **Unknown:** anything else. Unknown is never counted as right or wrong.

## Score

Of confirmed shops with at least one page read, how many were detected. Also shown: missed, confirmed with no usable page, and the share of all shops with a usable page where the supplier was seen.
No precision or Brier score unless at least 20 shops are stated not affected.

## Run

Once, on a local machine, one request at a time and at least 0.6 seconds apart. Not in GitHub Actions: its logs and files on a public repository would expose the names.
The first result is saved unchanged and its hash published. A request that fails is retried up to five times; there is no second run.

A supplier's widget on a page shows that the shop used the supplier then. It does not show that the shop was breached, or that any data was taken.
