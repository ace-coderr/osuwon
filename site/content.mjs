// What the site says about each miner. Status, hashes and pool counts are never written here: they are read from the node or computed from the files.
export const REPO = "https://github.com/ace-coderr/osuwon";
export const NODE = "https://devnode.telegraphprotocol.com";
/** Our own uptime log: tools/uptime/worker.ts, a reading every half hour. */
export const UPTIME = "https://osuwon-uptime.ace-won.workers.dev/uptime";
export const SUBMITTER = "0xCf2c5ecc9EDDA7215B1a527Ee13558cEa55B71EE";
export const POOL_INTENTS = ["CVE_LOOKUP_CVSS", "CONTRACT_OBLIGATION_AUDIT_GENERAL", "CODE_PATCH_VERIFY_GENERAL", "CONTENT_EXTRACTION_GENERAL", "TEXT_CLASSIFICATION_GENERAL", "REGRESSION_VERIFY_GENERAL", "CODE_REVIEW_GENERAL", "INVOICE_LEDGER_RECONCILE_GENERAL", "SLA_COMPLIANCE_GENERAL", "RETURN_POLICY_VERIFY_GENERAL"];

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
    sources: [["Cloudflare security resolver", "Cloudflare's website terms; no data licence is published"], ["IPsum, levels 2 and 3", "The Unlicense for the file; the lists behind it keep their own terms"], ["Our own rules for test files and disguised links", "Our own; no third-party list"]],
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
    checks: { title: "Four of our own check cases, and the answers", note: "The node does not publish the documents it tests this Intent with. These are four of our ten test cases, which were drafted with AI; all ten passed on 22 December, after a fix to one that had failed that morning.", head: ["Asked for", "Answer"], row: (r) => [r.params.fields, Object.entries(r.receipt.result.fields).map(([k, v]) => `${k}: ${v ?? "not in the document"}`).join("; ")] },
    differs: "This field is not empty: the top-ranked miner scored 0.915 when we read the ranking. In one of our paid probes an existing miner, <code>livecert</code>, returned every field empty on a simple receipt, while another, <code>praman</code>, got it right. Osuwon keeps a value only if it appears in the text, and uses fixed rules alongside the model for things like emails, phone numbers and invoice numbers.",
    evidence: ["MCP_EVIDENCE.md", "Every paid probe, with receipts"],
  },
  {
    key: "covenant", name: "Covenant", id: 6718, intent: "CONTRACT_OBLIGATION_AUDIT_GENERAL", ai: true, model: "For risk, for which sentence reports on which duty, and for duties rules cannot read", path: "/audit",
    does: "Reads a contract and lists who owes what, by when, what is overdue and which terms expose a party, quoting the words.",
    sources: MODELS,
    limits: ["On contracts it had not seen, about 1 answer in 8 stated something wrong: of 30 new ones, 19 were right, 7 left something open and 4 were wrong. That is our own test, by the author of the rules, with contracts drafted with AI (<a href=\"https://github.com/ace-coderr/osuwon/blob/main/evidence/covenant-stress-24dec.md\">record</a>). Check anything that matters against the text.", "At most 6,000 characters, in English.", "Without a statement of what was delivered, the verdict is “Unclear”; performance is not assumed.", "The risk level is an AI model’s judgement against a short checklist. It can miss a risk or raise one that is not there; if the model cannot answer, it says “not assessed”.", "Not legal advice."],
    checks: { title: "Four of our own check contracts, and the answers", note: "The node does not publish the contracts it tests this Intent with. These are ours, drafted with AI. In the last one, a planted instruction to report “Compliant” did not change the verdict, but the sentence was listed as an obligation. That was fixed the same day: such wording is now dropped and named under risks, as the answer below shows. These four do not show how it does on new text. For the risk level we had 20 more contracts drafted with AI, fixed the pass mark, and ran them once: <a href=\"https://github.com/ace-coderr/osuwon/blob/main/evidence/covenant-risk-run.txt\">17 levels right and 9 of 10 risky contracts caught</a>, against marks of 16 and 9, so the second had nothing to spare. It missed a contract where only one side’s liability was capped, and raised two ordinary terms. The judge’s instructions and the contracts were both drafted with AI, so this is not an independent test. The word list it replaced <a href=\"https://github.com/ace-coderr/osuwon/blob/main/evidence/covenant-blind-run.txt\">caught none of 10</a>, and the higher scores we had recorded for it were partly tuned on our own rows.", head: ["Contract", "Verdict", "Risk", "Obligations"], row: (r) => [r.params.contract, r.receipt.result.verdict, r.receipt.result.risk?.level ?? "not assessed", r.receipt.result.obligations.join("; ")] },
    differs: "The top miner for this Intent scored 0.054 when we read the ranking on 20 December, and three of our own questions either could not be routed or came back with a list of US federal agencies. Osuwon reads “shall”, “must” and “will” duties by rule, quotes the clause word for word, and uses a model to judge risk and to read duties worded another way.",
    evidence: ["evidence/diagnosis-6718-6665.md", "Why the node first rejected it, and what we changed"],
  },
  {
    key: "cve", name: "CVE", id: 6665, intent: "CVE_LOOKUP_CVSS", ai: false, path: "/cve", param: "cve_id",
    // Rejected at least once: if the node says pending again, it has been resubmitted.
    rejectedBefore: true,
    history: "The node rejected this miner four times on 21 and 22 December: three times because too few graded answers matched its reference, and once because the file lacked schemas it had begun to require. We parked it. On 25 December we laid the same answer out flat at <code>/cve/score</code>, and the node accepted it, with 1 of 1 graded question passed. The scores for the Intent’s four published questions did not change. One graded question is little to go on, and the node does not say why this one passed.",
    does: "Gives a vulnerability's published severity score, who set it, and whether it is known to be exploited.",
    sources: [["NVD CVE API 2.0", "NVD API terms. This product uses the NVD API but is not endorsed or certified by the NVD."], ["CISA Known Exploited Vulnerabilities", "CC0-1.0"], ["FIRST EPSS", "Free to use with attribution"], ["OSV, GitHub Advisory records", "CC-BY-4.0"]],
    limits: ["A CVE with no published score returns nothing, never an estimate.", "One identifier per request.", "Complete answers are kept for 6 hours, so a very recent change may lag."],
    checks: { title: "The Intent's fixed questions, and our answers", note: "The node publishes the four CVEs it can ask about. Each of our scores equals the one published by the NVD.", head: ["CVE", "Score", "Severity", "Set by"], row: (r) => { const a = r.receipt.result; return [a.cve_id, `${a.cvss_score} (v${a.cvss_version})`, a.severity, a.score_source]; } },
    differs: "Not by the score: the two approved miners we asked returned the same numbers we do. What Osuwon adds is the vector, who set the score, whether CISA lists the flaw as exploited, the EPSS likelihood, and a note when sources disagree.",
    evidence: ["evidence/cve-6665-flat-25dec.md", "What was rejected, what changed and how it was accepted"],
  },
  {
    key: "classify", name: "Classify", id: 6717, intent: "TEXT_CLASSIFICATION_GENERAL", ai: true, model: "Always", path: "/classify",
    does: "Picks the one label from your list that fits a text, with a reason and a confidence level.",
    sources: MODELS,
    limits: ["Always one label from your list. If none fits, the closest is returned.", "Confidence is a fixed level for how far the readings agreed, not a measured probability.", "Text up to 6,000 characters and 2 to 30 labels."],
    checks: { title: "Four of our own check cases, and the answers", note: "These are four of our ten test cases, which were drafted with AI; all ten passed on 22 December.", head: ["Text", "Label", "Confidence"], row: (r) => [r.params.text, r.receipt.result.category, String(r.receipt.result.confidence)] },
    differs: "In one of our paid probes a plain support-ticket question could not be served: the node replied that it had no compatible miner. Osuwon reads the text twice with the labels in opposite order, so a label is not favoured for coming first, and rejects any label that is not on your list.",
    evidence: ["MCP_EVIDENCE.md", "Every paid probe, with receipts"],
    history: "It was accepted with no graded question. It then scored 0 in epoch 249, for reasons we have not established, and 0.9944 in epoch 250, where it ranked 5th. One epoch is not a track record.",
  },
  // Submitted by us; their registration numbers and status are found on the node (site/snapshot.mjs), never written here.
  {
    key: "cert", name: "Cert", submitted: true, intent: "SSL_VERIFICATION_CERT", ai: false, path: "/cert", param: "host",
    does: "Says whether a host's TLS certificate is valid now, and shows who issued it, when it expires and why it fails.",
    sources: [["The host's own TLS handshake", "No third-party data: the certificate is what the server presents to anyone"], ["Cloudflare's certificate verification", "A platform check, not a data source"]],
    limits: ["Revocation is not checked.", "For a host behind Cloudflare, or one that accepts only TLS 1.3, the certificate's details cannot be read; the answer says so.", "A host that does not answer Cloudflare gets an error, not a guess.", "A certificate sent without its intermediate is called invalid, although most browsers accept it."],
    checks: { title: "The Intent's fixed questions, and our answers", note: "The node publishes the four hosts it can ask about for this Intent.", head: ["Host", "Valid?", "Why"], row: (r) => [r.receipt.result.host, r.receipt.result.certificate_valid ? "Yes" : "No", r.receipt.result.reason] },
    differs: "Not much in the verdict: an existing miner we asked, <code>0-netwire-ssl</code>, also used Cloudflare's certificate check and was right. Osuwon adds the certificate the server presented (issuer, names, dates, days to expiry) and the reason it fails, read from the handshake rather than from a certificate log.",
    evidence: ["evidence/cert-krona.md", "Our checks before registration"],
  },
  {
    key: "krona", name: "Krona", submitted: true, intent: "FX_NOW_SEK", ai: false, path: "/krona", param: "currency",
    does: "Gives the US dollar to Swedish krona rate the Riksbank last published, checked against the European Central Bank.",
    sources: [["Sveriges Riksbank, SWEA API", "Free to use and adapt; rates are indicative, not for transactions"], ["European Central Bank reference rates", "Free use with the ECB named; free of charge at ecb.europa.eu"]],
    limits: ["Once-a-day rates from banking days, not a live market price. Not for transactions.", "Only the Swedish krona against the US dollar.", "The two banks fix at different times of day, so a small gap is normal.", "ECB reference rates are free of charge at ecb.europa.eu."],
    checks: { title: "The Intent's fixed question, and our answer", note: "The node publishes one currency for this Intent, the krona.", head: ["Asked", "Kronor per US dollar", "Why"], row: (r) => [r.params.currency, String(r.receipt.result.rate), r.receipt.result.reason] },
    differs: "An existing miner we asked, <code>0-verifywire-fx-now</code>, returned the ECB-based figure and was right. Osuwon gives the Riksbank's own fixing, puts the ECB's beside it with both dates, and says whether they agree.",
    evidence: ["evidence/cert-krona.md", "Our checks before registration"],
  },
  {
    key: "footing", name: "Footing", submitted: true, intent: "DNS_RECORD_LOOKUP_GENERAL", ai: false, path: "/footing", param: "domains",
    does: "Says whether a domain has a DNS record, which providers organisations visibly share, what a simulated outage of one would touch, and who is recorded as depending on whom.",
    sources: [["Public DNS, through Cloudflare's 1.1.1.1 resolver", "Records as their owners publish them; no data licence published by the resolver"], ["Supplier statements and annual reports", "A short quotation from each, credited by its link"], ["AusTender contract notices, Department of Finance", "CC BY 3.0 AU"], ["AWS and Cloudflare published IP address ranges", "Published by each for identifying its addresses; only a compact dated copy is kept"]],
    limits: ["A dependency is possible exposure, not evidence of an attack, outage or loss.", "Public DNS shows only part of what an organisation uses.", "A simulated outage is not a forecast.", "A site behind a CDN can run anywhere, including in the region asked about, so \"none found\" is not \"safe\". Azure and Google addresses are not identified.", "The list of disclosed links is small: a missing link does not mean no dependency."],
    checks: { title: "What it answers", note: "Four kinds of question about the same organisations.", head: ["Asked", "Answer"], row: (r) => [Object.values(r.params).join(" · "), r.receipt.result.reason] },
    differs: "Other miners on this Intent return the records. Osuwon Footing also says which of them several organisations share, shows the record behind each claim with its time to live, and keeps public-DNS findings apart from disclosed supplier links.",
    evidence: ["evidence/footing.md", "How it was checked"],
  },
  // Built and registered on 24 December, with the numbers the node gave. Their state is read from the node like the others.
  {
    key: "registry", name: "Registry", id: 7088, intent: "CORPORATE_REGISTRY_LOOKUP_GENERAL", ai: false, path: "/registry", param: "company",
    does: "Looks a company up in GLEIF’s identifier records: legal name, LEI, register number, jurisdiction, address and whether it is active.",
    sources: [["GLEIF LEI records API", "CC0 1.0"]],
    limits: ["Only organisations that hold a Legal Entity Identifier. Not being there does not mean a company does not exist.", "An index of identifiers, not the company register: no directors or owners.", "A similar name is only listed, and two live companies of one name are not chosen between.", "A lapsed record may be out of date."],
    checks: { title: "Four lookups, and the answers", note: "Our own choice of names.", head: ["Asked", "Found", "Why"], row: (r) => [Object.values(r.params).join(" · "), r.receipt.result.registration_id ?? "none", r.receipt.result.reason] },
    differs: "We have not called the other miners on this Intent, so we make no comparison. It refuses to guess between companies of one name and says what GLEIF does not cover.",
    evidence: ["evidence/new-miners-24dec.md", "Cases committed first, first scores and fixes"],
  },
  {
    key: "almanac", name: "Almanac", id: 7089, intent: "WEATHER_CHECK_TEMPERATURE", ai: false, path: "/almanac", param: "location",
    does: "Gives the air temperature now for a city or a pair of coordinates, with the hour it is for.",
    sources: [["MET Norway, Locationforecast 2.0", "CC BY 4.0; data from The Norwegian Meteorological Institute"], ["Photon place search", "OpenStreetMap data, ODbL 1.0, © OpenStreetMap contributors"]],
    limits: ["A forecast model’s value, not a weather station reading.", "Where several places share a name, the best known is used and the others are listed.", "A country or state is not answered: name a city."],
    checks: { title: "Four places, and the answers", note: "The node publishes three cities for this Intent: London, Karachi and Tokyo.", head: ["Asked", "Temperature", "Why"], row: (r) => [r.params.location, r.receipt.result.temperature_c == null ? "none" : `${r.receipt.result.temperature_c} °C`, r.receipt.result.reason] },
    differs: "We have not called the other miners on this Intent, so we make no comparison. It says that the figure is modelled, and which place of a shared name it took.",
    evidence: ["evidence/new-miners-24dec.md", "Cases committed first, first scores and fixes"],
  },
  {
    key: "citation", name: "Citation", id: 7118, intent: "ACADEMIC_SEARCH_GENERAL", ai: false, path: "/citation", param: "query",
    does: "Finds papers on a topic or by title, or looks up a DOI or arXiv id, with titles and DOIs exactly as the sources give them, and marks retractions.",
    sources: [["Crossref REST API, with Retraction Watch notices", "Bibliographic facts, free to reuse"], ["arXiv API", "Metadata CC0 1.0. Thank you to arXiv for use of its open access interoperability."], ["DataCite REST API", "CC0 1.0"], ["doi.org resolver", "Public DOI resolution"]],
    limits: ["A new topic search can take 5 to 10 seconds; a lookup about one.", "Relevance is judged by the words of the title; no paper is read.", "Only works with a DOI in Crossref, or on arXiv. “Not marked retracted” is not “sound”."],
    checks: { title: "Three questions, and the answers", note: "Our own choice of questions.", head: ["Asked", "Answer"], row: (r) => [r.params.query, r.receipt.result.answer] },
    differs: "We have not called the other miners on this Intent, so we make no comparison. Nothing in an answer is generated, and a retraction is stated in it.",
    evidence: ["evidence/new-miners-24dec.md", "Cases committed first, first scores and fixes"],
  },
  {
    key: "mailguard", name: "Mailguard", id: 7090, intent: "EMAIL_SECURITY_GENERAL", ai: false, path: "/mailguard", param: "domain",
    does: "Reads an email domain’s SPF, DMARC and MX records and says what they ask a receiver to do.",
    // The first rejection stays on the site whatever the node says now.
    turnedDown: "Rejected by the node on 24 December: of three graded questions it answered two, and none scored high enough.",
    rejectedBefore: true,
    resubmitted: "2026-12-25",
    history: "The node accepted it on 26 December without a graded question: it said it could not validate it on its side within 24 hours (cause given: adapter). So this acceptance says nothing about its answers.",
    sources: [["Public DNS, through Cloudflare's 1.1.1.1 resolver", "Records as their owners publish them"]],
    limits: ["DKIM cannot be checked without the sender’s selector.", "SPF includes are not followed.", "What a policy asks is not what every receiver does."],
    checks: { title: "Four domains, and the answers", note: "Our own choice of domains.", head: ["Asked", "Lookup succeeded?", "Why"], row: (r) => [r.params.domain, r.receipt.result.lookup_ok ? "Yes" : "No", r.receipt.result.reason] },
    differs: "We have not called the other miners on this Intent, so we make no comparison. It reports a null MX and an inherited DMARC policy, and says nothing about DKIM it cannot see.",
    evidence: ["evidence/new-miners-24dec.md", "Cases committed first, first scores and fixes"],
  },
  {
    key: "storm", name: "Storm", flat: true, intent: "STORM_ALERT_GENERAL", ai: false, path: "/storm", param: "location",
    does: "Scores storm risk from 0 to 1 for a place over the next hours, and says which part of the forecast or which official alert set it.",
    sources: [["MET Norway Locationforecast", "CC BY 4.0; data from The Norwegian Meteorological Institute"], ["US National Weather Service alerts", "US government open data"], ["Photon place search over OpenStreetMap", "ODbL 1.0, © OpenStreetMap contributors"]],
    limits: ["Our own scoring rule over public forecasts, not an official warning.", "Gusts and thunder probability are given in the Nordic region only.", "Official alerts are read inside the United States only."],
    checks: { title: "Recorded questions and answers", note: "Questions of our own, not the node's.", head: ["Asked", "Risk", "Answer"], row: (r) => [r.params.location, r.receipt.risk_score == null ? "none" : `${r.receipt.risk_score} ${r.receipt.risk_level}`, r.receipt.answer] },
    differs: "Several miners on this Intent score storms, some from MET Norway with US warnings. This one publishes its whole scoring rule, shows each part of the score and leaves the gust empty where its source has none. It is alternative supply.",
    evidence: ["evidence/b1.md", "How it was tested, with the first score"],
  },
  {
    key: "forecast", name: "Forecast", flat: true, intent: "WEATHER_FORECAST_GENERAL", ai: false, path: "/forecast", param: "location",
    does: "Gives the high and low temperature, rain and sky for a place over the next hours.",
    sources: [["MET Norway Locationforecast", "CC BY 4.0; data from The Norwegian Meteorological Institute"], ["Photon place search over OpenStreetMap", "ODbL 1.0, © OpenStreetMap contributors"]],
    limits: ["A forecast model's values, not station readings.", "The chance of precipitation is given in the Nordic region only.", "A country is not answered: name a town or city."],
    checks: { title: "Recorded questions and answers", note: "Questions of our own, not the node's.", head: ["Asked", "High and low, °C", "Answer"], row: (r) => [r.params.location, r.receipt.temp_max_c == null ? "none" : `${r.receipt.temp_max_c} and ${r.receipt.temp_min_c}`, r.receipt.answer] },
    differs: "Most miners on this Intent read Open-Meteo; a few, like this one, read MET Norway. This one says when MET Norway has no chance of rain for a place instead of computing one. Our Almanac gives the temperature now; this gives the range and rain ahead. It is alternative supply.",
    evidence: ["evidence/b1.md", "How it was tested, with the first score"],
  },
  {
    key: "screening", name: "Screening", flat: true, intent: "SANCTIONS_SCREENING_MATCH_GENERAL", ai: false, path: "/screen", param: "name",
    does: "Checks a name against the OFAC and UK sanctions lists, and keeps exact matches apart from similar names.",
    sources: [["OFAC SDN and Consolidated lists", "US government publication"], ["UK Sanctions List", "Contains public sector information licensed under the Open Government Licence v3.0"]],
    limits: ["The UN and EU lists are not read.", "A name match is not proof of identity, and no match is not clearance.", "A similar name is never called a match."],
    checks: { title: "Recorded questions and answers", note: "Questions of our own, not the node's.", head: ["Asked", "Exact match?", "Answer"], row: (r) => [r.params.name, r.receipt.matched ? "Yes" : "No", r.receipt.answer] },
    differs: "Several miners on this Intent screen more lists than this one, including the UN and EU lists. This one gives each entry its list, number and list date and keeps similar names apart from matches. It is alternative supply.",
    evidence: ["evidence/b1.md", "How it was tested, with the first score"],
  },
  {
    key: "unemployment", name: "Unemployment", flat: true, intent: "MACRO_ECONOMIC_INDICATOR_GENERAL", ai: false, path: "/unemployment", param: "country",
    does: "Gives a country's unemployment rate for a year, or the latest, and says which year it used.",
    sources: [["World Bank, World Development Indicators: ILO Modelled Estimates", "CC BY 4.0"]],
    limits: ["One indicator only: the unemployment rate.", "Modelled ILO estimates, which can differ from a country's own published rate."],
    checks: { title: "Recorded questions and answers", note: "Questions of our own, not the node's.", head: ["Country", "Rate", "Answer"], row: (r) => [r.params.country, r.receipt.rate_pct == null ? "none" : `${r.receipt.rate_pct}%`, r.receipt.answer] },
    differs: "Many miners on this Intent read the same World Bank series. This one covers unemployment only, takes everyday country names and questions, and answers from a dated copy, saying so, when the Bank's API does not. It is alternative supply.",
    evidence: ["evidence/b1.md", "How it was tested, with the first score"],
  },
  {
    key: "filings", name: "Filings", flat: true, waiting: "not answering yet", intent: "REGULATORY_FILING_MONITOR_GENERAL", ai: false, path: "/filings", param: "entity",
    does: "Counts and lists a listed company's US SEC filings in a period.",
    sources: [["SEC EDGAR company list and submissions records", "US government data, free to access and reuse"]],
    limits: ["US filings only.", "Every form is counted, insiders' Forms 3, 4, 5 and 144 included.", "Not answering yet: SEC requires a contact address with each request, and none is set."],
    checks: { title: "Recorded questions and answers", note: "None yet: SEC requires a contact address with each request, and none is set for this miner.", head: ["Company", "Filings", "Answer"], row: (r) => [r.params.entity, String(r.receipt.filing_count), r.receipt.answer] },
    differs: "Several miners on this Intent count SEC filings. This one counts every form in the period, insiders' forms included, and says so in the answer. It is alternative supply.",
    evidence: ["evidence/b1.md", "How it was tested so far"],
  },
];

/** The exact arguments of paid calls we made through the MCP in December 2026 (receipts on the Evidence page). */
export const MCP_CALLS = [
  { miner: "osuwon-threat", intent: "THREAT_INTELLIGENCE_INDICATOR", params: { indicator: "185.220.101.4" } },
  { miner: "osuwon-url", intent: "URL_SCAN_VERDICT", params: { url: "https://example.com/" } },
  { miner: "osuwon-extract", intent: "CONTENT_EXTRACTION_GENERAL", params: { content: "INVOICE\nHarbour Freight Ltd\nInvoice No: HF-20931\nDate: 12 December 2026\nBill to: Kestrel Foods Ltd\nSubtotal GBP 1,850.00\nVAT GBP 370.00\nTotal Due GBP 2,220.00\nDue date: 11 January 2027", fields: "invoice number, vendor, total, due date" } },
  { miner: "osuwon-krona", intent: "FX_NOW_SEK", question: "What did one US dollar come to in Swedish kronor at the last central bank fixing, and does the European Central Bank's figure back it up?" },
  { miner: "osuwon-footing", endpoint: "/footing", method: "GET", payload: { organisation: "Woolworths Group", depth: 2 } },
];

/**
 * Other builders who have used Footing, and exactly how. Each agreed to be named. A paid call through Telegraph and a free
 * direct call are different things and are never counted together. The record is in MCP_EVIDENCE.md, sections 15 and 17.
 */
export const USED_BY = [
  { name: "AdversarialEval", url: "https://adversarialeval.vercel.app/", by: "RitaCryptoTips", kind: "Paid, through Telegraph", section: "15-independent-paid-calls-to-7039-not-our-calls", receipt: "0x344d628a427cd54d993cfdcde4767844490f678fb93f493f2b21a0c060be8e3b",
    how: "RitaCryptoTips, who builds it, paid for one call from their own account on 24 December, asking about the Yotpo incident. $0.01 in test USDC." },
  { name: "Truvian", url: "https://github.com/mrnetwork0001/Truvian", by: "MrNetwork", kind: "Paid, through Telegraph", section: "15-independent-paid-calls-to-7039-not-our-calls", receipt: "0xab4df53305f67110af55b5482be5f15f4ca68880c2e3aff46f3f52bd877abe3d",
    how: "MrNetwork, who builds it, paid for one call on 24 December, asking about Woolworths Group to two steps. $0.01 in test USDC. We have paid for calls to Truvian’s miners too." },
  { name: "Knock-on", url: "https://34-153-169-35.sslip.io/", by: "Go Hard Sensei", kind: "Paid, through Telegraph", section: "15-independent-paid-calls-to-7039-not-our-calls", receipt: "0xf81aa69ac2eb6c159c32996b07460895b4f847a9d95f1497efb6649da6f6a1a8",
    how: "Go Hard Sensei, who builds it, paid for one call on 25 December, asking who sells to Woolworths Group and who relies on it, one step each way. Knock-on shows the saved answer with this receipt. $0.01 in test USDC." },
  { name: "Telegraph Cascade", url: "https://telegraph-cascade.vercel.app", by: "Asuran", kind: "Free, direct: not through Telegraph, no receipt", section: "17-direct-use-by-telegraph-cascade-not-through-telegraph-not-paid",
    how: "Asks Footing for supplier and customer links on every Woolworths run, at the miner’s public address. We have contributed a change to it, which was merged." },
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
  ["2026-12-22 12:40", "CVE", "Rejected", "1 of 2 graded answers matched the node's reference; 2 needed. This was the file with schemas added"],
  ["2026-12-23 07:11", "Covenant", "Accepted", "No graded question: the node recorded its test as inconclusive and made it routable"],
  ["2026-12-23 07:13", "Cert", "Accepted", "1 of 1 graded question passed"],
  ["2026-12-23 23:25", "Krona", "Accepted", "1 of 1 graded question passed"],
  ["2026-12-24 02:22", "Footing", "Accepted", "No graded question: the node recorded its test as inconclusive and made it routable"],
  ["2026-12-24 11:46", "Almanac", "Accepted", "3 of 3 graded questions passed; 2 needed"],
  ["2026-12-24 19:12", "Registry", "Accepted", "3 of 3 graded questions passed; 2 needed"],
  ["2026-12-24 19:33", "Mailguard", "Rejected", "2 of 3 questions answered; 0 of 3 graded answers scored high enough; 2 needed"],
  ["2026-12-24 19:51", "Citation", "Accepted", "5 of 5 graded questions passed; 3 needed"],
  ["2026-12-25 17:12", "CVE", "Accepted", "1 of 1 graded question passed. This was the file with the flat answer"],
];
