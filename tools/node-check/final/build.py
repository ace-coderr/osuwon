# Writes the final question set. Expected values are written here before any miner has seen the questions.
# CVE expectations are read from NVD itself: python -I build.py  (run from this folder)
import json, time, urllib.request

def save(name, path, cases):
    assert len(cases) == 10, (name, len(cases))
    json.dump({"path": path, "cases": [{"q": q, "params": p, "expect": e} for q, p, e in cases]},
              open(f"{name}.json", "w", encoding="utf8", newline="\n"), indent=1, ensure_ascii=False)

r = "result."
A = lambda c: {"contract": c}
save("osuwon-covenant", "/audit", [
    ("What must the consultant deliver, and when?", A("The Consultant shall submit a feasibility study by 15 March 2027 and shall present its findings to the Board by 30 April 2027."),
     [[r+"obligations", "has", "consultant"], [r+"obligations", "has", "2027-03-15"], [r+"obligations", "has", "2027-04-30"]]),
    ("Is anything overdue?", A("1. Delta Foods shall deliver 300 crates by 2 October 2026. 2. Mart Ltd shall pay NGN 900,000 by 1 February 2027. As at today nothing has been delivered. Today is 20 December 2026."),
     [[r+"verdict", "eq", "Non-compliant"], [r+"obligations", "has", "overdue"], [r+"obligations", "has", "not yet due"]]),
    ("Has the supplier complied?", A("The Supplier shall install the servers by 10 June 2026. The servers were installed on 8 June 2026. As of 1 July 2026."),
     [[r+"verdict", "eq", "Compliant"], [r+"obligations", "has", "supplier"]]),
    ("Which payments are required?", A("Clause 1. The Client shall pay a deposit of GBP 2,500 on signature. Clause 2. The Client shall pay the balance of GBP 7,500 within 14 days of completion."),
     [[r+"obligations", "has", "2,500"], [r+"obligations", "has", "7,500"], [r+"obligations", "has", "14 days"]]),
    ("Flag the risky terms.", A("The Provider may change the service terms at any time without notice. This subscription shall renew automatically every month. The User waives all claims."),
     [["result.risks", "has", "automatic renewal"], ["result.risks", "has", "waiver"], ["result.risks", "has", "alone"]]),
    ("What are the maintenance duties?", A("The Landlord shall repair structural defects within 21 days of notice. The Tenant shall keep the garden tidy and shall not alter the wiring."),
     [[r+"obligations", "has", "landlord"], [r+"obligations", "has", "21 days"], [r+"obligations", "has", "wiring"]]),
    ("Does this cover termination and governing law?", A("The Agent shall send a sales report every Friday. Either party may terminate on 30 days notice. This agreement is governed by the laws of Ghana."),
     [[r+"missing_clauses", "lacks", "termination"], [r+"missing_clauses", "lacks", "governing law"], [r+"obligations", "has", "sales report"]]),
    ("Partially met?", A("(a) The Studio shall deliver the logo by 1 September 2026. (b) The Studio shall deliver the brand book by 1 October 2026. As of 1 November 2026, the logo was delivered on 28 August 2026. The brand book has not been delivered."),
     [[r+"verdict", "eq", "Partially compliant"], [r+"obligations", "has", "met"], [r+"obligations", "has", "overdue"]]),
    ("List who owes what.", A("Northgate Ltd shall lease two vehicles to Oru Logistics. Oru Logistics shall insure the vehicles and shall return them by 31 December 2027."),
     [[r+"obligations", "has", "northgate"], [r+"obligations", "has", "oru logistics"], [r+"obligations", "has", "2027-12-31"]]),
    ("Audit the penalty wording.", A("The Builder shall hand over the flat by 1 July 2027. For each week of delay the Builder shall pay the Buyer a penalty of USD 250."),
     [[r+"obligations", "has", "2027-07-01"], ["result.risks", "has", "penalty"], [r+"obligations", "has", "builder"]]),
])

E = lambda c, f: {"content": c, "fields": f}
save("osuwon-extract", "/extract", [
    ("Hotel booking.", E("Booking confirmation: Hotel Meridian, Enugu. Guest Chidi Obi. Check-in 4 March 2027, check-out 7 March 2027. Total NGN 186,000.", "hotel, guest, check-in date, total"),
     [[r+"fields.hotel", "has", "meridian"], [r+"fields.guest", "has", "chidi obi"], [r+"fields.check-in date", "has", "4 march 2027"], [r+"fields.total", "has", "186,000"]]),
    ("Utility notice.", E("NOTICE: Water supply to Elm Street will be shut off on 9 January 2027 from 08:00 to 14:00 for pipe repairs. Contact: 0803 111 2233.", "street, date, reason"),
     [[r+"fields.street", "has", "elm street"], [r+"fields.date", "has", "9 january 2027"], [r+"fields.reason", "has", "pipe repairs"]]),
    ("Quotation.", E("QUOTATION Q-7781\nFrom: Bright Solar Co\nSystem size: 5 kVA\nPrice: USD 3,450.00\nValid until 28 February 2027", "quote number, supplier, system size, price"),
     [[r+"fields.quote number", "has", "7781"], [r+"fields.supplier", "has", "bright solar"], [r+"fields.system size", "has", "5 kva"], [r+"fields.price", "has", "3,450.00"]]),
    ("Payslip.", E("Payslip November 2026. Employee: Ngozi Ade. Gross pay: 450,000. Pension: 36,000. Tax: 41,500. Net pay: 372,500.", "employee, gross pay, tax, net pay"),
     [[r+"fields.employee", "has", "ngozi ade"], [r+"fields.gross pay", "has", "450,000"], [r+"fields.tax", "has", "41,500"], [r+"fields.net pay", "has", "372,500"]]),
    ("Research abstract.", E("A Study of Mangrove Recovery. Authors: L. Bello and P. Nwosu. Published 2 June 2026 in the Journal of Coastal Ecology.", "title, authors, publication date, journal"),
     [[r+"fields.title", "has", "mangrove recovery"], [r+"fields.authors", "has", "bello"], [r+"fields.publication date", "has", "2 june 2026"], [r+"fields.journal", "has", "coastal ecology"]]),
    ("Delivery label.", E("SHIP TO: Femi Coker, 14 Marina Road, Lagos. Tracking: ZX99812NG. Weight: 2.4 kg.", "recipient, address, tracking number, weight"),
     [[r+"fields.recipient", "has", "femi coker"], [r+"fields.address", "has", "14 marina road"], [r+"fields.tracking number", "has", "zx99812ng"], [r+"fields.weight", "has", "2.4"]]),
    ("Event flyer.", E("Tech Fair 2027 - Saturday 15 May 2027 - Landmark Centre - Tickets N5,000 - hello@techfair.example", "event, venue, ticket price, email"),
     [[r+"fields.event", "has", "tech fair"], [r+"fields.venue", "has", "landmark"], [r+"fields.ticket price", "has", "5,000"], [r+"fields.email", "eq", "hello@techfair.example"]]),
    ("Field not in the document.", E("Memo: the office closes early on Friday.", "amount, invoice number"),
     [[r+"fields.amount", "eq", None], [r+"fields.invoice number", "eq", None]]),
    ("Restaurant bill.", E("MAMA PUT KITCHEN  Table 6  Jollof x2 7,000  Zobo x2 1,600  Service 860  TOTAL 9,460", "restaurant, table, total"),
     [[r+"fields.restaurant", "has", "mama put"], [r+"fields.table", "has", "6"], [r+"fields.total", "has", "9,460"]]),
    ("Appointment text.", E("Hi Sade, your dental appointment with Dr. Lawal is on 22 January 2027 at 3:30 PM, Room 12.", "patient, doctor, date, time"),
     [[r+"fields.patient", "has", "sade"], [r+"fields.doctor", "has", "lawal"], [r+"fields.date", "has", "22 january 2027"], [r+"fields.time", "has", "3:30"]]),
])

C = lambda t, c: {"text": t, "categories": c}
def cc(q, t, c, want): return (q, C(t, c), [[r+"category", "eq", want], [r+"confidence", "atLeast", 0.5]])
save("osuwon-classify", "/classify", [
    cc("Ticket", "My invoice shows two users but we only have one.", "billing, technical, account, sales", "billing"),
    cc("Ticket", "The export button does nothing when I click it.", "billing, bug, feature request, how-to question", "bug"),
    cc("Question", "How do I add a second signature to my emails?", "billing, bug, feature request, how-to question", "how-to question"),
    cc("News", "Scientists report a new vaccine candidate reduced malaria cases in early trials.", "politics, health, sport, business", "health"),
    cc("Review", "It does the job. Nothing special, nothing broken.", "positive, neutral, negative", "neutral"),
    cc("Message", "URGENT: your account will be closed. Send your password now to keep it.", "phishing, newsletter, personal", "phishing"),
    cc("Intent", "I would like to move my booking from Tuesday to Thursday.", "new booking, reschedule, cancellation, complaint", "reschedule"),
    cc("Department", "My payslip is missing my overtime for October.", "it support, payroll, facilities, legal", "payroll"),
    cc("Topic", "The striker signed a four-year contract with the club.", "sports, finance, technology, law", "sports"),
    cc("Priority", "The whole production site is down and customers cannot order.", "low, medium, critical", "critical"),
])

ids = ["CVE-2021-3156", "CVE-2021-45046", "CVE-2022-3602", "CVE-2024-6387", "CVE-2022-42889", "CVE-2023-38545", "CVE-2019-11043", "CVE-2021-4034", "CVE-2018-8174", "CVE-2016-2183"]
asks = ["What is the CVSS v3 base score of {}?", "How severe is {}?", "What is the CVSS score for {}?", "Give the severity rating of {}.", "What is the CVSS v3.1 base score of {}?",
        "When was {} published, and how bad is it?", "Look up {}.", "Is {} being actively exploited, and what is its score?", "CVSS and severity for {}?", "What is the CVSS v3 base score of {}?"]
cases = []
for i, cve in enumerate(ids):
    for attempt in range(5):
        time.sleep(7)
        try:
            with urllib.request.urlopen(f"https://services.nvd.nist.gov/rest/json/cves/2.0?cveId={cve}", timeout=60) as res:
                c = json.load(res)["vulnerabilities"][0]["cve"]
            break
        except Exception as error:
            print("retry", cve, error)
    scores = c["metrics"].get("cvssMetricV31") or c["metrics"].get("cvssMetricV30")
    best = sorted(scores, key=lambda m: (m["source"] != "nvd@nist.gov", m["type"] != "Primary"))[0]["cvssData"]
    cases.append((asks[i].format(cve), {"cve_id": cve}, [
        [r+"cve_id", "eq", cve], [r+"cvss_score", "eq", best["baseScore"]], [r+"severity", "eq", best["baseSeverity"]],
        [r+"published", "eq", c["published"][:10]], [r+"kev.listed", "eq", "cisaExploitAdd" in c]]))
save("osuwon-cve", "/cve", cases)
print("written")
