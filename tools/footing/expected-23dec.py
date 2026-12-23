# Expected answers for apex and www addresses: the five organisations of the brief and ten not used before. Written and committed
# BEFORE the miner could answer them. It shares no code with the miner: Google's resolver instead of Cloudflare's, and Python's
# own address matching against the lists AWS and Cloudflare publish. Same author, drafted with AI, so not independent testing.
import ipaddress, json, urllib.request

UA = {"user-agent": "research-client/1.0"}
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read().decode()

BRIEF = ["woolworths.com.au", "auspost.com.au", "nab.com.au", "bunnings.com.au", "homeaffairs.gov.au"]
NEW = ["optus.com.au", "virginaustralia.com", "agl.com.au", "originenergy.com.au", "seek.com.au",
       "abs.gov.au", "suncorp.com.au", "bendigobank.com.au", "canva.com", "deakin.edu.au"]

aws = json.loads(get("https://ip-ranges.amazonaws.com/ip-ranges.json"))
listed = [(ipaddress.ip_network(p.get("ip_prefix") or p["ipv6_prefix"]), p["service"], p["region"]) for p in aws["prefixes"] + aws["ipv6_prefixes"]]
cloudflare = [ipaddress.ip_network(n) for v in ("v4", "v6") for n in get(f"https://www.cloudflare.com/ips-{v}").split()]
EDGE = {"CLOUDFRONT", "CLOUDFRONT_ORIGIN_FACING", "GLOBALACCELERATOR"}

def label(address):
    ip = ipaddress.ip_address(address)
    hits = [(n, s, r) for n, s, r in listed if ip.version == n.version and ip in n]
    if hits:
        region = max(hits, key=lambda h: h[0].prefixlen)[2]
        return "Amazon edge" if region == "GLOBAL" or any(s in EDGE for _, s, _ in hits) else f"Amazon {region}"
    if any(ip.version == n.version and ip in n for n in cloudflare):
        return "Cloudflare edge"
    return "unknown"

def addresses(name):
    out = []
    for rtype, code in (("A", 1), ("AAAA", 28)):
        reply = json.loads(get(f"https://dns.google/resolve?name={name}&type={rtype}"))
        out += [a["data"] for a in reply.get("Answer", []) if a["type"] == code]
    return out

# What an outage of AWS Sydney would mean for one web address, from its labels alone.
def sydney(labels):
    if not labels:
        return "no address"
    if labels == ["Amazon ap-southeast-2"]:
        return "full"
    if "Amazon ap-southeast-2" in labels:
        return "reduced"
    if any(l.endswith("edge") or l == "unknown" for l in labels):
        return "unknown"
    return "none found"

out = {"read_with": "dns.google", "aws_list": aws["createDate"], "hostnames": {}}
for domain in BRIEF + NEW:
    for host in (domain, f"www.{domain}"):
        labels = sorted({label(a) for a in addresses(host)})
        out["hostnames"][host] = {"providers": labels, "aws_sydney_outage": sydney(labels)}
        print(f"{host:28} {labels} -> {sydney(labels)}")
json.dump(out, open("tools/footing/expected-23dec.json", "w", encoding="utf8", newline="\n"), indent=1)
