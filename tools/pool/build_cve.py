"""Builds the CVE_LOOKUP_CVSS pool from the NVD and CISA KEV snapshot taken by cve-collect.mjs.

Every score, severity and KEV date in a row is read from pool/CVE_LOOKUP_CVSS/nvd-snapshot.json, not typed. Prompt context
lines are written by hand. Rows: traps where two sources disagree, KEV-listed vs not listed, and CVSS v3 vs the older v2.
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_code import emit, TODAY

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
INTENT = "CVE_LOOKUP_CVSS"
SNAP = json.load(open(os.path.join(ROOT, "pool", INTENT, "nvd-snapshot.json"), encoding="utf8"))
KEV_DATE = SNAP["retrieved"]["kev"]["date"]
KEV_VER = SNAP["retrieved"]["kev"]["catalogVersion"]

CTX = {
 "CVE-2023-4863": "the heap buffer overflow in the libwebp image library that was fixed in Chrome 116",
 "CVE-2022-22965": "the Spring Framework data-binding remote code execution flaw nicknamed Spring4Shell",
 "CVE-2019-0708": "the unauthenticated remote code execution flaw in Windows Remote Desktop Services called BlueKeep",
 "CVE-2020-1472": "the Netlogon elevation-of-privilege flaw in Windows domain controllers called Zerologon",
 "CVE-2021-34527": "the Windows Print Spooler remote code execution flaw called PrintNightmare",
 "CVE-2022-0847": "the Linux kernel pipe-buffer flag bug called Dirty Pipe",
 "CVE-2018-7600": "the Drupal core remote code execution flaw nicknamed Drupalgeddon 2",
 "CVE-2023-34362": "the SQL injection in Progress MOVEit Transfer",
 "CVE-2017-5638": "the Apache Struts 2 Jakarta Multipart parser remote code execution flaw",
 "CVE-2023-23397": "the elevation-of-privilege flaw in Microsoft Outlook",
 "CVE-2022-30190": "the Microsoft Support Diagnostic Tool flaw triggered from Word, called Follina",
 "CVE-2024-3400": "the command injection in the GlobalProtect feature of Palo Alto Networks PAN-OS",
 "CVE-2023-20198": "the flaw in the web interface of Cisco IOS XE software",
 "CVE-2021-26855": "the Microsoft Exchange Server flaw used in the ProxyLogon attack chain",
 "CVE-2023-22515": "the Confluence Data Center and Server flaw that Atlassian disclosed in October 2023",
 "CVE-2024-23897": "the Jenkins command-line parser flaw that expands an @ argument into file contents",
 "CVE-2016-5195": "the Linux kernel copy-on-write race condition called Dirty COW",
 "CVE-2014-6271": "the GNU Bash function-parsing flaw called Shellshock",
 "CVE-2023-44487": "the HTTP/2 rapid-reset denial-of-service technique",
 "CVE-2023-38831": "the WinRAR flaw that runs code when a file inside a crafted ZIP is opened",
 "CVE-2024-4577": "the PHP-CGI argument injection on Windows installations",
 "CVE-2021-41773": "the path traversal in Apache HTTP Server 2.4.49",
 "CVE-2022-1388": "the authentication bypass in the F5 BIG-IP iControl REST interface",
 "CVE-2021-45046": "the incomplete fix for Log4Shell in Apache Log4j 2.15.0",
 "CVE-2021-3156": "the heap overflow in sudo called Baron Samedit",
 "CVE-2022-26134": "the OGNL injection in Atlassian Confluence Server and Data Center",
 "CVE-2019-11510": "the arbitrary file read in Pulse Connect Secure",
 "CVE-2020-5902": "the Traffic Management User Interface flaw in F5 BIG-IP",
 "CVE-2019-19781": "the directory traversal in Citrix ADC and Gateway",
 "CVE-2021-22205": "the image-handling flaw in GitLab CE and EE",
 "CVE-2024-3094": "the backdoor planted in the xz compression library",
 "CVE-2024-6387": "the OpenSSH sshd signal-handler race condition called regreSSHion",
 "CVE-2023-48795": "the Terrapin prefix-truncation attack on the SSH transport protocol",
 "CVE-2022-3602": "the OpenSSL 3.0 buffer overrun in X.509 name-constraint checking",
 "CVE-2023-38545": "the curl heap overflow in the SOCKS5 proxy handshake",
 "CVE-2024-21626": "the runc container escape caused by a leaked file descriptor",
 "CVE-2023-50164": "the Apache Struts file-upload path traversal",
 "CVE-2020-0601": "the Windows CryptoAPI elliptic-curve certificate spoofing flaw called CurveBall",
 "CVE-2021-3449": "the OpenSSL server crash on a crafted renegotiation ClientHello",
 "CVE-2022-2068": "the further c_rehash command injection in OpenSSL",
 "CVE-2023-2650": "the OpenSSL slowdown on crafted ASN.1 object identifiers",
 "CVE-2023-4911": "the glibc dynamic loader flaw in GLIBC_TUNABLES called Looney Tunables",
 "CVE-2014-0160": "the OpenSSL heartbeat flaw called Heartbleed",
 "CVE-2017-0144": "the SMBv1 remote code execution flaw exploited by EternalBlue",
 "CVE-2024-0132": "the time-of-check time-of-use flaw in the NVIDIA Container Toolkit",
 "CVE-2023-5217": "the heap overflow in libvpx VP8 encoding used in Chrome",
 "CVE-2022-42889": "the Apache Commons Text interpolation flaw called Text4Shell",
}
STORY = {
 "CVE-2023-4863": "Our fleet inventory lists desktop browsers older than Chrome 116.0.5845.187 and an image service linked against a libwebp build older than 1.3.2.",
 "CVE-2022-22965": "A Java team runs Spring MVC applications on JDK 9 or later and has not yet updated the framework.",
 "CVE-2019-0708": "An audit found Windows 7 and Server 2008 R2 hosts with Remote Desktop exposed to the internet.",
 "CVE-2020-1472": "The identity team is tracking Netlogon secure-channel hardening on its domain controllers.",
 "CVE-2021-34527": "A print server running the Windows Print Spooler service was left on its default configuration.",
 "CVE-2022-0847": "Several build machines run Linux kernels from the 5.8 series.",
 "CVE-2018-7600": "Intranet sites still run Drupal 7 releases older than 7.58.",
 "CVE-2023-34362": "A file-transfer server runs a MOVEit Transfer release older than 2023.0.1.",
 "CVE-2017-5638": "An old internal portal runs Apache Struts 2.3.31.",
 "CVE-2023-23397": "The Windows desktop fleet includes the Outlook mail client.",
 "CVE-2022-30190": "Office documents opened by staff can call the Microsoft Support Diagnostic Tool through a URL handler.",
 "CVE-2024-3400": "A branch firewall runs PAN-OS with GlobalProtect switched on.",
 "CVE-2023-20198": "A branch router runs Cisco IOS XE with its web interface enabled.",
 "CVE-2021-26855": "An on-premises Exchange Server answers HTTPS requests from the internet.",
 "CVE-2023-22515": "Our wiki is a self-hosted Confluence Data Center instance.",
 "CVE-2024-23897": "A CI server runs Jenkins 2.441 with the command-line interface enabled.",
 "CVE-2016-5195": "A multi-user Linux server runs a 4.x kernel older than 4.8.3.",
 "CVE-2014-6271": "Some embedded web devices use Bash 4.3 as their CGI shell.",
 "CVE-2023-44487": "A public API gateway terminates HTTP/2 connections for thousands of clients.",
 "CVE-2023-38831": "Analysts routinely open ZIP archives with a WinRAR build older than 6.23.",
 "CVE-2024-4577": "A Windows server hosts PHP in CGI mode behind Apache.",
 "CVE-2021-41773": "A staging server was built with Apache HTTP Server 2.4.49.",
 "CVE-2022-1388": "A load balancer is an F5 BIG-IP whose iControl REST interface is reachable from a management network.",
 "CVE-2021-45046": "Log4j was bumped to 2.15.0 in a hurry after the first Log4j advisory.",
 "CVE-2021-3156": "Admin laptops run a sudo release older than 1.9.5p2.",
 "CVE-2022-26134": "A team wiki runs Atlassian Confluence Server.",
 "CVE-2019-11510": "A remote-access gateway is a Pulse Connect Secure appliance on release 8.3.",
 "CVE-2020-5902": "The Traffic Management User Interface of a BIG-IP can be reached from a user network.",
 "CVE-2019-19781": "A Citrix ADC gateway on version 12.1 faces the internet.",
 "CVE-2021-22205": "A self-managed GitLab instance accepts image uploads from any registered user.",
 "CVE-2024-3094": "A Linux distribution's testing branch pulled xz 5.6.0 packages.",
 "CVE-2024-6387": "Production servers run OpenSSH sshd on glibc-based Linux.",
 "CVE-2023-48795": "A hardening review covers SSH implementations that predate OpenSSH 9.6.",
 "CVE-2022-3602": "Several services embed OpenSSL 3.0 and verify client certificates.",
 "CVE-2023-38545": "A deployment script calls curl through a SOCKS5 proxy with long host names.",
 "CVE-2024-21626": "Kubernetes nodes run runc 1.1.11.",
 "CVE-2023-50164": "A web application built on Apache Struts accepts file uploads.",
 "CVE-2020-0601": "Windows 10 workstations validate certificates through CryptoAPI.",
 "CVE-2021-3449": "A TLS terminator runs OpenSSL 1.1.1 with renegotiation enabled.",
 "CVE-2022-2068": "Build images ship OpenSSL together with its c_rehash helper script.",
 "CVE-2023-2650": "A parser service built on OpenSSL processes untrusted ASN.1 data.",
 "CVE-2023-4911": "Linux hosts using glibc let local users set environment variables for setuid programs.",
 "CVE-2014-0160": "Legacy appliances still use OpenSSL 1.0.1 releases before 1.0.1g.",
 "CVE-2017-0144": "Windows file servers on an old network segment still answer SMBv1.",
 "CVE-2024-0132": "GPU nodes run NVIDIA Container Toolkit 1.16.1 in its default configuration.",
 "CVE-2023-5217": "Browsers encode VP8 video through libvpx inside Chrome.",
 "CVE-2022-42889": "A Java service applies Apache Commons Text interpolation to user-supplied strings.",
}
TRAP = ["CVE-2020-1472", "CVE-2021-26855", "CVE-2021-41773", "CVE-2022-2068", "CVE-2023-38545", "CVE-2024-0132", "CVE-2023-22515", "CVE-2019-11510"]
V2 = ["CVE-2019-0708", "CVE-2022-22965", "CVE-2018-7600", "CVE-2017-5638", "CVE-2021-45046", "CVE-2014-0160", "CVE-2017-0144", "CVE-2020-0601", "CVE-2021-3449", "CVE-2020-5902"]
KEV_NO = ["CVE-2024-3094", "CVE-2024-6387", "CVE-2023-48795", "CVE-2022-3602", "CVE-2024-21626", "CVE-2023-50164", "CVE-2023-2650", "CVE-2022-42889"]
KEV_YES = [c for c in CTX if c not in TRAP + V2 + KEV_NO]


def sev(score):
    return "Low" if score < 4 else "Medium" if score < 7 else "High" if score < 9 else "Critical"


def fmt(x):
    return f"{x:.1f}"


def nvd_of(rec):
    for fam in ("cvssMetricV31", "cvssMetricV30"):
        for m in rec["metrics"].get(fam, []):
            if m["source"] == "nvd@nist.gov":
                if sev(m["score"]).upper() != str(m["severity"]).upper():
                    raise SystemExit(f"severity mismatch {m}")
                return m["score"], "3.1" if fam.endswith("31") else "3.0"
    raise SystemExit("no NVD-own score")


def other_of(rec, score):
    for fam in ("cvssMetricV31", "cvssMetricV30"):
        for m in rec["metrics"].get(fam, []):
            if m["source"] != "nvd@nist.gov" and m["score"] != score:
                return m["score"], "3.1" if fam.endswith("31") else "3.0", m["source"]
    raise SystemExit("no disagreeing second source")


def wrong_score(score, avoid):
    for w in (9.8, 7.5, 8.8, 7.8, 6.5, 5.9):
        if w != score and w not in avoid:
            return w


def v2_of(rec):
    return rec["metrics"]["cvssMetricV2"][0]["score"]


def url(cve):
    return f"https://nvd.nist.gov/vuln/detail/{cve}"


def make(i, cve, kind):
    rec = SNAP["records"][cve]
    score, ver = nvd_of(rec)
    s, rating = fmt(score), sev(score)
    ctx = CTX[cve]
    kev = rec["kev"]
    base_check = f"NVD API 2.0 record for {cve} fetched {rec['fetched']} (status {rec['status']}): nvd@nist.gov CVSS v{ver} base score {s} {rating}"
    if kind == "trap":
        os_, over, osrc = other_of(rec, score)
        o = fmt(os_)
        asks = [STORY[cve] + " " + q for q in [
            f"{cve} is {ctx}. NVD's record shows two CVSS v3 base scores from different sources; which one does NVD itself (nvd@nist.gov) assign?",
            f"What base score does NVD's own entry carry for {cve}? Another scorer in the record disagrees, so name the right one.",
            f"A colleague quotes a different CVSS v3 number for {cve} than NVD publishes under its own name. Which number is NVD's, and how is it rated?",
            f"Report NVD's CVSS v3 base score for {cve}, not the competing figure from the second source in the same record.",
            f"We need the score NVD itself gives {cve} ({ctx}). The record contains two, from different scorers.",
            f"Two scorers appear in NVD's record for {cve}. Give the CVSS v3 base score from nvd@nist.gov only.",
            f"Which of the scores listed for {cve} is NVD's own, and what severity rating does it carry?",
            f"Settle the disagreement over {cve}: what CVSS v3 base score does NVD list on its own line?"]][i % 8]
        truth = f"NVD's own entry for {cve} gives a CVSS v{ver} base score of {s} ({rating}). The record also carries {o} (v{over}) from a different source, which is not NVD's own score. Checked against the NVD record on {rec['fetched']}."
        chosen = f"{s}, rated {rating}: that is the CVSS v{ver} base score on NVD's own line. The other number in the record, {o}, comes from another scorer and should not be reported as NVD's."
        rejected = f"{o}. Where two sources disagree, the other scorer's figure is the authoritative one, so NVD's base score for this CVE is {o}, which is a {sev(os_)} rating."
        if i % 2 == 0:
            rejected = f"NVD's base score is {o}, rated {sev(os_)}."
        check = base_check + f"; second source {osrc} gives {o} (v{over})"
    elif kind == "kev_yes":
        added = kev["dateAdded"]
        wrong = wrong_score(score, [])
        first = [f"What CVSS v3 base score does NVD give {cve}, {ctx}?",
                 f"Give NVD's base score (CVSS v3) for {cve}; the issue is {ctx}.",
                 f"Start with the score: how does NVD rate {cve} ({ctx}) on CVSS v3?",
                 f"Triage {cve}, {ctx}. NVD's v3 base score first.",
                 f"{cve} ({ctx}) needs a severity check, meaning NVD's v3 base score.",
                 f"Look up {cve} in NVD, the record for {ctx}, and read out its CVSS v3 base score.",
                 f"Our ticket cites {cve} and describes {ctx}. What is NVD's CVSS v3 base score?",
                 f"Rate {cve}: {ctx}. Use the CVSS v3 base score NVD publishes."]
        second = ["Then: is it in CISA's KEV catalogue, and since when?",
                  "Also, is it a KEV entry? Give the date it was added.",
                  "Has CISA put it on the known-exploited list? Date?",
                  "Finally, KEV status plus the addition date if listed.",
                  "Add the CISA KEV listing date, if there is one.",
                  "And does CISA's exploited-vulnerabilities list name it?",
                  "Is exploitation confirmed in KEV, and when was it added?",
                  "Then CISA KEV: listed or not, with the date.",
                  "Then check KEV for it and quote the date added."]
        asks = STORY[cve] + " (NVD published it " + rec["published"] + ".) " + first[i % 8] + " " + second[(i * 4 + i // 9) % 9]
        truth = f"NVD gives {cve} a CVSS v{ver} base score of {s} ({rating}). It is listed in the CISA KEV catalogue, added on {added}. Checked against NVD and the KEV catalogue ({KEV_VER}) on {KEV_DATE}."
        chosen = f"Score {s} ({rating}) on NVD's CVSS v{ver} line, and yes, it is in CISA's KEV catalogue: it was added on {added}."
        variant = i % 3
        if variant == 0:
            rejected = f"Score {s} ({rating}). It is not in the KEV catalogue, so there is no date of addition to report; CISA has not recorded exploitation of this flaw."
        elif variant == 1:
            rejected = f"Score {fmt(wrong)} ({sev(wrong)}), and yes, it is in CISA's KEV catalogue, added on {added}, so remediation is required by federal agencies."
        else:
            rejected = f"Score {s} ({rating}) and it is in the KEV catalogue; it was added on {rec['published']}, the day the CVE was first published."
            if rec["published"] == added:
                rejected = f"Score {s} ({rating}) and it is in the KEV catalogue, added when the vendor shipped the patch, one week before CISA's listing."
        if i % 2 == 0:
            rejected = rejected.split(", so ")[0].split("; ")[0].split(" because ")[0].rstrip(".") + "."
            if rejected == chosen or len(rejected) < 25:
                rejected = f"Score {fmt(wrong)} ({sev(wrong)}), in the KEV catalogue."
        check = base_check + f"; KEV catalogue {KEV_VER} ({SNAP['retrieved']['kev']['url']}) lists it, dateAdded {added}"
    elif kind == "kev_no":
        wrong = wrong_score(score, [])
        asks = [STORY[cve] + " " + q for q in [
            f"Is {cve}, {ctx}, on CISA's Known Exploited Vulnerabilities list, and what is NVD's CVSS v3 base score for it?",
            f"{cve} got a lot of attention. Give NVD's CVSS v3 base score and tell me whether it appears in the CISA KEV catalogue.",
            f"For {cve}: NVD's base score, and is it a CISA KEV entry?",
            f"Check {cve}, {ctx}, against NVD and the CISA KEV list and report the base score and KEV status.",
            f"Does CISA's KEV catalogue include {cve}? Also state the CVSS v3 base score NVD assigns.",
            f"Before we escalate {cve}: has CISA listed it as exploited, and how does NVD score it on CVSS v3?",
            f"Give me NVD's v3 base score for {cve} and say plainly whether it is, or is not, a known exploited vulnerability per CISA.",
            f"Is there a KEV listing for {cve} ({ctx})? What is the NVD CVSS v3 base score?"]][i % 8]
        truth = f"NVD gives {cve} a CVSS v{ver} base score of {s} ({rating}). It is not in the CISA KEV catalogue (version {KEV_VER}, checked {KEV_DATE}), so being widely discussed is not the same as being listed as exploited there."
        chosen = f"NVD's CVSS v{ver} base score is {s} ({rating}). The CVE does not appear in CISA's KEV catalogue as of version {KEV_VER}."
        if i % 2:
            rejected = f"NVD's CVSS v{ver} base score is {s} ({rating}). It is in the CISA KEV catalogue, added on {rec['published']}, because the flaw drew widespread public attention."
        else:
            rejected = f"The base score is {fmt(wrong)} ({sev(wrong)}) and it is not in the KEV catalogue, since it only affects configurations that are rarely deployed."
        if i % 2 == 0:
            rejected = rejected.split(", since ")[0].split(", because ")[0].rstrip(".") + "."
        check = base_check + f"; absent from KEV catalogue {KEV_VER} ({SNAP['retrieved']['kev']['url']}, {SNAP['retrieved']['kev']['count']} entries) on {KEV_DATE}"
    else:  # v2
        v2 = v2_of(rec)
        if fmt(v2) == s:
            raise SystemExit(f"{cve}: v2 equals v3")
        asks = [STORY[cve] + " " + q for q in [
            f"Older advisories quote a CVSS v2 score for {cve}, {ctx}. What base score does NVD give on the CVSS v3 scale?",
            f"{cve} was first scored with CVSS v2. What is the CVSS v3 base score NVD lists today?",
            f"What CVSS v3 base score does NVD publish for {cve} ({ctx})? Do not give the legacy v2 figure.",
            f"For {cve}, give the v3 base score and severity from NVD, not the v2 value that older write-ups use.",
            f"Write-ups from years ago give {cve} a v2 rating. Under CVSS v3, what base score does NVD show?",
            f"State {cve}'s CVSS v3 base score as NVD records it; ignore the old v2 number.",
            f"Which score is current for {cve}: the original v2 figure or NVD's v3 base score? Give the v3 one with its rating.",
            f"What does NVD list as the CVSS v3 base score of {cve}, a flaw that older v2-era write-ups scored differently?",
            f"Quote the CVSS v3 base score for {cve} from NVD and label its severity; v2 numbers do not count.",
            f"Which CVSS v3 base score does NVD hold for {cve} ({ctx})? An old v2 score is also on record."]][i % 10]
        truth = f"NVD's CVSS v{ver} base score for {cve} is {s} ({rating}). The legacy CVSS v2 base score in the same record is {fmt(v2)}; the two use different scales and formulas and are not interchangeable. Checked against the NVD record on {rec['fetched']}."
        chosen = f"{s} ({rating}) on the CVSS v{ver} scale. The {fmt(v2)} figure in older reports is the v2 score, which is measured differently."
        rejected = f"{fmt(v2)} ({sev(v2)}), which is the base score NVD records for this CVE; the v3 scale only restates the same assessment with different labels."
        if i % 2 == 0:
            rejected = f"{fmt(v2)} ({sev(v2)}), which is the base score NVD records for this CVE."
        check = base_check + f"; legacy CVSS v2 score in the same record {fmt(v2)}"
    return {"prompt": asks, "truth": truth, "chosen": chosen, "rejected": rejected, "label_kind": "preference_pair",
            "provenance": {"source_kind": "public_record", "source_url": url(cve), "case": cve, "checked": TODAY, "check": check}}


def main():
    rows = []
    n = 0
    for kind, ids in (("trap", TRAP), ("kev_yes", KEV_YES), ("kev_no", KEV_NO), ("v2", V2)):
        for cve in ids:
            rows.append(make(n, cve, kind))
            n += 1
    # interleave kinds so the file is not ordered by type
    rows.sort(key=lambda r: r["provenance"]["case"])
    for r in rows:
        if r["chosen"] == r["rejected"] or r["truth"] == r["rejected"]:
            raise SystemExit("identical answers in " + r["provenance"]["case"])
    # the upload file keeps the source URL (it is what makes a row 'attested')
    folder = os.path.join(ROOT, "pool", INTENT)
    with open(os.path.join(folder, "rows.jsonl"), "w", encoding="utf8", newline="\n") as full, open(os.path.join(folder, "upload.jsonl"), "w", encoding="utf8", newline="\n") as up:
        for r in rows:
            full.write(json.dumps(r, ensure_ascii=False) + "\n")
            slim = {k: v for k, v in r.items() if k != "provenance"}
            slim["provenance"] = {"source_kind": r["provenance"]["source_kind"], "source_url": r["provenance"]["source_url"]}
            up.write(json.dumps(slim, ensure_ascii=False) + "\n")
    print(f"{INTENT}: {len(rows)} rows ({len(TRAP)} trap, {len(KEV_YES)} KEV-listed, {len(KEV_NO)} not listed, {len(V2)} v3-vs-v2)")


if __name__ == "__main__":
    main()
