# Cascade case pack

Three incidents, each claim with its source and the date it can be replayed from, for any app builder to use. Checked against the sources on 2026-12-24. Built by `tools/cascade/build-pack.mjs`; do not edit by hand.

Raw JSON: https://raw.githubusercontent.com/ace-coderr/osuwon/main/docs/cascade-pack.json

81 records and 5 incident statements. Records: 15 link, 5 no report, 3 report, 17 evidence, 29 confirmation, 12 miss.

## Using it

- Each record has `id`, `incident`, `order`, `organisation`, `relation`, `claim`, `claim_type`, `published`, `source_url` and `checked`.
- **Order.** Links away from the organisation the incident happened to: 1 is direct; 2 and 3 are suppliers of suppliers, held for Woolworths only, with through naming the organisations between. An order 2 or 3 record says only that one sells to another: nothing says the attack reached it.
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
| Americold | sells to Woolworths Group | [2026-05-20](https://www.americold.com/news/blog/delivering-reliable-cold-chain-performance-across-apac/) | effect unknown |

Sales, earnings and "no material financial impact" are different measures; do not add or compare them.

### Further up the chain

Suppliers of Woolworths' suppliers, from documents published before the attack. Each step says only that one sells to another; no source says the attack reached any of them.

| Step | Organisation | Chain | Document |
|---|---|---|---|
| 2 | Aviagen | sells to Inghams, which sells to Woolworths Group | [2026-10-20](https://inghams.com.au/the-foundation-of-every-bird-our-genetics-partnership-with-aviagen/) |
| 2 | Amcor | sells to Inghams, which sells to Woolworths Group | [2026-09-03](https://inghams.com.au/how-inghams-and-amcor-are-working-together-on-innovative-sustainable-packaging/) |
| 2 | Visy | sells to Inghams, which sells to Woolworths Group | [2026-06-23](https://inghams.com.au/creating-mutual-value-through-partnerships-inghams-first-anz-supplier-day/) |
| 2 | Multiquip Transport | sells to Inghams, which sells to Woolworths Group | [2026-06-23](https://inghams.com.au/creating-mutual-value-through-partnerships-inghams-first-anz-supplier-day/) |
| 2 | Lodestone Energy | sells to Inghams, which sells to Woolworths Group | [2026-05-19](https://inghams.com.au/lodestone-energy-partnership-expands-across-the-nz-grower-network/) |
| 2 | Coupa | sells to Inghams, which sells to Woolworths Group | [2026-10-15](https://inghams.com.au/home/supplier/) |
| 2 | JD Refrigerated Transport | sells to Inghams, which sells to Woolworths Group | [2024-10-08](https://inghams.com.au/wp-content/uploads/2024/10/INGHAMS-GROUP-LIMITED-2024-ANNUAL-REPORT-FINAL-ASX-FILE.pdf) |
| 3 | Trina Solar | sells to Lodestone Energy, which sells to Inghams, which sells to Woolworths Group | [2026-06-08](https://lodestone.co.nz/construction-set-to-begin-on-hawkes-bays-first-utility-scale-solar-farm/) |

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

## Every link held

All 98 supplier and customer links the Footing miner serves, for use outside these three incidents. The quote behind each is in the JSON.

| Supplier | Customer | What is supplied | Status | Document |
|---|---|---|---|---|
| RELEX Solutions | Woolworths Group | replenishment planning software | current | [2025-04-14](https://www.relexsolutions.com/news/relex-chosen-by-woolworths-group-to-modernise-replenishment-platform/) |
| Pine Labs | Woolworths Group | gift card technology platform (Qwikcilver) | current | [2026-09-28](https://www.pinelabs.com/media-analyst/pine-labs-extends-five-year-technology-partnership-with-woolworths-group) |
| KNAPP | Woolworths Group | warehouse automation | current | [2025-06-24](https://www.knapp.com/en/newsroom/press/woolworths-and-knapp-set-a-new-benchmark-in-e-grocery-fulfillment/) |
| Inghams | Woolworths Group | poultry | current | [2025-08-22](https://inghams.com.au/wp-content/uploads/2026/09/2025-Inghams-Annual-Report-For-website-v2.pdf) |
| Google Cloud | Woolworths Group | agentic AI shopping platform (Gemini Enterprise for Customer Experience) | current | [2026-01-11](https://www.googlecloudpresscorner.com/2026-01-11-Google-Cloud-Brings-Shopping-and-Customer-Service-Together-with-Gemini-Enterprise-for-Customer-Experience) |
| Woolworths Group | Endeavour Group | technology systems and other key services | current | [2026-08-24](https://cdn.prod.website-files.com/69411b50da307126bedceb2b/6a8b78f8909c47b86b4e4272_8f6de2a6e99043d52befecadd676e820_2026%20Endeavour%20Group%20Appendix%204E%20and%20Pre%20Financial%20Statements%2024%20August%202026.pdf) |
| Microsoft | Australia Post | cloud computing and security | current | [2024-06-19](https://news.microsoft.com/en-au/features/australia-post-renews-partnership-with-microsoft-to-boost-security-and-foster-successful-ai-adoption/) |
| Telstra | Australia Post | network connectivity | current | [2026-09-27](https://www.nationaltribune.com.au/australia-post-invests-in-future-ready-connectivity-through-new-telstra-agreement/) |
| Salesforce | Australia Post | customer relationship software | unclear | [2024-02-28](https://www.nationaltribune.com.au/australia-post-inks-deal-with-salesforce-to-support-its-digital-transformation-strategy/) |
| Qantas | Australia Post | air freight | current | [2026-07-27](https://auspost.com.au/campaign-corner/qantas-australia-post-partnership) |
| Adobe | Australia Post | customer experience software | current | [2025-07-24](https://www.nationaltribune.com.au/australia-post-partners-with-adobe-to-elevate-digital-customer-experiences/) |
| Australia Post | NAB | banking services at post offices (Bank@Post) | current | [2025-02-12](https://auspost.com.au/campaign-corner/New-Bank-At-Post-agreements-with-major-banks) |
| Microsoft | NAB | cloud computing | unclear | [2020-07-14](https://news.microsoft.com/en-au/features/nab-and-microsoft-sign-five-year-multi-cloud-partnership-to-boost-resilience-speed-and-innovation/) |
| Databricks | NAB | data analytics software (Genie) | current | [2026-06-18](https://www.nab.com.au/news/technology-ai/nab-first-bank-in-australia-rolling-out-conversational-ai-data-tool-to-speed-up-customer-insights) |
| Tata Consultancy Services | Bunnings | technology services | current | [2026-11-17](https://media.bunnings.com.au/api/public/content/3433abe788934918ad7966746b6ccb4d?v=802a2164) |
| Google Cloud | Bunnings | cloud AI services | unclear | [undated](https://cloud.google.com/customers/bunnings) |
| Mirakl | Bunnings | online marketplace software | unclear | [2019-10-17](https://www.mirakl.com/blogs/marketplace/bunnings-warehouse-announces-plans-for-mirakl-powered-marketplace/) |
| Microsoft | Bunnings | workplace AI software (Microsoft 365 Copilot) | unclear | [2024-12-11](https://news.microsoft.com/en-au/2024/12/11/leveraging-ai-to-transform-customer-and-team-experiences-at-wesfarmers/) |
| Commonwealth Bank | Department of Home Affairs | Transactional Banking Services | current | [2026-09-30](https://api.tenders.gov.au/ocds/findById/CN4279745) |
| Data#3 | Department of Home Affairs | Software Support and Maintenance | current | [2026-09-04](https://api.tenders.gov.au/ocds/findById/CN4264270) |
| Teradata | Department of Home Affairs | IT Software Procurement | current | [2026-11-10](https://api.tenders.gov.au/ocds/findById/CN4287973) |
| Unisys | Department of Home Affairs | Provision of End User Services (EUS) | current | [2026-12-02](https://api.tenders.gov.au/ocds/findById/CN4292500) |
| VMware | Department of Home Affairs | Software Subscription | current | [2026-07-10](https://api.tenders.gov.au/ocds/findById/CN4260370) |
| Sell & Parker | Department of Home Affairs | Nationally Managed Destruction/Disposal Services | current | [2026-10-16](https://api.tenders.gov.au/ocds/findById/CN4282948) |
| IBM | Department of Home Affairs | IT Hardware Equipment and Software | current | [2026-07-15](https://api.tenders.gov.au/ocds/findById/CN4261332) |
| NTT | Department of Home Affairs | Software Support and Maintenance | current | [2026-07-30](https://api.tenders.gov.au/ocds/findById/CN4260353) |
| Dell | Department of Home Affairs | Hardware Support and Maintenance | current | [2026-06-26](https://api.tenders.gov.au/ocds/findById/CN4254654) |
| SAP | Department of Home Affairs | Cloud Services | current | [2026-10-08](https://api.tenders.gov.au/ocds/findById/CN4281371) |
| IDEMIA | Department of Home Affairs | IT Hardware and Software Support and Maintenance | current | [2026-07-10](https://api.tenders.gov.au/ocds/findById/CN4260364) |
| Datacom | Department of Home Affairs | IT Software | current | [2026-06-19](https://api.tenders.gov.au/ocds/findById/CN4252151) |
| Australia Post | Department of Home Affairs | General Mail Services | current | [2026-11-24](https://api.tenders.gov.au/ocds/findById/CN4290625) |
| Pegasystems | Department of Home Affairs | Professional Services | current | [2026-07-15](https://api.tenders.gov.au/ocds/findById/CN4261308) |
| Australia Post | Australian Taxation Office | Provision of Postage Services | current | [2026-08-07](https://api.tenders.gov.au/ocds/findById/CN4267605) |
| Australia Post | Australian Securities and Investments Commission | FY26/27 Domestic and international postage/ services | current | [2026-08-11](https://api.tenders.gov.au/ocds/findById/CN4268547) |
| Australia Post | Department of Industry, Science and Resources | Mailing, Storage and Delivery Services | current | [2026-09-23](https://api.tenders.gov.au/ocds/findById/CN4278586) |
| Australia Post | Department of the Prime Minister and Cabinet | Mail, Freight, Courier Services | current | [2026-06-29](https://api.tenders.gov.au/ocds/findById/CN4255198) |
| Australia Post | Services Australia | Agent and Access Point | current | [2026-08-19](https://api.tenders.gov.au/ocds/findById/CN4270331) |
| Bunnings | Department of Defence | Wood Products | current | [2026-12-15](https://api.tenders.gov.au/ocds/findById/CN4295597) |
| Bunnings | National Emergency Management Agency | Consumable Items for soft shelter capability camp | current | [2026-09-04](https://api.tenders.gov.au/ocds/findById/CN4274383) |
| NAB | Australian Office of Financial Management | Syndication panel fee of JLM services on issuance of Treasury Bond 21 June 2057 | historical | [2026-11-19](https://api.tenders.gov.au/ocds/findById/CN4289865) |
| Inghams | Metcash | deli poultry products | current | [2025-08-22](https://inghams.com.au/wp-content/uploads/2026/09/2025-Inghams-Annual-Report-For-website-v2.pdf) |
| Inghams | New Sunrise | frozen products | current | [2025-01-23](https://inghams.com.au/inghams-award-winning-customer-experience/) |
| Inghams | SPAR Australia | Food For Now food | current | [2025-01-23](https://inghams.com.au/inghams-award-winning-customer-experience/) |
| Inghams | Karellas | fresh food | current | [2025-01-23](https://inghams.com.au/inghams-award-winning-customer-experience/) |
| Aviagen | Inghams | poultry breeding stock | current | [2026-10-20](https://inghams.com.au/the-foundation-of-every-bird-our-genetics-partnership-with-aviagen/) |
| Amcor | Inghams | plastic packaging | current | [2026-09-03](https://inghams.com.au/how-inghams-and-amcor-are-working-together-on-innovative-sustainable-packaging/) |
| Visy | Inghams | packaging | current | [2026-06-23](https://inghams.com.au/creating-mutual-value-through-partnerships-inghams-first-anz-supplier-day/) |
| Multiquip Transport | Inghams | live bird transport | current | [2026-06-23](https://inghams.com.au/creating-mutual-value-through-partnerships-inghams-first-anz-supplier-day/) |
| Lodestone Energy | Inghams | renewable electricity for New Zealand-operated sites | current | [2026-05-19](https://inghams.com.au/lodestone-energy-partnership-expands-across-the-nz-grower-network/) |
| Coupa | Inghams | procurement sourcing software | current | [2026-05-07](https://inghams.com.au/home/supplier/) |
| JD Refrigerated Transport | Inghams | refrigerated delivery transport | unclear | [2024-08-23](https://inghams.com.au/wp-content/uploads/2024/10/INGHAMS-GROUP-LIMITED-2024-ANNUAL-REPORT-FINAL-ASX-FILE.pdf) |
| Trina Solar | Lodestone Energy | solar panels for a solar farm being built in Hawke's Bay | current | [2026-06-03](https://lodestone.co.nz/construction-set-to-begin-on-hawkes-bays-first-utility-scale-solar-farm/) |
| Witron | Coles Group | warehouse automation | current | [2026-08-25](https://www.colesgroup.com.au/DownloadFile.axd?file=/Report/ComNews/20260825/03125402.pdf) |
| Accenture | Coles Group | capability centre partnership | current | [2026-08-25](https://www.colesgroup.com.au/DownloadFile.axd?file=/Report/ComNews/20260825/03125402.pdf) |
| Uber Eats | Coles Group | on-demand delivery platform | current | [2026-08-25](https://www.colesgroup.com.au/DownloadFile.axd?file=/Report/ComNews/20260825/03125402.pdf) |
| Microsoft | Coles Group | cloud and technology services under a five-year partnership | current | [2024-11-25](https://news.microsoft.com/en-au/features/coles-announces-new-five-year-strategic-partnership-with-microsoft-to-accelerate-efficiency-and-drive-innovation/) |
| Ocado | Coles Group | customer fulfilment centre technology | unclear | [2024-09-20](https://www.ocadogroup.com/newsroom/news/coles-opens-first-fulfilment-centre) |
| Coveo | Coles Group | online search and product discovery | current | [2026-10-21](https://ir.coveo.com/en/news-events/press-releases/detail/500/coles-group-selects-coveo-to-enhance-online-search-and) |
| Nestle | Coles Group | grocery products | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Baiada Poultry | Coles Group | meat, deli and convenience products | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Mountain Blue | Coles Group | blueberries | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Libeert | Coles Group | own brand Belgian chocolate | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Peters Ice Cream | Coles Group | ice cream | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Colgate Palmolive | Coles Group | non-food products | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Suntory | Coles Group | liquor | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Farro | Coles Group | pizza range | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Brick Lane Brewing | Coles Group | exclusive liquor brands | current | [2026-10-23](https://newsroom.colesgroup.com.au/articles/australian-growers-and-producers-celebrated-at-coles-supplier-awards/) |
| Quantium | Endeavour Group | shopper data platform | current | [2026-09-22](https://www.endeavourgroup.com.au/news-and-media/from-store-shelf-to-suburb-demand-endeavour-group-and-quantium-launch-ai-insights-engine-for-drinks-industry) |
| Diageo | Endeavour Group | drinks | current | [2026-11-13](https://www.endeavourgroup.com.au/news-and-media/from-pit-lanes-to-picnic-spritzes-endeavour-group-crowns-australias-best-drinks-innovators) |
| Treasury Wine Estates | Endeavour Group | wine | current | [2026-11-13](https://www.endeavourgroup.com.au/news-and-media/from-pit-lanes-to-picnic-spritzes-endeavour-group-crowns-australias-best-drinks-innovators) |
| Asahi | Endeavour Group | beer for ALH Hotels | current | [2026-11-13](https://www.endeavourgroup.com.au/news-and-media/from-pit-lanes-to-picnic-spritzes-endeavour-group-crowns-australias-best-drinks-innovators) |
| Vinarchy | Endeavour Group | wine brands and retail media campaigns | current | [2026-11-13](https://www.endeavourgroup.com.au/news-and-media/from-pit-lanes-to-picnic-spritzes-endeavour-group-crowns-australias-best-drinks-innovators) |
| Suntory Oceania | Endeavour Group | drinks | current | [2026-11-13](https://www.endeavourgroup.com.au/news-and-media/from-pit-lanes-to-picnic-spritzes-endeavour-group-crowns-australias-best-drinks-innovators) |
| Microsoft | Metcash | technology platform | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| DoorDash | Metcash | on-demand delivery for Mitre 10 stores | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Asahi Beverages | Metcash | drinks | current | [2026-05-11](https://www.metcash.com/about-us/latest-news/asahi-beverages-2026-food-supplier-of-the-year/) |
| Metcash | IGA | wholesale groceries to IGA supermarkets | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Foodland | wholesale groceries to Foodland supermarkets | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | The Coffee Club | foodservice distribution through Superior Food Services | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | Australian Venue Company | foodservice distribution through Superior Food Services | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | Domino's Pizza | foodservice distribution through Superior Food Services | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | Compass Group | foodservice distribution through Superior Food Services | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | Sodexo | foodservice distribution through Superior Food Services | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | Chevron | convenience store distribution | current | [2025-09-24](https://www.metcash.com/about-us/latest-news/metcash-foodservice-convenience-wins-national-supply-contract-and-industry-award/) |
| Metcash | BP | tobacco supply | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Ampol | tobacco supply | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Ritchies Stores | wholesale groceries | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Romeo Retail Group | wholesale groceries | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Drakes Supermarkets | wholesale groceries | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| Metcash | Australian United Retailers | wholesale groceries to the Foodworks network | current | [2026-08-31](https://www.metcash.com/wp-content/uploads/2026/08/Metcash-FY26-Annual-Report.pdf) |
| AXIMA | Beacon Lighting | freight forwarding, customs and warehousing | current | [2025-08-29](https://axima.com.au/case-study-beacon-lighting/) |
| Americold | Woolworths Group | temperature-controlled warehousing | current | [2026-05-20](https://www.americold.com/news/blog/delivering-reliable-cold-chain-performance-across-apac/) |
| Toll Remote Logistics | Department of Defence | Logistics Services | current | [2025-09-19](https://api.tenders.gov.au/ocds/findById/CN4189497) |
| Nokia | Optus | 5G radio equipment for its regional network | current | [2025-05-12](https://www.nokia.com/newsroom/nokia-enhances-optuss-5g-network-with-improved-capacity-and-coverage-across-regional-australia/) |
| Optus | Australian Bureau of Statistics | wide area network and internet links | current | [2026-01-21](https://api.tenders.gov.au/ocds/findById/CN4214808) |
| Microsoft | BHP | the Microsoft Discovery research platform | current | [2026-06-02](https://news.microsoft.com/signal/articles/microsoft-discovery-bhp-copper/) |
| Monadelphous | BHP | construction work on a car dumper project at Port Hedland | current | [2026-01-06](https://www.monadelphous.com.au/investors/asx-announcements/2026/01/monadelphous-secures-major-construction-contract-with-bhp/) |
| Accenture | Medibank | media agency services (Accenture Song), from 1 December 2026 | current | [2026-10-15](https://campaignbrief.com/medibank-group-appoints-accenture-song-as-media-partner/) |

## Limits

The link list is far from complete: a missing link does not mean no dependency, and a link does not show that a disruption passes along it. "No report found" means our search found none, not that there was no effect. A miss is our run's own result and was not run again. A page can change after it was read.

## Licence

Our own wording is MIT ([LICENSE](../LICENSE)). Quotations and linked pages keep their owners' terms. Common Crawl records are used under Common Crawl's terms of use.
