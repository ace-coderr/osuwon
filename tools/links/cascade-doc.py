# Writes docs/cascade.md: every Osuwon miner that helps a dependency tool, with real replies read from the live endpoints.
import json, sys, urllib.request
from datetime import datetime, timezone
sys.stdout.reconfigure(encoding="utf8")
W = "https://osuwon-{}.ace-won.workers.dev{}"

def get(slug, path):
    with urllib.request.urlopen(urllib.request.Request(W.format(slug, path), headers={"user-agent": "osuwon-docs/1.0"}), timeout=60) as r:
        return json.load(r)

def pick(d, keys):
    r = d["result"]
    return {k: r[k] for k in keys if k in r}

def block(slug, path, shown):
    url = W.format(slug, path)
    return f"```\nGET {url}\n```\n```json\n{json.dumps(shown, indent=1, ensure_ascii=False)}\n```\n"

def call(slug, path, payload):
    return "```json\ntelegraph_ask_miner " + json.dumps({"miner": f"osuwon-{slug}", "endpoint": path, "method": "GET", "payload": payload}) + "\n```\n"

rec = get("footing", "/footing?name=example.com&record_type=MX")
split = get("footing", "/footing?domains=bunnings.com.au")
syd = get("footing", "/footing?domains=seek.com.au,bunnings.com.au&provider=AWS%20Sydney&duration=24h")
prov = get("footing", "/footing?domains=nab.com.au,auspost.com.au&provider=Microsoft")
out = get("footing", "/footing?domains=nab.com.au,homeaffairs.gov.au&provider=Akamai&duration=7d")
imp = get("footing", "/footing?organisation=Woolworths%20Group")
rew = get("footing", "/footing?incident=yotpo-2026-12&as_of=2026-12-10")
rew2 = get("footing", "/footing?incident=bazaarvoice-2026-11&as_of=2026-11-24")
woo = get("footing", "/footing?incident=woolworths-2026-12")
threat = get("threat", "/threat?indicator=cloudflare.com")
url = get("url", "/url-scan?url=https://www.iana.org/help/example-domains")
cert = get("cert", "/cert?host=nab.com.au")
cve = get("cve", "/cve?cve_id=CVE-2021-44228")

inghams = get("footing", "/footing?organisation=Inghams")
coles = get("footing", "/footing?organisation=Coles")
metcash = get("footing", "/footing?organisation=Metcash")
org = out["result"]["outage"]["organisations"][0]
def brief(d):
    return {"order": d["order"], "organisation": d["organisation"], "path": [p["reads"] for p in d["path"]], "effect": d["effect"], "proof": {k: d["path"][-1][k] for k in ("supplies", "source_url", "document_date", "status")}}

exposed = {"reason": imp["result"]["reason"], "relies_on_it": [brief(d) for d in imp["result"]["relies_on_it"]], "sells_to_it": [brief(d) for d in imp["result"]["sells_to_it"][:2]]}
cov = imp["result"]["coverage"]
third = next(d for d in imp["result"]["sells_to_it"] if d["order"] == 3)
sizes = [(n, len(d["result"]["relies_on_it"]), len(d["result"]["sells_to_it"]), max((x["order"] for x in d["result"]["relies_on_it"] + d["result"]["sells_to_it"]), default=0))
         for n, d in (("Woolworths", imp), ("Inghams", inghams), ("Coles", coles), ("Metcash", metcash))]
reach = "\n".join(f"| `{n}` | {r} | {t} | {o} |" for n, r, t, o in sizes)

doc = f"""# Osuwon miners for a dependency tool

Written for builders of tools that map who depends on what, and what a disruption could reach. Replies below were read from the live endpoints on {datetime.now(timezone.utc):%d %B %Y} and are cut to the fields named; each full reply also has `sources`, `limits`, `generated_at` and a `sha256` receipt. Browsers may call Footing directly (CORS).

**A dependency is possible exposure, not evidence of an attack, outage or loss.**

## Footing: shared providers, simulated outage, disclosed links

`https://osuwon-footing.ace-won.workers.dev/footing` (GET). **Registered on Telegraph (No. 7039): live.** The node made it routable without a graded question ("could not be validated on our side within 24h0m0s (last cause: grade_error)"); the network has scored it since (epoch 266). We have called it once by name through Telegraph ([MCP_EVIDENCE.md](../MCP_EVIDENCE.md), section 13). Its Telegraph question is the DNS record one; the dependency questions are extra parameters of the same endpoint.

### A DNS record
Inputs: `name`, `record_type`.

{block("footing", "/footing?name=example.com&record_type=MX", pick(rec, ["has_record", "records", "ttl", "read_at"]))}
### Who depends on a provider, from public DNS
Inputs: `domains` (1 to 6), `provider`.

{block("footing", "/footing?domains=nab.com.au,auspost.com.au&provider=Microsoft", pick(prov, ["summary", "provider_query"]))}
### A simulated outage
Inputs: `domains`, `provider`, `duration` (`24h`, `7d`, `30d`). Every result is marked `simulated`.

{block("footing", "/footing?domains=nab.com.au,homeaffairs.gov.au&provider=Akamai&duration=7d", {"label": out["result"]["outage"]["label"], "summary": out["result"]["outage"]["summary"], "first_organisation": {"domain": org["domain"], "services": [{k: s[k] for k in ("service", "exposure", "effect")} for s in org["services"]]}})}
### Apex and www, apart
A domain and its `www` name can sit with different providers, so each is read and every record and map link carries its `hostname`. Builder **onchaindc** pointed this out on `bunnings.com.au`: the apex answers at an address they report as Azure, while `www` goes to Cloudflare. The miner now shows both. It reports the apex as `unknown`, because Azure's address list is not used (Microsoft's terms do not clearly allow it); the Azure reading is onchaindc's, not this miner's.

{block("footing", "/footing?domains=bunnings.com.au", {"web_addresses": [{k: r.get(k) for k in ("hostname", "record_type", "record", "provider", "region", "range", "note") if r.get(k) is not None} for r in split["result"]["organisations"][0]["records"] if r["record_type"] in ("A", "AAAA")]})}
### Legal Entity Identifiers
An organisation carries `lei` where one was checked against GLEIF's API (CC0): Woolworths Group, Endeavour Group and Inghams Group, whose registration is listed as lapsed. **Anthony** (Countersign) suggested the three identifiers.

### One AWS region, such as Sydney
`provider=AWS Sydney` counts only addresses AWS itself lists in `ap-southeast-2`. A site behind a CDN may still run on AWS Sydney unseen, so "none found" is not "safe". Addresses are matched to the ranges AWS and Cloudflare publish; CDN and global ranges are `edge`, never a city.

{block("footing", "/footing?domains=seek.com.au,bunnings.com.au&provider=AWS%20Sydney&duration=24h", {"summary": syd["result"]["outage"]["summary"], "web": [{k: s[k] for k in ("hostname", "exposure")} for o in syd["result"]["outage"]["organisations"] for s in o["services"] if s["service"] == "website"]})}
### Disclosed supplier and customer links
Inputs: `organisation` (a name or a service), `depth` (1 to 3).

Two lists, never mixed: `relies_on_it` (who buys from the organisation, then who buys from them) and `sells_to_it` (who sells to it, then who sells to them). A path keeps one direction. `sells_to_it` is cut to two entries below.

The site draws this answer as a [supplier map](https://ace-coderr.github.io/osuwon/map/?company=Woolworths); `?company=` takes a name.

{block("footing", "/footing?organisation=Woolworths%20Group", {**exposed, "coverage": {k: cov[k] for k in ("links_held", "organisations", "current", "unclear", "historical")}})}
`map` in every dependency reply is `{{"nodes": [{{"id","type","name"}}], "links": [{{"from","to","relation","strength"}}]}}`, ready to draw. The whole list of links is [`miners/osuwon-footing/src/links.json`](../miners/osuwon-footing/src/links.json).

### A second and third step
`depth` is 3 unless you ask for less. Each entry has `order` (1 to 3) and `path`, one recorded link for each step, with its quote, URL, document date and status. To draw a chain, follow `path` from the organisation you asked about outwards.

{block("footing", "/footing?organisation=Woolworths", {"order": third["order"], "organisation": third["organisation"], "path": [{k: p[k] for k in ("reads", "supplies", "document_date", "status", "source_url")} for p in third["path"]]})}
That chain is a true chain of supply statements, not one of goods: Lodestone Energy supplies Inghams' **New Zealand** sites, so it says nothing about what reaches Woolworths in Australia. Read `supplies` on every step before drawing a conclusion from a chain.

What each name returns today:

| `organisation` | Relies on it | Sells to it | Longest chain (steps) |
|---|---|---|---|
{reach}

- `status` is `current`, `unclear` or `historical`. A historical link is never followed; it is listed in `ended_links_not_followed`. An unclear one is followed and keeps its mark: decide for yourself whether to draw it.
- A name is matched whole, by the name held or a listed everyday one (`Woolies`, `Coles`, `Domino's`); apostrophes and accents are ignored. A short name that could mean someone else (`Toll`, `Treasury`, `Uber`) is answered with `recognised: false` and the candidates in `similar_names`: choose one yourself. A name that is not held is also `recognised: false`, which means unknown, not no dependency.
- To take everything at once, [`cascade-pack.json`](cascade-pack.json) has `links`, every link held with its quote and URL, and `records`, the three incidents with Woolworths' second and third steps (`order`, `through`). The same as tables: [`cascade-pack.md`](cascade-pack.md).

### Rewind: what could have been seen before an incident
Inputs: `incident`, `as_of` (a date; only what was published by then is shown). Saved results only; an unknown incident gets "not available".

Scored, with the list and rules fixed before the run. The score is too small to say how well the method works:

{block("footing", "/footing?incident=yotpo-2026-12&as_of=2026-12-10", {"reason": rew["result"]["reason"], "score": rew["result"]["rewind"]["score"]})}
{block("footing", "/footing?incident=bazaarvoice-2026-11&as_of=2026-11-24", {"reason": rew2["result"]["reason"], "score": rew2["result"]["rewind"]["score"]})}
Not scored, because the links were collected after the attack:

{block("footing", "/footing?incident=woolworths-2026-12", {"reason": woo["result"]["reason"], "label": woo["result"]["rewind"]["label"], "scored": woo["result"]["rewind"]["scored"]})}
**Limits.** Public DNS shows only part of what an organisation uses. The link list holds {cov["links_held"]} links and is far from complete: a missing link does not mean no dependency. A chain of links does not show that a problem passes along it. An effect is `unknown` unless a source states one. Names are matched exactly or by a listed alias. 30 requests a minute.

## Threat: is a domain or address listed
`https://osuwon-threat.ace-won.workers.dev/threat` · input `indicator` (IPv4, domain, URL, file hash or CVE id) · Telegraph id 6719.

{block("threat", "/threat?indicator=cloudflare.com", pick(threat, ["verdict", "malicious", "indicator_type", "reason"]))}
{call("threat", "/threat", {"indicator": "cloudflare.com"})}
Limits: absence from a list is not proof of safety; a domain is judged by one source.

## URL: does a link look dangerous
`https://osuwon-url.ace-won.workers.dev/url-scan` · input `url` · Telegraph id 6720.

{block("url", "/url-scan?url=https://www.iana.org/help/example-domains", pick(url, ["verdict", "safe", "host", "reason"]))}
{call("url", "/url-scan", {"url": "https://www.iana.org/help/example-domains"})}
Limits: the page is never fetched; a clean verdict means nothing known is wrong.

## Cert: a domain's certificate and when it ends
`https://osuwon-cert.ace-won.workers.dev/cert` · input `host` · registration state: see the [status page](https://ace-coderr.github.io/osuwon/).

{block("cert", "/cert?host=nab.com.au", pick(cert, ["verdict", "certificate_valid", "reason"]))}
{call("cert", "/cert", {"host": "nab.com.au"})}
Limits: revocation is not checked; port 443 only; hosts behind Cloudflare cannot all be read.

## CVE: how severe a vulnerability is, and whether it is being exploited
`https://osuwon-cve.ace-won.workers.dev/cve` · input `cve_id`. **Direct only:** its registration (6665) was rejected, so there is no Telegraph call.

{block("cve", "/cve?cve_id=CVE-2021-44228", pick(cve, ["cvss_score", "severity", "score_source", "published"]))}
Limits: base scores only; nothing here says an organisation runs the affected software.

## Extract: reading names out of a document
`https://osuwon-extract.ace-won.workers.dev/extract` · inputs `content`, `fields` · Telegraph id 6716. Tried on ten source passages for supplier, customer and what is supplied: all three right in 6, and supplier and customer swapped in 1. Do not use it to build links without reading each one ([results](../tools/links/extract-try.json)).
"""
open("docs/cascade.md", "w", encoding="utf8", newline="\n").write(doc)
print(len(doc))
