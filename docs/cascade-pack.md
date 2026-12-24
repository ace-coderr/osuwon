# Cascade case pack

Three incidents, each claim with its source and the date it can be replayed from, for any app builder to use. Checked against the sources on 2026-12-24. Built by `tools/cascade/build-pack.mjs`; do not edit by hand.

Raw JSON: https://raw.githubusercontent.com/ace-coderr/osuwon/main/docs/cascade-pack.json

71 records and 5 incident statements. Records: 6 link, 4 no report, 3 report, 17 evidence, 29 confirmation, 12 miss.

## Using it

- Each record has `id`, `incident`, `order`, `organisation`, `relation`, `claim`, `claim_type`, `published`, `source_url` and `checked`.
- **Order.** Links away from the organisation the incident happened to: 1 is direct. No record of order 2 or 3 is held for these incidents.
- **Claim type.** fact: the source states it. estimate: the source gives an approximate or forecast figure. unknown: no source says.
- **Replay.** For a date D, use only records and incident statements with published <= D. Incident names, cut-offs, labels and scores are written with hindsight; do not feed them into a replay. `published` is the day the claim can be replayed from: the latest publication or update date seen on the source.
- A shop's archived page shows it used the supplier when the page was saved, not that it was breached. The shop lists hold only shops confirmed afterwards, so this pack cannot be used to score a detector.

## Woolworths, December 2026

Not blind: the links were collected after the attack, from documents published before it.

Woolworths' own figure is for **sales** (an estimate): Woolworths Group said its sales from the second incident on 8 December to 13 December were lower by about $180 million, about $140 million of it in Australian Food. [Announcement](https://announcements.asx.com.au/asxpdf/20261214/pdf/077t1md67r9rgq.pdf), 2026-12-14.

Its [notice of 2026-12-16](https://www.marketindex.com.au/asx/wow/announcements/further-update-on-criminal-cyber-incidents-2A1717344) gives no sales or earnings figure. It says:

- Woolworths Group said the attack forced its websites and apps offline and disrupted how it picks, transports and stocks products in Australia and New Zealand.
- Woolworths Group said on 16 December that all its stores were open and receiving regular deliveries, but many had gaps in supply.
- Woolworths Group said its online services would not be restored until the new year.
- Woolworths Group said credit card information was not accessed.

| Organisation | Link | Document before the attack | Reported afterwards |
|---|---|---|---|
| RELEX Solutions | sells to Woolworths Group | [2025-04-14](https://www.relexsolutions.com/news/relex-chosen-by-woolworths-group-to-modernise-replenishment-platform/) | effect unknown |
| Pine Labs | sells to Woolworths Group | [2026-09-29](https://www.pinelabs.com/media-analyst/pine-labs-extends-five-year-technology-partnership-with-woolworths-group) | effect unknown |
| KNAPP | sells to Woolworths Group | [2025-06-24](https://www.knapp.com/en/newsroom/press/woolworths-and-knapp-set-a-new-benchmark-in-e-grocery-fulfillment/) | effect unknown |
| Inghams | sells to Woolworths Group | [2025-08-22](https://inghams.com.au/wp-content/uploads/2026/09/2025-Inghams-Annual-Report-For-website-v2.pdf) | earnings: [2026-12-15](https://announcements.asx.com.au/asxpdf/20261215/pdf/077vcyp89z1rc9.pdf) |
| Google Cloud | sells to Woolworths Group | [2026-01-11](https://www.googlecloudpresscorner.com/2026-01-11-Google-Cloud-Brings-Shopping-and-Customer-Service-Together-with-Gemini-Enterprise-for-Customer-Experience) | effect unknown |
| Endeavour Group | relies on Woolworths Group | [2026-08-24](https://cdn.prod.website-files.com/69411b50da307126bedceb2b/6a8b78f8909c47b86b4e4272_8f6de2a6e99043d52befecadd676e820_2026%20Endeavour%20Group%20Appendix%204E%20and%20Pre%20Financial%20Statements%2024%20August%202026.pdf) | systems affected: [2026-12-10](https://announcements.asx.com.au/asxpdf/20261210/pdf/077phyf9nbjsc8.pdf); no material financial impact: [2026-12-10](https://announcements.asx.com.au/asxpdf/20261210/pdf/077phyf9nbjsc8.pdf) |

Sales, earnings and "no material financial impact" are different measures; do not add or compare them.

## Yotpo, December 2026

23 confirmed shops, 14 with an archived page from before the cut-off.

| List | Confirmed | Found | Missed | No page to read |
|---|---|---|---|---|
| blind | 2 | 2 | 0 | 0 |
| trial (not blind) | 21 | 12 | 5 | 4 |

Without an archived page: aje.com, davidjones.com, decjuba.com.au (no page to read), independenceaustralia.com.au, kmart.com.au, meshki.com.au (no page to read), musclenation.org (no page to read), mxstore.com.au (no page to read), pushys.com.au.

## Bazaarvoice, November 2026

6 confirmed shops, 3 with an archived page from before the cut-off.

| List | Confirmed | Found | Missed | No page to read |
|---|---|---|---|---|
| blind | 2 | 1 | 1 | 0 |
| trial (not blind) | 4 | 2 | 1 | 1 |

Without an archived page: noelleeming.co.nz, babybunting.com.au (no page to read), bondisands.com.

## Limits

The link list is far from complete: a missing link does not mean no dependency, and a link does not show that a disruption passes along it. "No report found" means our search found none, not that there was no effect. A miss is our run's own result and was not run again. A page can change after it was read.

## Licence

Our own wording is MIT ([LICENSE](../LICENSE)). Quotations and linked pages keep their owners' terms. Common Crawl records are used under Common Crawl's terms of use.
