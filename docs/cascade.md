# Osuwon miners for a dependency tool

Written for builders of tools that map who depends on what, and what a disruption could reach. Replies below were read from the live endpoints on 22 December 2026 and are cut to the fields named; each full reply also has `sources`, `limits`, `generated_at` and a `sha256` receipt. Browsers may call Footing directly (CORS).

**A dependency is possible exposure, not evidence of an attack, outage or loss.**

## Footing: shared providers, simulated outage, disclosed links

`https://osuwon-footing.ace-won.workers.dev/footing` (GET). **Not registered on Telegraph yet**, so there is no Telegraph call for it. When registered, its Telegraph question is the DNS record one; the dependency questions are extra parameters of the same endpoint.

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
 "ttl": 145,
 "read_at": "2026-12-22T22:33:16.914Z"
}
```

### Who depends on a provider, from public DNS
Inputs: `domains` (1 to 6), `provider`.

```
GET https://osuwon-footing.ace-won.workers.dev/footing?domains=nab.com.au,auspost.com.au&provider=Microsoft
```
```json
{
 "summary": "Microsoft: in use now at nab.com.au and auspost.com.au. A dependency is possible exposure, not evidence of an attack, outage or loss.",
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
    "answer": "in use now",
    "records": [
     {
      "layer": "incoming mail",
      "record_type": "MX",
      "name": "nab.com.au",
      "record": "10 nabcts.mail.protection.outlook.com.",
      "match": "nabcts.mail.protection.outlook.com",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "in use now",
      "ttl": 263,
      "read_at": "2026-12-22T22:33:17.629Z"
     },
     {
      "layer": "domain verification",
      "record_type": "TXT",
      "name": "nab.com.au",
      "record": "MS=B34886031F72F633E16587D4BB20E1EC5F83F5FD",
      "match": "ms=",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "verified at some point",
      "ttl": 263,
      "read_at": "2026-12-22T22:33:17.629Z",
      "also": [
       "MS=ms92727887"
      ]
     },
     {
      "layer": "email sending",
      "record_type": "SPF",
      "name": "mail1.nab.com.au",
      "record": "include:spf.protection.outlook.com",
      "match": "include:spf.protection.outlook.com",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "authorised to send email",
      "ttl": 264,
      "read_at": "2026-12-22T22:33:17.631Z",
      "via": [
       "nab.com.au",
       "mail1.nab.com.au"
      ]
     }
    ]
   },
   {
    "domain": "auspost.com.au",
    "answer": "in use now",
    "records": [
     {
      "layer": "incoming mail",
      "record_type": "MX",
      "name": "auspost.com.au",
      "record": "5 auspost-com-au.mail.protection.outlook.com.",
      "match": "auspost-com-au.mail.protection.outlook.com",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "in use now",
      "ttl": 1702,
      "read_at": "2026-12-22T22:33:17.629Z"
     },
     {
      "layer": "domain verification",
      "record_type": "TXT",
      "name": "auspost.com.au",
      "record": "MS=ms82491724",
      "match": "ms=",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "verified at some point",
      "ttl": 900,
      "read_at": "2026-12-22T22:33:17.632Z"
     },
     {
      "layer": "email sending",
      "record_type": "SPF",
      "name": "auspost.com.au",
      "record": "include:spf.protection.outlook.com",
      "match": "include:spf.protection.outlook.com",
      "provider": "Microsoft",
      "service": "Microsoft 365",
      "strength": "authorised to send email",
      "ttl": 900,
      "read_at": "2026-12-22T22:33:17.632Z"
     }
    ]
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
 "summary": "Simulated outage of Akamai lasting 7 days, on the stated assumptions. In the simulation, name lookup would fail for homeaffairs.gov.au. The website would be unreachable for nab.com.au and homeaffairs.gov.au. Incoming email would not be delivered for homeaffairs.gov.au.",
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
    "exposure": "full",
    "effect": "Simulated: www.nab.com.au points through Akamai, so it cannot be reached for the 7 days. A browser may show a saved copy of some pages. If the organisation points the name elsewhere, resolvers follow once their cached record expires (TTL: 1800 seconds left in the resolver's cache when read)."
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

### Disclosed supplier and customer links
Inputs: `organisation` (a name or a service), `depth` (1 to 3).

```
GET https://osuwon-footing.ace-won.workers.dev/footing?organisation=Inghams
```
```json
{
 "reason": "Recorded as depending on Inghams directly: Woolworths Group. At two steps: Endeavour Group. What a disruption would do is unknown where no source says.",
 "dependents": [
  {
   "order": 1,
   "organisation": "Woolworths Group",
   "effect": "unknown",
   "proof": {
    "supplier": "Inghams",
    "customer": "Woolworths Group",
    "supplies": "poultry",
    "quote": "The renewal of our multi-year supply agreement with Woolworths",
    "source_url": "https://inghams.com.au/wp-content/uploads/2026/09/2025-Inghams-Annual-Report-For-website-v2.pdf",
    "document_date": "2025-08-22",
    "status": "current"
   }
  },
  {
   "order": 2,
   "organisation": "Endeavour Group",
   "effect": "unknown",
   "proof": {
    "supplier": "Woolworths Group",
    "customer": "Endeavour Group",
    "supplies": "technology systems and other key services",
    "quote": "key dependencies on Woolworths Group and other outsourced providers who operate",
    "source_url": "https://cdn.prod.website-files.com/69411b50da307126bedceb2b/6a8b78f8909c47b86b4e4272_8f6de2a6e99043d52befecadd676e820_2026%20Endeavour%20Group%20Appendix%204E%20and%20Pre%20Financial%20Statements%2024%20August%202026.pdf",
    "document_date": "2026-08-24",
    "status": "current"
   }
  }
 ],
 "coverage": {
  "links_held": 36,
  "organisations": 38,
  "current": 31,
  "unclear": 4,
  "historical": 1
 }
}
```

`map` in every dependency reply is `{"nodes": [{"id","type","name"}], "links": [{"from","to","relation","strength"}]}`, ready to draw. The whole list of links is [`miners/osuwon-footing/src/links.json`](../miners/osuwon-footing/src/links.json).

**Limits.** Public DNS shows only part of what an organisation uses. The link list holds 36 links and is far from complete: a missing link does not mean no dependency. A chain of links does not show that a problem passes along it. An effect is `unknown` unless a source states one. Names are matched exactly or by a listed alias. 30 requests a minute.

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
