# Expected answers for ten organisations and ten DNS questions not used while building, written from records read through Google's resolver
# (Resolve-DnsName and dns.google) BEFORE the miner was run on them. Providers are what a person reads from each record, whether or not
# the miner's list knows them; "unknown" is a record whose operator the records do not tell.
import json, urllib.request
E = lambda dns, mail, web, spf, txt: {"dns": dns, "mail": mail, "web": web, "spf": spf, "verification": txt}
orgs = {
 "coles.com.au": E(["Akamai"], ["Mimecast"], ["Imperva"], ["Salesforce", "Mimecast"], ["Apple", "GlobalSign", "SAP", "Imperva", "OneTrust", "Microsoft", "Miro", "Cisco", "Docusign", "Google", "Figma", "Jamf", "Coursera", "Zscaler", "Atlassian", "Adobe", "Sinch"]),
 "telstra.com.au": E(["Akamai", "Telstra"], ["unknown"], ["Amazon"], [], ["QuoVadis", "Google", "Meta"]),
 "qantas.com": E(["Akamai"], ["Proofpoint"], ["Akamai"], ["Proofpoint"], ["Amazon", "Microsoft", "Meta"]),
 "commbank.com.au": E(["Amazon"], ["Microsoft"], ["Cloudflare"], ["Microsoft", "Aventri"], ["Microsoft"]),
 "westpac.com.au": E(["Amazon"], ["Microsoft"], ["Amazon"], ["Microsoft"], ["Salesforce", "Adobe", "Flexera", "Atlassian", "Google", "Apple", "Canva", "OpenAI", "Microsoft", "Cisco", "Figma", "Jamf", "Anthropic"]),
 "anz.com.au": E(["Akamai"], [], ["Imperva"], [], ["Meta", "GlobalSign", "Google"]),
 "ato.gov.au": E(["Akamai"], ["unknown"], ["Akamai"], ["Campaign Monitor", "Amazee.io", "Amazon"], ["Apple", "Cisco", "Uber", "Tencent"]),
 "medibank.com.au": E(["unknown"], ["Proofpoint"], ["Amazon"], ["Proofpoint"], ["SAP", "Loom", "Microsoft", "Miro", "Meta", "OneTrust", "GlobalSign", "Apple", "Atlassian", "Google", "Postman", "Cisco", "Docusign"]),
 "tollgroup.com": E(["Akamai"], ["Microsoft"], ["Cloudflare"], ["Microsoft", "Valimail", "Salesforce"], ["Salesforce", "Adobe", "Anthropic", "Smartsheet", "Microsoft", "Meta", "Apple", "Atlassian"]),
 "transurban.com": E(["Amazon"], ["Proofpoint"], ["Imperva"], ["Proofpoint", "Microsoft"], ["VMware", "Miro", "Docusign", "Apple", "GlobalSign", "Atlassian", "Google", "HubSpot", "Gauntlet", "Meta", "Cisco"]),
}
# A seven-day Akamai outage: (name lookup, website, incoming email)
W, P, T, N = "wholly", "partly", "through name lookup", "no record of reliance"
akamai = {"coles.com.au": (W, T, T), "telstra.com.au": (P, N, N), "qantas.com": (W, W, T), "commbank.com.au": (N, N, N), "westpac.com.au": (N, N, N),
          "anz.com.au": (W, T, N), "ato.gov.au": (W, W, T), "medibank.com.au": (N, N, N), "tollgroup.com": (W, T, T), "transurban.com": (N, N, N)}
questions = [("iana.org", "AAAA"), ("iana.org", "CAA"), ("wikipedia.org", "NS"), ("gov.au", "SOA"), ("_dmarc.telstra.com.au", "TXT"),
             ("www.qantas.com", "CNAME"), ("example.com", "SRV"), ("8.8.8.8", "PTR"), ("no-such-host-osuwon-check.com", "A"), ("anz.com.au", "MX")]
TYPES = {"A": 1, "NS": 2, "CNAME": 5, "SOA": 6, "PTR": 12, "MX": 15, "TXT": 16, "AAAA": 28, "SRV": 33, "CAA": 257}
dns = []
for name, rtype in questions:
    asked = "8.8.8.8.in-addr.arpa" if rtype == "PTR" else name
    reply = json.load(urllib.request.urlopen(f"https://dns.google/resolve?name={asked}&type={rtype}", timeout=20))
    dns.append({"name": name, "record_type": rtype, "has_record": any(a["type"] == TYPES[rtype] for a in reply.get("Answer", []))})
json.dump({"organisations": orgs, "akamai_7d": akamai, "questions": dns}, open("tools/footing/expected-22dec.json", "w", encoding="utf8", newline="\n"), indent=1)
print([(q["name"], q["record_type"], q["has_record"]) for q in dns])
