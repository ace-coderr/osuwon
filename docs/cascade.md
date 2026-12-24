# Osuwon miners for a dependency tool

Written for builders of tools that map who depends on what, and what a disruption could reach. Replies below were read from the live endpoints on 24 December 2026 and are cut to the fields named; each full reply also has `sources`, `limits`, `generated_at` and a `sha256` receipt. Browsers may call Footing directly (CORS).

**A dependency is possible exposure, not evidence of an attack, outage or loss.**

## Footing: shared providers, simulated outage, disclosed links

`https://osuwon-footing.ace-won.workers.dev/footing` (GET). **Registered on Telegraph (No. 7039): live.** The node made it routable without a graded question ("could not be validated on our side within 24h0m0s (last cause: grade_error)"); the network has scored it since (epoch 266). We have called it once by name through Telegraph ([MCP_EVIDENCE.md](../MCP_EVIDENCE.md), section 13). Its Telegraph question is the DNS record one; the dependency questions are extra parameters of the same endpoint.

### A DNS record
Inputs: `name`, `record_type`.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?name=example.com&record_type=MX
```
```json
{
 "has_record": true,
 "records": [
  "0 ."
 ],
 "ttl": 300,
 "read_at": "2026-12-24T18:24:47.011Z"
}
```

### Who depends on a provider, from public DNS
Inputs: `domains` (1 to 6), `provider`.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?domains=nab.com.au,auspost.com.au&provider=Microsoft
```
```json
{
 "provider_query": {
  "asked": "Microsoft",
  "recognised": true,
  "matched_as": [
   "Microsoft"
  ],
  "in_use_now": [
   "nab.com.au",
   "auspost.com.au"
  ],
  "authorised_to_send_email_only": [],
  "verification_record_only": [],
  "no_record_found": [],
  "not_answered": [],
  "domains": [
   {
    "domain": "nab.com.au",
    "answer": "in use now"
   },
   {
    "domain": "auspost.com.au",
    "answer": "in use now"
   }
  ]
 }
}
```

### A simulated outage
Inputs: `domains`, `provider`, `duration` (`24h`, `7d`, `30d`). Every result is marked `simulated`.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?domains=nab.com.au,homeaffairs.gov.au&provider=Akamai&duration=7d
```
```json
{
 "label": "simulated",
 "summary": "Simulated outage of Akamai lasting 7 days, on the stated assumptions. In the simulation, name lookup would fail for homeaffairs.gov.au. The website would be unreachable at www.nab.com.au, homeaffairs.gov.au and www.homeaffairs.gov.au. Incoming email would not be delivered for homeaffairs.gov.au.",
 "first_organisation": {
  "domain": "nab.com.au",
  "services": [
   {
    "service": "name lookup",
    "exposure": "none found",
    "effect": "Simulated: no NS record points at Akamai."
   },
   {
    "service": "website",
    "exposure": "unknown",
    "effect": "Simulated: no CNAME of nab.com.au points at Akamai, and 2.16.6.226 is in none of the range lists read (AWS and Cloudflare), so whose it is cannot be told."
   },
   {
    "service": "website",
    "exposure": "full",
    "effect": "Simulated: www.nab.com.au points through Akamai, so it cannot be reached for the 7 days. A browser may show a saved copy of some pages. If the organisation points the name elsewhere, resolvers follow once their cached copy of its own first record, www.nab.com.au to www.nab.com.au.edgekey.net, expires (TTL: 1552 seconds left in the resolver's cache when read)."
   },
   {
    "service": "incoming email",
    "exposure": "none found",
    "effect": "Simulated: no MX record points at Akamai."
   }
  ]
 }
}
```

### Apex and www, apart
A domain and its `www` name can sit with different providers, so each is read and every record and map link carries its `hostname`. Builder **onchaindc** pointed this out on `bunnings.com.au`: the apex answers at an address they report as Azure, while `www` goes to Cloudflare. The miner now shows both. It reports the apex as `unknown`, because Azure's address list is not used (Microsoft's terms do not clearly allow it); the Azure reading is onchaindc's, not this miner's.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?domains=bunnings.com.au
```
```json
{
 "web_addresses": [
  {
   "hostname": "bunnings.com.au",
   "record_type": "A",
   "record": "20.53.194.10",
   "note": "unknown: the address is in none of the range lists read"
  },
  {
   "hostname": "www.bunnings.com.au",
   "record_type": "A",
   "record": "104.18.38.239",
   "provider": "Cloudflare",
   "region": "edge",
   "range": {
    "prefix": "104.16.0.0/13",
    "service": "CLOUDFLARE",
    "region": null
   }
  },
  {
   "hostname": "www.bunnings.com.au",
   "record_type": "AAAA",
   "record": "2a06:98c1:3100::ac40:9511",
   "provider": "Cloudflare",
   "region": "edge",
   "range": {
    "prefix": "2a06:98c0::/29",
    "service": "CLOUDFLARE",
    "region": null
   }
  }
 ]
}
```

### Legal Entity Identifiers
An organisation carries `lei` where one was checked against GLEIF's API (CC0): Woolworths Group, Endeavour Group and Inghams Group, whose registration is listed as lapsed. **Anthony** (Countersign) suggested the three identifiers.

### One AWS region, such as Sydney
`provider=AWS Sydney` counts only addresses AWS itself lists in `ap-southeast-2`. A site behind a CDN may still run on AWS Sydney unseen, so "none found" is not "safe". Addresses are matched to the ranges AWS and Cloudflare publish; CDN and global ranges are `edge`, never a city.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?domains=seek.com.au,bunnings.com.au&provider=AWS%20Sydney&duration=24h
```
```json
{
 "summary": "Simulated outage of AWS Sydney lasting 24 hours, on the stated assumptions. The website would be unreachable at seek.com.au. Where these run is not visible: www.seek.com.au, bunnings.com.au and www.bunnings.com.au. A site behind a CDN may still run on AWS Sydney unseen, so \"none found\" is not \"safe\".",
 "web": [
  {
   "hostname": "seek.com.au",
   "exposure": "full"
  },
  {
   "hostname": "www.seek.com.au",
   "exposure": "unknown"
  },
  {
   "hostname": "bunnings.com.au",
   "exposure": "unknown"
  },
  {
   "hostname": "www.bunnings.com.au",
   "exposure": "unknown"
  }
 ]
}
```

### Disclosed supplier and customer links
Inputs: `organisation` (a name or a service), `depth` (1 to 3).

Two lists, never mixed: `relies_on_it` (who buys from the organisation, then who buys from them) and `sells_to_it` (who sells to it, then who sells to them). A path keeps one direction. `sells_to_it` is cut to two entries below.

The site draws this answer as a [supplier map](https://ace-coderr.github.io/osuwon/map/?company=Woolworths); `?company=` takes a name.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?organisation=Woolworths%20Group
```
```json
{
 "reason": "Woolworths Group. Relies on it: Endeavour Group (technology systems and other key services). Sells to it: RELEX Solutions (replenishment planning software), Pine Labs (gift card technology platform (Qwikcilver)), KNAPP (warehouse automation), Inghams (poultry), Google Cloud (agentic AI shopping platform (Gemini Enterprise for Custo...), Americold (temperature-controlled warehousing). Further along the same direction: Aviagen (2 steps, through Inghams), Amcor (2 steps, through Inghams), Visy (2 steps, through Inghams), Multiquip Transport (2 steps, through Inghams), Lodestone Energy (2 steps, through Inghams), Coupa (2 steps, through Inghams), JD Refrigerated Transport (2 steps, through Inghams), Trina Solar (3 steps, through Inghams, then Lodestone Energy). A link does not show that a disruption reaches either side; its effect is unknown where no source says.",
 "relies_on_it": [
  {
   "order": 1,
   "organisation": "Endeavour Group",
   "path": [
    "Endeavour Group relies on Woolworths Group"
   ],
   "effect": "unknown",
   "proof": {
    "supplies": "technology systems and other key services",
    "source_url": "https://cdn.prod.website-files.com/69411b50da307126bedceb2b/6a8b78f8909c47b86b4e4272_8f6de2a6e99043d52befecadd676e820_2026%20Endeavour%20Group%20Appendix%204E%20and%20Pre%20Financial%20Statements%2024%20August%202026.pdf",
    "document_date": "2026-08-24",
    "status": "current"
   }
  }
 ],
 "sells_to_it": [
  {
   "order": 1,
   "organisation": "RELEX Solutions",
   "path": [
    "RELEX Solutions sells to Woolworths Group"
   ],
   "effect": "unknown",
   "proof": {
    "supplies": "replenishment planning software",
    "source_url": "https://www.relexsolutions.com/news/relex-chosen-by-woolworths-group-to-modernise-replenishment-platform/",
    "document_date": "2025-04-14",
    "status": "current"
   }
  },
  {
   "order": 1,
   "organisation": "Pine Labs",
   "path": [
    "Pine Labs sells to Woolworths Group"
   ],
   "effect": "unknown",
   "proof": {
    "supplies": "gift card technology platform (Qwikcilver)",
    "source_url": "https://www.pinelabs.com/media-analyst/pine-labs-extends-five-year-technology-partnership-with-woolworths-group",
    "document_date": "2026-09-28",
    "status": "current"
   }
  }
 ],
 "coverage": {
  "links_held": 93,
  "organisations": 93,
  "current": 85,
  "unclear": 7,
  "historical": 1
 }
}
```

`map` in every dependency reply is `{"nodes": [{"id","type","name"}], "links": [{"from","to","relation","strength"}]}`, ready to draw. The whole list of links is [`miners/osuwon-footing/src/links.json`](../miners/osuwon-footing/src/links.json).

### A second and third step
`depth` is 3 unless you ask for less. Each entry has `order` (1 to 3) and `path`, one recorded link for each step, with its quote, URL, document date and status. To draw a chain, follow `path` from the organisation you asked about outwards.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?organisation=Woolworths
```
```json
{
 "order": 3,
 "organisation": "Trina Solar",
 "path": [
  {
   "reads": "Inghams sells to Woolworths Group",
   "supplies": "poultry",
   "document_date": "2025-08-22",
   "status": "current",
   "source_url": "https://inghams.com.au/wp-content/uploads/2026/09/2025-Inghams-Annual-Report-For-website-v2.pdf"
  },
  {
   "reads": "Lodestone Energy sells to Inghams",
   "supplies": "renewable electricity for New Zealand-operated sites",
   "document_date": "2026-05-19",
   "status": "current",
   "source_url": "https://inghams.com.au/lodestone-energy-partnership-expands-across-the-nz-grower-network/"
  },
  {
   "reads": "Trina Solar sells to Lodestone Energy",
   "supplies": "solar panels for a solar farm being built in Hawke's Bay",
   "document_date": "2026-06-03",
   "status": "current",
   "source_url": "https://lodestone.co.nz/construction-set-to-begin-on-hawkes-bays-first-utility-scale-solar-farm/"
  }
 ]
}
```

That chain is a true chain of supply statements, not one of goods: Lodestone Energy supplies Inghams' **New Zealand** sites, so it says nothing about what reaches Woolworths in Australia. Read `supplies` on every step before drawing a conclusion from a chain.

What each name returns today:

| `organisation` | Relies on it | Sells to it | Longest chain (steps) |
|---|---|---|---|
| `Woolworths` | 1 | 14 | 3 |
| `Inghams` | 20 | 8 | 2 |
| `Coles` | 0 | 15 | 1 |
| `Metcash` | 14 | 12 | 3 |

- `status` is `current`, `unclear` or `historical`. A historical link is never followed; it is listed in `ended_links_not_followed`. An unclear one is followed and keeps its mark: decide for yourself whether to draw it.
- A name is matched whole, by the name held or a listed everyday one (`Woolies`, `Coles`, `Domino's`); apostrophes and accents are ignored. A short name that could mean someone else (`Toll`, `Treasury`, `Uber`) is answered with `recognised: false` and the candidates in `similar_names`: choose one yourself. A name that is not held is also `recognised: false`, which means unknown, not no dependency.
- To take everything at once, [`cascade-pack.json`](cascade-pack.json) has `links`, every link held with its quote and URL, and `records`, the three incidents with Woolworths' second and third steps (`order`, `through`). The same as tables: [`cascade-pack.md`](cascade-pack.md).

### Rewind: what could have been seen before an incident
Inputs: `incident`, `as_of` (a date; only what was published by then is shown). Saved results only; an unknown incident gets "not available".

Scored, with the list and rules fixed before the run. The score is too small to say how well the method works:

```
GET https://osuwon-footing.ace-won.workers.dev/footing?incident=yotpo-2026-12&as_of=2026-12-10
```
```json
{
 "reason": "Yotpo, December 2026. As of 2026-12-10, the supplier could be seen at 6 of the 150 shops on the blind list. Of the shops confirmed afterwards that had pages to read, 2 of 2 were found using everything published before 2026-12-10. 2 is too few to say how well this works. A supplier's widget on a page shows the shop used the supplier when the page was captured. It does not show the shop was breached.",
 "score": {
  "of": "blind list only; confirmed shops with at least one page read",
  "confirmed_with_pages": 2,
  "found": 2,
  "missed": 0,
  "confirmed_without_usable_pages": 0,
  "stated_not_affected": 0,
  "supplier_seen_across_list": "6 of 102 shops with a page read",
  "precision": "not scored: too few shops are stated not affected"
 }
}
```

```
GET https://osuwon-footing.ace-won.workers.dev/footing?incident=bazaarvoice-2026-11&as_of=2026-11-24
```
```json
{
 "reason": "Bazaarvoice, November 2026. As of 2026-11-24, the supplier could be seen at 20 of the 300 shops on the blind list. Of the shops confirmed afterwards that had pages to read, 1 of 2 were found using everything published before 2026-11-24. 2 is too few to say how well this works. A supplier's widget on a page shows the shop used the supplier when the page was captured. It does not show the shop was breached.",
 "score": {
  "of": "blind list only; confirmed shops with at least one page read",
  "confirmed_with_pages": 2,
  "found": 1,
  "missed": 1,
  "confirmed_without_usable_pages": 0,
  "stated_not_affected": 0,
  "supplier_seen_across_list": "20 of 215 shops with a page read",
  "precision": "not scored: too few shops are stated not affected"
 }
}
```

Not scored, because the links were collected after the attack:

```
GET https://osuwon-footing.ace-won.workers.dev/footing?incident=woolworths-2026-12
```
```json
{
 "reason": "Woolworths, December 2026. Not blind. These links were collected after the attack; the documents were published before it. As of 2026-12-04, documents already public recorded these relying on Woolworths Group: 1 (Endeavour Group); and selling to it: 6 (RELEX Solutions, Pine Labs, KNAPP, Inghams, Google Cloud, Americold). Reported afterwards: Endeavour Group (affected systems, 2026-12-10); Inghams (an earnings estimate, 2026-12-15). No later report was found for RELEX Solutions, Pine Labs, KNAPP, Google Cloud, Americold: unknown. No accuracy score.",
 "label": "Not blind. These links were collected after the attack; the documents were published before it.",
 "scored": false
}
```

**Limits.** Public DNS shows only part of what an organisation uses. The link list holds 93 links and is far from complete: a missing link does not mean no dependency. A chain of links does not show that a problem passes along it. An effect is `unknown` unless a source states one. Names are matched exactly or by a listed alias. 30 requests a minute.

## Threat: is a domain or address listed
`https://osuwon-threat.ace-won.workers.dev/threat` · input `indicator` (IPv4, domain, URL, file hash or CVE id) · Telegraph id 6719.

```
GET https://osuwon-threat.ace-won.workers.dev/threat?indicator=cloudflare.com
```
```json
{
 "verdict": "not_listed",
 "malicious": false,
 "indicator_type": "domain",
 "reason": "cloudflare.com is not blocked by Cloudflare's security resolver."
}
```

```json
telegraph_ask_miner {"miner": "osuwon-threat", "endpoint": "/threat", "method": "GET", "payload": {"indicator": "cloudflare.com"}}
```

Limits: absence from a list is not proof of safety; a domain is judged by one source.

## URL: does a link look dangerous
`https://osuwon-url.ace-won.workers.dev/url-scan` · input `url` · Telegraph id 6720.

```
GET https://osuwon-url.ace-won.workers.dev/url-scan?url=https://www.iana.org/help/example-domains
```
```json
{
 "verdict": "safe",
 "safe": true,
 "host": "www.iana.org",
 "reason": "No check flagged www.iana.org: 4 checks ran and none found a listing or a deceptive link."
}
```

```json
telegraph_ask_miner {"miner": "osuwon-url", "endpoint": "/url-scan", "method": "GET", "payload": {"url": "https://www.iana.org/help/example-domains"}}
```

Limits: the page is never fetched; a clean verdict means nothing known is wrong.

## Cert: a domain's certificate and when it ends
`https://osuwon-cert.ace-won.workers.dev/cert` · input `host` · registration state: see the [status page](https://ace-coderr.github.io/osuwon/).

```
GET https://osuwon-cert.ace-won.workers.dev/cert?host=nab.com.au
```
```json
{
 "verdict": "valid",
 "certificate_valid": true,
 "reason": "nab.com.au presents a certificate from DigiCert Inc, valid until 2027-06-02, and Cloudflare accepted it."
}
```

```json
telegraph_ask_miner {"miner": "osuwon-cert", "endpoint": "/cert", "method": "GET", "payload": {"host": "nab.com.au"}}
```

Limits: revocation is not checked; port 443 only; hosts behind Cloudflare cannot all be read.

## CVE: how severe a vulnerability is, and whether it is being exploited
`https://osuwon-cve.ace-won.workers.dev/cve` · input `cve_id`. **Direct only:** its registration (6665) was rejected, so there is no Telegraph call.

```
GET https://osuwon-cve.ace-won.workers.dev/cve?cve_id=CVE-2021-44228
```
```json
{
 "cvss_score": 10,
 "severity": "CRITICAL",
 "score_source": "NVD",
 "published": "2021-12-10"
}
```

Limits: base scores only; nothing here says an organisation runs the affected software.

## Extract: reading names out of a document
`https://osuwon-extract.ace-won.workers.dev/extract` · inputs `content`, `fields` · Telegraph id 6716. Tried on ten source passages for supplier, customer and what is supplied: all three right in 6, and supplier and customer swapped in 1. Do not use it to build links without reading each one ([results](../tools/links/extract-try.json)).
