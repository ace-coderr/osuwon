# Licence check for a paid service — 2026-12-20

This is an engineering reading of the published terms, not legal advice.

| Source | Verdict | Quote | Conditions | Link |
|---|---|---|---|---|
| USITC HTS REST | **OK** | "not available for any work of the United States Government" (17 U.S.C. §105) | No terms or SLA found for the `reststop` API itself. The statute covers US copyright. Do not imply USITC endorsement | https://www.law.cornell.edu/uscode/text/17/105 , https://www.usitc.gov/disclaimers.htm |
| GOV.UK Trade Tariff API | **OK** | "exploit the Information commercially and non-commercially" (OGL v3) | Attribute: "Contains public sector information licensed under the Open Government Licence v3.0." Rate limiting applies since September 2026 (number not on the page read) | https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/ , https://docs.trade-tariff.service.gov.uk/ |
| Frankfurter | **OK** | "Yes, including in paid products" | MIT code. Rate-limited, no SLA. Per-provider figures stay under the provider's terms | https://frankfurter.dev/ , https://github.com/lineofflight/frankfurter/blob/main/LICENSE |
| ECB reference rates | **OK, with conditions** | "may make free use of the information" | Cite the ECB; if sold, tell buyers it is free at the ECB site, before payment and on each access; state any modification. The ECB strongly discourages using the rates for transactions | https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html , https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html |
| IMF DataMapper | **NOT OK** (without written permission) | "For any potential commercial reuse of IMF Data" (the page goes on to require permission) | Also bans automated bulk download and LLM training without permission. Ask copyright@imf.org before charging for it | https://www.imf.org/en/about/copyright-and-terms (effective 2024-10-11) |
| World Bank WDI | **OK, check each series** | "for any purpose, including commercial use" (CC BY 4.0) | Credit the World Bank and mark changes. Some series are third-party: the WB API names IMF IFS as the source of `FP.CPI.TOTL.ZG`, so treat CPI inflation as IMF-restricted until confirmed | https://datacatalog.worldbank.org/public-licenses |
| Pint | **OK** | "Redistribution and use in source and binary forms" | BSD-3: keep the notice | https://github.com/hgrecco/pint/blob/master/LICENSE |
| SymPy | **OK** | same BSD grant | BSD-3 | https://github.com/sympy/sympy/blob/master/LICENSE |
| mpmath | **OK** | same BSD grant | BSD-3 | https://github.com/mpmath/mpmath/blob/master/LICENSE |
| SciPy | **OK** | same BSD grant | BSD-3 core; binary wheels bundle other licences, check them if you redistribute wheels | https://github.com/scipy/scipy/blob/main/LICENSE.txt |
| statsmodels | **OK** | same BSD grant | BSD-3 | https://github.com/statsmodels/statsmodels/blob/main/LICENSE.txt |
| scikit-learn | **OK** | "BSD 3-Clause License" | BSD-3 | https://github.com/scikit-learn/scikit-learn/blob/main/COPYING |
| NIST CODATA | **OK for values; NOT OK to republish the database** | "empowers the Secretary of Commerce to secure copyright" | The constants page is Standard Reference Database 121, which the SRD Act can protect. Use individual values (for example through `scipy.constants`); do not copy the table or database wholesale | https://physics.nist.gov/cuu/Constants/ , https://www.nist.gov/open/license |

## Sources for candidate Miners

| Source | Verdict | What the terms say | Conditions | Link |
|---|---|---|---|---|
| NVD API | **OK** | Meant for building services that display and analyse NVD data | Show the notice "This product uses the NVD API but is not endorsed or certified by the NVD." Rate limits; free key available. Do not attribute modified data to NVD | https://nvd.nist.gov/developers/terms-of-use |
| CISA KEV | **OK** | Distributed under CC0 1.0 | No CISA logo or implied endorsement; third-party links keep their own terms | https://github.com/cisagov/kev-data |
| Cloudflare Workers AI | **OK within free limit** | 10,000 Neurons a day free on the Free plan | Each model carries its own licence; check the one used | https://developers.cloudflare.com/workers-ai/platform/pricing/ |
| URLhaus (abuse.ch) | **NOT OK for paid use** on the free API | Community API is fair use; commercial or for-profit needs may require a paid subscription | Auth key required | https://urlhaus.abuse.ch/api/ |
| PublicNode RPC | **OK for chain data inside an app** | Data may be used and shown in your services; reselling it as a standalone RPC or data API needs written consent | A balance or transaction lookup Miner is close to that line: ask first | https://www.publicnode.com/terms |
| Fintraffic Digitraffic | **OK** | "even commercially, as long as you credit the source" (CC BY 4.0) | Credit, link the licence, note changes. Finnish coverage only | https://www.digitraffic.fi/en/terms-of-service/ |
| Cloudflare 1.1.1.1 resolver | **Probably OK; terms not read in detail** | Use is under Cloudflare's website and online services terms | Read those terms before charging | https://developers.cloudflare.com/1.1.1.1/terms-of-use/ |

## Sources for the two keyless threat miners (osuwon-threat, osuwon-url), read 2026-12-21

| Source | Verdict | What the terms say | Conditions | Link |
|---|---|---|---|---|
| IPsum (stamparm/ipsum), `levels/2.txt` and `levels/3.txt` | **OK for the file; the lists behind it keep their own terms** | The repository is under The Unlicense (public domain). Its README says the feed aggregates more than 30 third-party blocklists | The Unlicense covers the compilation, not the source lists' own terms, which this file does not restate. The Worker publishes a yes/no and a count, never the list; each answer names IPsum and says "at least N source blocklists". If a source list's owner objects, drop IPsum | https://github.com/stamparm/ipsum |
| Tor Project bulk exit list (`check.torproject.org/torbulkexitlist`) | **Probably OK** | metrics.torproject.org says its data is "freely available under a CC0 no copyright declaration" | The list endpoint itself states no licence. Used as context only: a Tor exit alone never makes an address "malicious" | https://metrics.torproject.org/ , https://check.torproject.org/torbulkexitlist |
| CISA Known Exploited Vulnerabilities (CSV) | **OK** | Distributed under CC0 1.0 | No CISA logo or implied endorsement | https://github.com/cisagov/kev-data |
| CIRCL hashlookup | **OK, with credit** | CC-BY; it may be "freely used for commercial and non-commercial purposes" | Credit CIRCL hashlookup in `sources`; the Worker reads one hash at a time, does not mirror the service, and sends no more than one request per question | https://www.circl.lu/services/hashlookup/ |
| Cloudflare security resolver (`security.cloudflare-dns.com/dns-query`) | **Probably OK; no separate data licence exists** | Use of the resolver is under the "Cloudflare Website and Online Services Terms of Use". The 1.1.1.1 terms page sets no data licence and no commercial ban was found in it | Read honestly: this is a public resolver, not a licensed dataset. The Worker sends one lookup per question and never stores or republishes results. If Cloudflare says a paid service may not use it, osuwon-url and osuwon-threat lose their DNS check and return to list-only answers | https://developers.cloudflare.com/1.1.1.1/terms-of-use/ , https://www.cloudflare.com/website-terms/ |
| Cloudflare plain resolver (`cloudflare-dns.com/dns-query`) | **Same as above** | Same terms | Used to tell a name that does not exist from one that is blocked, and to read the address a name resolves to | same |

Checked and **not used**: abuse.ch (URLhaus, MalwareBazaar, Feodo) needs an Auth-Key since 21 Oct 2026, so it is not keyless, and URLhaus
was already **NOT OK for paid use** above. Team Cymru Malware Hash Registry needs a Data Services Agreement and does not allow
redistribution of raw data. VirusTotal, MalShare, AlienVault OTX and Hybrid Analysis need keys. For that reason **no `osuwon-hash` miner was built**: CIRCL hashlookup is the
only keyless, commercially usable hash source found, and the incumbent `guardwire-malware-detection` already answers from it.

### Shodan CVEDB: a pool truth source only

Shodan's free CVEDB API (`cvedb.shodan.io`) is free for non-commercial use only. It is **not used by any miner**. It is one of
three truth-source descriptors uploaded to the evaluation pool for `CVE_LOOKUP_CVSS` (`pool/CVE_LOOKUP_CVSS/truth-sources/shodan-cvedb.yaml`,
record in `evidence/pool.md`) on the Telegraph testnet, where the node, not a paid miner, reads it to check answers. That use is an
evaluation of other miners on a test network, not a sold service, but it sits close to the line and was uploaded before this rule was
written. The descriptor cannot be withdrawn by the uploader. If the Shodan terms are read as forbidding it, say so to the Telegraph team and ask for its removal.

## Used by the two keyless threat miners (2026-12-21)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| IPsum levels 2 and 3 | threat, url | The Unlicense (compilation); source lists keep their own terms | named in each answer's `sources`; answers say "at least N source blocklists" |
| Tor bulk exit list | threat | CC0 declaration on Tor Metrics; endpoint states none | context only, never decisive |
| CISA KEV | threat | CC0-1.0 | no logo, no implied endorsement |
| CIRCL hashlookup | threat | CC-BY | credited in `sources` |
| Cloudflare security and plain resolvers | threat, url | Cloudflare website and online services terms | one lookup per question; nothing stored or republished |

## Not checked

- Model licences for Workers AI (BGE, Whisper, MeloTTS, Llama): check each model card before use.

- FAA airport status feed, ISO grid price feeds (CAISO, NYISO, ERCOT), Wikipedia API terms for automated paid use, other RPC providers.
- Nigeria NBS terms (needed if CPI comes from NBS).
- CBP MPF/HMF publications (US federal; the MPF figures used here came from a freight forwarder's summary).
- Any translation model for Yoruba. Pick one and check its licence first; some popular ones are non-commercial.

## Used by the other four miners (updated 2026-12-22)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| `mistral-small-3.1-24b-instruct` (Workers AI, for what Granite could not read) | covenant, extract, classify | Apache-2.0 (model card on Hugging Face) | named in each answer's `sources` |
| `granite-4.0-h-micro` (Workers AI, asked first) | covenant, extract, classify | Apache-2.0 (model card on Hugging Face) | named in each answer's `sources` |
| `openai/gpt-oss-20b` on Groq, only when Cloudflare refuses with error 4006 | covenant, extract, classify | Apache-2.0 | named in the answer's `sources`, with a note that the text was sent to Groq |
| NVD CVE API 2.0 | cve | NVD API terms | notice in every answer and in the YAML |
| CISA KEV | cve | CC0-1.0 | no logo, no implied endorsement |
| FIRST EPSS | cve | free use with attribution | attributed in `sources` |
| OSV: GitHub Advisory records | cve | CC-BY-4.0 | attributed and linked in `sources` |
| OSV: CVE records converted from NVD and CVE List data | cve, only when NVD cannot answer | CC-BY-4.0 (OSV data page) | attributed and linked in `sources` |
| Wikipedia article text, through Wikipedia's API | extract, covenant, only for a link the caller sends | CC BY-SA 4.0 | returned with the article's link |
| `wrangler`, `typescript`, `js-yaml`, `@types/node` | build and tests only | MIT, Apache-2.0, MIT, MIT | not shipped in the Workers |

## Used by osuwon-cert and osuwon-krona (2026-12-22)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| Sveriges Riksbank, SWEA API (series SEKUSDPMI) | krona | free of charge; data may be adapted and used without permission; rates are indicative, not for transactions | its figure is passed through unchanged and named; figures calculated here are called ours, as its FAQ says not to name the Riksbank for processed statistics; the answer says not for transactions |
| European Central Bank, euro reference rates | krona | free use with the source cited; if sold, say it is free at the ECB site; state changes | cited; the answer and the miner's description say it is free at ecb.europa.eu; the krona per dollar figure is called a calculation |
| The checked host's own TLS handshake | cert | no third-party data | nothing is stored |
| Cloudflare's certificate verification of outbound requests | cert | a platform feature under Cloudflare's service terms | used as a check; no data is republished |
| crt.sh (Sectigo) | **not used** | website terms: personal, non-commercial use only, no automated access | refused |
| SSLMate Cert Spotter, unauthenticated | **not used** | personal or evaluation purposes only | refused |

## Used by osuwon-footing's `operates_at` (2026-12-24)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| Productivity Commission, *Lifting productivity at Australia's container ports*, Inquiry report no. 99 (2022) | footing | CC BY 4.0, except the Coat of Arms and third-party content (licence page of the report, read 24 December) | five sentences quoted unchanged, none third-party; attributed with the Commission's reference, the copyright line and the licence; our fields said to be ours; no endorsement suggested; the Coat of Arms is not used. Collected by Anthony (Countersign) |

## Used by osuwon-registry, -almanac, -citation and -mailguard (terms read 2026-12-24)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| GLEIF LEI records API | registry | CC0 1.0 | named in each answer's `sources` |
| MET Norway, Locationforecast 2.0 | almanac | CC BY 4.0, also NLOD 2.0 | credited with links to both licences; the User-Agent names the application and its repository; answers kept until due, then asked for with `If-Modified-Since`; coordinates cut to 4 decimals. Osuwon's owner read the [terms](https://api.met.no/doc/TermsOfService) (last revised 5 November 2026) and accepted them on 27 December 2026 |
| Photon place search, over OpenStreetMap data | almanac | data ODbL 1.0; the service is free for fair use, with no guarantee | OpenStreetMap contributors credited; searches cached a day |
| Nominatim | **not used** | its usage policy asks for the developer's own informed decision | left for the owner to choose |
| Crossref REST API, with Retraction Watch notices | citation | bibliographic facts, free to reuse | only facts returned, no abstracts |
| arXiv API | citation | metadata CC0 1.0; one request every three seconds across the whole service | a lease in D1 keeps the gap; "Thank you to arXiv for use of its open access interoperability"; not endorsed by arXiv |
| DataCite REST API | citation | metadata CC0 1.0 | named in `sources`; no key or account |
| doi.org resolver | citation, for arXiv DOIs | public DOI resolution | asked only whether a DOI resolves |
| Public DNS through Cloudflare's 1.1.1.1 resolver | mailguard | records as their owners publish them | nothing is sent to the domain |

## Sources for osuwon-forecast, -storm, -screening, -unemployment and -filings (terms read 2026-12-26)
| Item | Used by | Licence | Condition met |
|---|---|---|---|
| MET Norway, Locationforecast 2.0 `complete` ([terms](https://api.met.no/doc/TermsOfService), [licence](https://api.met.no/doc/License)) | forecast, storm | NLOD 2.0 and CC BY 4.0 | credited "data from MET Norway", with links to both licences; the User-Agent names the application and its repository; coordinates cut to 4 decimals; an identical request is not repeated within 30 minutes (Nordic) or 3 hours (elsewhere), nor before `Expires`, and is then sent with `If-Modified-Since` (a restarted instance holds no copy and asks afresh); far under 20 requests a second. The terms say a person in authority must read and accept them: Osuwon's owner read them (last revised 5 November 2026) and accepted them on 27 December 2026, as the owner |
| US National Weather Service, `api.weather.gov` alerts ([API page](https://www.weather.gov/documentation/services-web-api), [disclaimer](https://www.weather.gov/disclaimer)) | storm, inside the US | open data, "free to use for any purpose"; public domain | the User-Agent identifies the application; NWS is not presented as endorsing the score, and our score is said to be ours |
| Photon place search, over OpenStreetMap data | forecast, storm | data ODbL 1.0; service free for fair use, no guarantee | OpenStreetMap contributors credited; searches cached a day |
| OFAC SDN and Consolidated (non-SDN) lists, [Sanctions List Service](https://ofac.treasury.gov/sanctions-list-service) | screening | a work of the US federal government (17 U.S.C. §105); Treasury's pages state no separate licence; [OFAC FAQ 88](https://ofac.treasury.gov/faqs/topic/1641) speaks of automated download | names, aliases, entry number and programme only; the list's date is shown; no endorsement implied |
| UK Sanctions List, FCDO ([page](https://www.gov.uk/government/publications/the-uk-sanctions-list)) | screening | [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/), commercial use allowed | "Contains public sector information licensed under the Open Government Licence v3.0." **The licence does not cover personal data.** Only names, aliases, the entry reference, the regime and the date designated are kept: no birth date, address, passport or identity number |
| UN Security Council Consolidated List | **not used** | [UN terms of use](https://www.un.org/en/about-us/terms-of-use): download for "personal, non-commercial use", with no right to redistribute or make derivative works without written permission; the list's page grants nothing more | left out. UN designations that the UK implements are on the UK list, marked as from the UN |
| World Bank indicator `SL.UEM.TOTL.ZS` ([series metadata](https://api.worldbank.org/v2/sources/2/series/SL.UEM.TOTL.ZS/metadata?format=json), [dataset terms](https://www.worldbank.org/ext/en/legal/terms-conditions/datasets)) | unemployment | CC BY 4.0; the figures are ILO modelled estimates | "The World Bank: World Development Indicators: ILO Modelled Estimates database (ILOEST)"; said to be modelled estimates; no endorsement implied |
| SEC EDGAR company list and submissions ([fair access](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)) | filings | public filing content is free to access and reuse | at most 10 requests a second; a declared User-Agent. SEC refuses a User-Agent without a contact email (tried 26 December), so the owner sets one as a secret; no SEC seal or logo, and neither "SEC" nor "EDGAR" is in the miner's name |
| Eurostat, `une_rt_a` ([copyright notice](https://ec.europa.eu/eurostat/help/copyright-notice)) | comparison only (`tools/unseen-d/compare.mjs`); no miner reads it | reuse authorised, commercial or not, with the source acknowledged | Eurostat named where the figures are compared (`evidence/b1.md`) |

## Sources for the second batch (terms read 2026-12-26)

Used by osuwon-gas, -balance, -supply, -tx (chain data), -hashprice, -weather, -sensor and -sla. None of them uses a language model or a key.

| Item | Used by | Terms | Condition met |
|---|---|---|---|
| PublicNode RPC endpoints, Allnodes Inc. ([terms](https://www.publicnode.com/terms)) | gas, balance, supply, tx | free; "You may access the Endpoints by automated means ... for development and production purposes"; usage limits, not to be evaded | first of two providers; no key; results cached in memory |
| Pocket Network public RPC endpoints ([endpoints](https://api.pocket.network), [terms](https://pocket.network/terms-of-use/)) | gas, balance, supply, tx | free, no API key; the terms set no non-commercial or automation limit that we found | second, independent provider |
| mempool.space API ([terms](https://mempool.space/terms-of-service)) | hashprice | no limit on API use found in the terms; no guarantee of accuracy | two requests a question, cached; compared with Blockstream |
| Blockstream Explorer API ([terms](https://blockstream.com/terms)) | hashprice | no non-commercial or automation limit found | second source for the same block |
| NOAA GHCN-Daily, through NCEI's access services ([licence](https://registry.opendata.aws/noaa-ghcn/)) | weather | CC0 1.0, "no restrictions on the use of the data" | NOAA and the station named. Not used: values whose source flag is E (from ECA&D, which limits them to non-commercial use) and, outside the United States, NOAA's summaries of synoptic messages: S (its own notes bar commercial re-supply) and 2 (found wrong, 36.4 °C for Mexico City on a 24 °C day) |
| Iowa Environmental Mesonet of Iowa State University, airport weather reports and station list ([disclaimer](https://mesonet.agron.iastate.edu/disclaimer.php), read 2026-12-26) | weather | its materials "are in the public domain and may be used freely by anyone for any lawful purpose"; one request a second per address | credited by name in every answer that uses it; one request a day-and-place, for the nearest three airports at once |
| US National Weather Service observations (`api.weather.gov`) and NDBC buoys ([disclaimer](https://www.weather.gov/disclaimer)) | sensor | public domain | named as the source |
| USGS Water Data ([copyrights](https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits)) | sensor | public domain, credit asked | "U.S. Geological Survey" credited |
| Photon place search, over OpenStreetMap data | weather | data ODbL 1.0; free for fair use | contributors credited; searches cached a day |
| Google Cloud Service Health, `incidents.json` ([Google terms](https://policies.google.com/terms), robots.txt allows all) and the product SLA pages | sla | automated access is barred only against robots.txt | said to be Google's own record; only dates and severity used |
| GitHub Status API ([page](https://www.githubstatus.com/api)) and [GitHub Online Services SLA](https://github.com/customer-terms/github-online-services-sla) | sla | a documented public API. The page's robots.txt disallows `/api/` to crawlers; we ask only when someone asks us | said to be GitHub's own record |
| Status pages of **Dropbox**, **Zoom**, **Jira** and **Confluence** (each documents its public API at `/api`; the companies' terms read 2026-12-26), and Atlassian's [SLA](https://www.atlassian.com/legal/sla) | sla | no term found that bars reading the status page by program; Dropbox and Atlassian bar it only outside "publicly supported interfaces", which this API is. `robots.txt` disallows `/api/` to crawlers, as GitHub's does; we ask only when someone asks us | said to be the provider's own record; only dates, component names and states used |
| Google Workspace Status Dashboard and Google Maps Platform status, `incidents.json` ([Google terms](https://policies.google.com/terms), robots.txt allows) and their SLAs | sla | automated access is barred only against robots.txt | said to be Google's own record; only dates, products and severity used |
| Slack Status API ([reference](https://docs.slack.dev/reference/slack-status-api/)) | sla | documented, unauthenticated; its API terms bar collection unrelated to a user's question | asked only for a question; no target given, as Slack's agreement states no figure |

| `@noble/hashes` ([repository](https://github.com/paulmillr/noble-hashes)) | balance, supply (shipped in the Workers) | MIT | Keccak-256 for address checksums and ENS names |

Looked at and not used: **VIES** (its disclaimer forbids retransmission and any use beyond a trader checking its own customers), **HMRC VAT API** (needs a registered application), the **Base** and **Optimism** foundations' endpoints and **Avalanche**'s site (their terms say personal, non-commercial use), **dRPC** (an account is required), **ChainSafe**'s public beacon node (no terms found for it), **Cloudflare**'s status page (its website terms reserve use), **ECA&D** values in GHCN-Daily. For the SLA score also: the status histories of **AWS**, **OpenAI**, **Anthropic**, **Discord** and **Reddit** (their terms forbid automated collection), and of **DigitalOcean**, **Twilio**, **Netlify**, **Figma** and **Vercel** (their terms do not clearly allow it). NOAA GHCNh's older records, which its source list marks WMO Resolution 40, are not served; they were not needed.

## Sources for the third batch (terms read 2026-12-26)

| Source | Miner | What the terms say | Conditions we meet |
|---|---|---|---|
| CAISO OASIS API, `PRC_LMP` day-ahead ([terms of use and API terms](https://www.caiso.com/privacy-terms-of-use)) | gridprice | a revocable licence to use the API; not excessively, and not to monitor or benchmark CAISO's systems; its materials may be used if notices are kept and CAISO credited | CAISO credited in every answer; one request per node and hour asked, cached; no monitoring of CAISO's service |
| FAA National Airspace System status, `nasstatus.faa.gov/api/airport-status-information` (robots.txt disallows nothing) | travel | a work of the United States government | FAA named with its update time; no endorsement claimed |
| [European Central Bank data API](https://data.ecb.europa.eu/help/api/overview), euro reference rates ([copyright](https://www.ecb.europa.eu/services/disclaimer/html/index.en.html)) | currency | free use with the source cited; state changes; if sold, say it is free at the ECB | cited; cross rates and amounts are called our calculation |
| Narodowy Bank Polski [Web API](https://api.nbp.pl/en.html), tables A and B ([terms of use](https://static.nbp.pl/dokumenty/regulaminy/regulamin_nbppl_en.pdf), §2 and §5) | currency | re-use with the source "nbp.pl", the date of the data and a note of changes; no unreasonable automatic downloading; its name is a trade mark | "nbp.pl" and the rate date in every answer that uses it; amounts are called our calculation; no logo, no endorsement claimed; cached |
| [Telegraph documentation](https://anjoman.ai/docs) ([terms](https://anjoman.ai/terms), updated 2026-11-02), read as Markdown from its public source, [telegraphprotocol/telegraph-docs](https://github.com/telegraphprotocol/telegraph-docs) | knowledge | the terms bar nothing about reading the pages by program; they grant no licence to republish, and the repository has no licence file | one short passage quoted per answer with a link to the page; we keep page titles and headings only, not the text |

Looked at and not used: **Chainlink** proof-of-reserve feeds. The [Foundation’s terms](https://chain.link/terms) (version 6.0) bar automated access to its "Services", which they say include data feeds delivered to smart contracts; whether that reaches reading a public contract is not settled by their wording.

## Sources for Lookalike and Payee (added 2027-01-01)

PublicNode and Pocket Network are covered above. The others below are free public endpoints that need no key; **their terms have not been read**.

| Item | Used by | Used for |
|---|---|---|
| Routescan free explorer API ([site](https://routescan.io)) | lookalike | a wallet's history on Ethereum and Avalanche C-Chain |
| Tenderly public gateway, Flashbots RPC, Blast public API, BNB Chain dataseed, Ava Labs RPC, dRPC | payee | a second reading when one of the first two providers fails |
| ENS contracts on Ethereum ([documentation](https://docs.ens.domains)) | payee | public on-chain name records |
