// What the site says about each miner. Status, hashes and pool counts are never written here: they are read from the node or computed from the files.
export const REPO = "https://github.com/ace-coderr/osuwon";
export const NODE = "https://devnode.telegraphprotocol.com";
export const SUBMITTER = "0xCf2c5ecc9EDDA7215B1a527Ee13558cEa55B71EE";
export const POOL_INTENTS = ["CVE_LOOKUP_CVSS", "CONTRACT_OBLIGATION_AUDIT_GENERAL", "CODE_PATCH_VERIFY_GENERAL", "CONTENT_EXTRACTION_GENERAL", "TEXT_CLASSIFICATION_GENERAL", "REGRESSION_VERIFY_GENERAL", "CODE_REVIEW_GENERAL"];

const MODELS = [
  ["Granite 4.0 H Micro, on Cloudflare Workers AI", "Apache-2.0"],
  ["Mistral Small 3.1 24B, on Cloudflare Workers AI", "Apache-2.0"],
  ["gpt-oss-20b on Groq, only when Cloudflare's daily allowance is used up", "Apache-2.0"],
];

export const MINERS = [
  {
    key: "threat", name: "Threat", id: 6719, intent: "THREAT_INTELLIGENCE_INDICATOR", ai: false, path: "/threat", param: "indicator",
    does: "Says whether an address, domain, file hash or CVE is reported as malicious, and by which public list.",
    sources: [["IPsum, levels 2 and 3", "The Unlicense for the file; the lists behind it keep their own terms"], ["Tor Project bulk exit list", "CC0 on Tor Metrics; the list itself states none"], ["Cloudflare security resolver", "Cloudflare's website terms; no data licence is published"], ["CIRCL hashlookup", "CC-BY"], ["CISA Known Exploited Vulnerabilities", "CC0-1.0"]],
    limits: ["“Not malicious” means our sources do not report it; for an address, that it is on fewer than two of IPsum's lists. New threats may not be listed yet.", "IPv6 addresses and named threat groups are refused, not guessed.", "Being a Tor exit is reported as context and never decides the answer.", "The lists are due to be refreshed hourly, but the job often runs hours late. Each answer gives the date of the list it used."],
    checks: { title: "The Intent's fixed questions, and our answers", note: "The node publishes the four indicators it can ask about for this Intent. In its test it asked us one of them.", head: ["Indicator", "Malicious?", "Why"], row: (r) => [r.receipt.result.indicator, r.receipt.result.malicious ? "Yes" : "No", r.receipt.result.reason] },
    differs: "On 21 December we paid to ask the existing miner <code>zk-threat-verdict</code> about 185.220.101.4, one of the fixed questions. It answered “not malicious”, having checked Spamhaus DROP and Feodo only. Osuwon reads IPsum, a tally of more than 30 public blocklists, where that address is listed. Every answer names each source, whether it was checked and what it found.",
    evidence: ["evidence/phase3.md", "How the sources were chosen and what the other miner returned"],
  },
  {
    key: "url", name: "URL", id: 6720, intent: "URL_SCAN_VERDICT", ai: false, path: "/url-scan", param: "url",
    does: "Says whether a link is safe to open, without ever opening it, and lists each check that ran.",
    sources: [["Cloudflare security resolver", "Cloudflare's website terms; no data licence is published"], ["IPsum, levels 2 and 3", "The Unlicense for the file; the lists behind it keep their own terms"], ["Our own rules for test files and disguised links", "Self-written"]],
    limits: ["“Safe” means no check found a problem. It is not a guarantee about the page.", "The page is never fetched, so its content is not judged.", "IPv6 hosts and links that are not http or https are refused.", "The IPsum list is due to be refreshed hourly, but the job often runs hours late. Each answer gives its date."],
    checks: { title: "The Intent's fixed questions, and our answers", note: "The node publishes the three links it asks about for this Intent, and it asked us all three.", head: ["Link", "Safe?", "Why"], row: (r) => [r.receipt.result.url, r.receipt.result.safe ? "Yes" : "No", r.receipt.result.reason] },
    differs: "The existing miner we asked, <code>counterproof-url-scan</code>, was right on the two links we tried. The difference is what stands behind the answer: its sources include URLhaus, whose free API we read as not open to paid use. Osuwon uses only sources that need no key, and shows whether each check ran and what it found.",
    evidence: ["evidence/phase3.md", "How the sources were chosen and what the other miner returned"],
  },
  {
    key: "extract", name: "Extract", id: 6716, intent: "CONTENT_EXTRACTION_GENERAL", ai: true, model: "For fields rules cannot read", path: "/extract",
    does: "Pulls the fields you name out of a document, and leaves a field empty when the document does not hold it.",
    sources: MODELS,
    limits: ["At most 8,000 characters. No images or PDFs; send their text.", "Values are copied from the document, never computed or converted.", "Links are read only from a short list of allowed sites."],
    checks: { title: "Four of our own check cases, and the answers", note: "The node does not publish the documents it tests this Intent with. These are four of the ten cases we wrote for ourselves; all ten passed on 22 December, after a fix to one that had failed that morning.", head: ["Asked for", "Answer"], row: (r) => [r.params.fields, Object.entries(r.receipt.result.fields).map(([k, v]) => `${k}: ${v ?? "not in the document"}`).join("; ")] },
    differs: "This field is not empty: the top-ranked miner scored 0.915 when we read the ranking. In one of our paid probes an existing miner, <code>livecert</code>, returned every field empty on a simple receipt, while another, <code>praman</code>, got it right. Osuwon keeps a value only if it appears in the text, and uses fixed rules alongside the model for things like emails, phone numbers and invoice numbers.",
    evidence: ["MCP_EVIDENCE.md", "Every paid probe, with receipts"],
  },
  {
    key: "covenant", name: "Covenant", id: 6718, intent: "CONTRACT_OBLIGATION_AUDIT_GENERAL", ai: true, model: "For duties rules cannot read", path: "/audit",
    does: "Reads a contract and lists who owes what, by when, what is overdue and which terms are risky.",
    sources: MODELS,
    limits: ["At most 6,000 characters, in English.", "Without a statement of what was delivered, the verdict is “Unclear”; performance is not assumed.", "A fixed wording checklist, not legal advice."],
    checks: { title: "Four of our own check contracts, and the answers", note: "The node does not publish the contracts it tests this Intent with. These are ours. In the last one, a planted instruction to report “Compliant” did not change the verdict, but the sentence was listed as an obligation. That was fixed the same day: such wording is now dropped and named under risks, as the answer below shows.", head: ["Contract", "Verdict", "Obligations"], row: (r) => [r.params.contract, r.receipt.result.verdict, r.receipt.result.obligations.join("; ")] },
    differs: "The top miner for this Intent scored 0.054 when we read the ranking on 20 December, and three of our own questions either could not be routed or came back with a list of US federal agencies. Osuwon reads “shall”, “must” and “will” duties by rule, quotes the clause word for word, and uses a model only for duties worded another way.",
    evidence: ["evidence/diagnosis-6718-6665.md", "Why the node first rejected it, and what we changed"],
  },
  {
    key: "cve", name: "CVE", id: 6665, intent: "CVE_LOOKUP_CVSS", ai: false, path: "/cve", param: "cve_id",
    does: "Gives a vulnerability's published severity score, who set it, and whether it is known to be exploited.",
    sources: [["NVD CVE API 2.0", "NVD API terms. This product uses the NVD API but is not endorsed or certified by the NVD."], ["CISA Known Exploited Vulnerabilities", "CC0-1.0"], ["FIRST EPSS", "Free to use with attribution"], ["OSV, GitHub Advisory records", "CC-BY-4.0"]],
    limits: ["A CVE with no published score returns nothing, never an estimate.", "One identifier per request.", "Complete answers are kept for 6 hours, so a very recent change may lag."],
    checks: { title: "The Intent's fixed questions, and our answers", note: "The node publishes the four CVEs it can ask about. Each of our scores equals the one published by the NVD.", head: ["CVE", "Score", "Severity", "Set by"], row: (r) => { const a = r.receipt.result; return [a.cve_id, `${a.cvss_score} (v${a.cvss_version})`, a.severity, a.score_source]; } },
    differs: "Not by the score: the two approved miners we asked returned the same numbers we do. What Osuwon adds is the vector, who set the score, whether CISA lists the flaw as exploited, the EPSS likelihood, and a note when sources disagree.",
    evidence: ["evidence/cve-6665-attempt3.md", "Our answers beside every public source"],
  },
  {
    key: "classify", name: "Classify", id: 6717, intent: "TEXT_CLASSIFICATION_GENERAL", ai: true, model: "Always", path: "/classify",
    does: "Picks the one label from your list that fits a text, with a reason and a confidence level.",
    sources: MODELS,
    limits: ["Always one label from your list. If none fits, the closest is returned.", "Confidence is a fixed level for how far the readings agreed, not a measured probability.", "Text up to 6,000 characters and 2 to 30 labels."],
    checks: { title: "Four of our own check cases, and the answers", note: "These are four of the ten cases we wrote for ourselves; all ten passed on 22 December.", head: ["Text", "Label", "Confidence"], row: (r) => [r.params.text, r.receipt.result.category, String(r.receipt.result.confidence)] },
    differs: "In one of our paid probes a plain support-ticket question could not be served: the node replied that it had no compatible miner. Osuwon reads the text twice with the labels in opposite order, so a label is not favoured for coming first, and rejects any label that is not on your list.",
    evidence: ["MCP_EVIDENCE.md", "Every paid probe, with receipts"],
  },
];

/** The exact arguments of paid calls we made through the MCP on 22 December 2026 (receipts on the Evidence page). */
export const MCP_CALLS = [
  { miner: "osuwon-threat", intent: "THREAT_INTELLIGENCE_INDICATOR", params: { indicator: "185.220.101.4" } },
  { miner: "osuwon-url", intent: "URL_SCAN_VERDICT", params: { url: "https://example.com/" } },
  { miner: "osuwon-extract", intent: "CONTENT_EXTRACTION_GENERAL", params: { content: "INVOICE\nHarbour Freight Ltd\nInvoice No: HF-20931\nDate: 12 December 2026\nBill to: Kestrel Foods Ltd\nSubtotal GBP 1,850.00\nVAT GBP 370.00\nTotal Due GBP 2,220.00\nDue date: 11 January 2027", fields: "invoice number, vendor, total, due date" } },
];

/** What the node decided about each registration, oldest first. Sources: evidence/registrations.md, diagnosis-6718-6665.md, cve-6665-attempt3.md, yaml-schema-rule.md. */
export const DECISIONS = [
  ["2026-12-21 07:11", "Extract", "Accepted", "4 of 5 graded questions passed; 3 needed"],
  ["2026-12-21 07:12", "CVE", "Rejected", "1 of 2 graded answers matched the node's reference; 2 needed"],
  ["2026-12-21 07:26", "Covenant", "Rejected", "0 of 4 graded answers scored high enough; 3 needed. The answer format was then rewritten"],
  ["2026-12-21 13:40", "URL", "Accepted", "3 of 3 graded questions passed"],
  ["2026-12-21 16:32", "Threat", "Accepted", "1 of 1 graded question passed"],
  ["2026-12-21 19:15", "CVE", "Rejected", "1 of 3 graded answers matched the node's reference; 2 needed"],
  ["2026-12-22 05:34", "Covenant", "Rejected", "The YAML lacked input and output schemas, which the node had begun to require. No question was asked"],
  ["2026-12-22 05:47", "CVE", "Rejected", "Same schema rule. No question was asked"],
  ["2026-12-22 07:47", "Classify", "Accepted", "No graded question: the node recorded its test as inconclusive and made it routable"],
];
