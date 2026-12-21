// Writes the 2026-12-21 question set: 10 new questions each for the covenant, extract and classify miners.
// The expected values are fixed here, before any miner has answered these questions. Run: node build.mjs
import { writeFileSync } from "node:fs";

const save = (name, path, cases) => {
  if (cases.length !== 10) throw new Error(`${name}: ${cases.length} cases`);
  writeFileSync(new URL(`${name}.json`, import.meta.url), JSON.stringify({ path, cases: cases.map(([q, params, expect]) => ({ q, params, expect })) }, null, 1) + "\n");
};
const r = "result.";

const A = (contract) => ({ contract });
save("osuwon-covenant", "/audit", [
  ["What does the vendor owe, and by when?", A("The Vendor shall deliver the training materials by 12 February 2027 and shall provide two on-site sessions by 26 March 2027."),
    [[r + "obligations", "has", "vendor"], [r + "obligations", "has", "2027-02-12"], [r + "obligations", "has", "2027-03-26"]]],
  ["Is anything late?", A("1. Kano Print shall supply 500 banners by 3 November 2026. 2. Zenith Events shall pay NGN 1,200,000 by 15 January 2027. As at 20 December 2026 no banners have been supplied."),
    [[r + "verdict", "eq", "Non-compliant"], [r + "obligations", "has", "overdue"], [r + "obligations", "has", "not yet due"]]],
  ["Did the contractor comply?", A("The Contractor shall complete the roof repair by 14 May 2026. The roof repair was completed on 11 May 2026. As of 1 June 2026."),
    [[r + "verdict", "eq", "Compliant"], [r + "obligations", "has", "contractor"]]],
  ["Which payments does the buyer make?", A("Clause 1. The Buyer shall pay a down payment of EUR 4,000 on signing. Clause 2. The Buyer shall pay the remaining EUR 6,000 within 30 days of delivery."),
    [[r + "obligations", "has", "4,000"], [r + "obligations", "has", "6,000"], [r + "obligations", "has", "30 days"]]],
  ["Which terms are risky?", A("The Provider may end this agreement at any time without notice. This plan shall renew automatically each year."),
    [["result.risks", "has", "automatic renewal"], ["result.risks", "has", "alone"]]],
  ["Who maintains what?", A("The Lessor shall replace broken windows within 10 days of notice. The Lessee shall pay the water bill and shall not sublet the unit."),
    [[r + "obligations", "has", "lessor"], [r + "obligations", "has", "10 days"], [r + "obligations", "has", "sublet"]]],
  ["Are termination and governing law covered?", A("The Developer shall deliver the app by 5 August 2027. Either party may terminate on 14 days notice. This contract is governed by the laws of Kenya."),
    [[r + "missing_clauses", "lacks", "termination"], [r + "missing_clauses", "lacks", "governing law"], [r + "obligations", "has", "app"]]],
  ["Is the printer fully compliant?", A("(a) The Printer shall deliver the posters by 10 July 2026. (b) The Printer shall deliver the flyers by 20 July 2026. As of 1 August 2026, the posters were delivered on 9 July 2026. The flyers have not been delivered."),
    [[r + "verdict", "eq", "Partially compliant"], [r + "obligations", "has", "met"], [r + "obligations", "has", "overdue"]]],
  ["Who owes what to whom?", A("Sahel Farms shall sell 40 tonnes of maize to Okoro Mills. Okoro Mills shall collect the maize and shall pay USD 18,000 by 28 February 2027."),
    [[r + "obligations", "has", "sahel farms"], [r + "obligations", "has", "okoro mills"], [r + "obligations", "has", "2027-02-28"]]],
  ["Check the late-delivery penalty.", A("The Supplier shall ship the goods by 15 September 2027. For each day of delay the Supplier shall pay the Buyer a penalty of GBP 100."),
    [[r + "obligations", "has", "supplier"], [r + "obligations", "has", "2027-09-15"], ["result.risks", "has", "penalty"]]],
]);

const E = (content, fields) => ({ content, fields });
save("osuwon-extract", "/extract", [
  ["Flight confirmation.", E("Flight confirmation: Air Savanna AS204, Abuja to Accra. Passenger Tunde Alabi. Departs 12 April 2027 at 07:45. Fare USD 412.", "airline, passenger, departure date, fare"),
    [[r + "fields.airline", "has", "savanna"], [r + "fields.passenger", "has", "tunde alabi"], [r + "fields.departure date", "has", "12 april 2027"], [r + "fields.fare", "has", "412"]]],
  ["Electricity bill.", E("ELECTRICITY BILL. Account 55-20931. Customer: Halima Yusuf. Period: October 2026. Units used: 318 kWh. Amount due: N24,780. Due date 5 December 2026.", "account number, customer, units used, amount due"),
    [[r + "fields.account number", "has", "55-20931"], [r + "fields.customer", "has", "halima yusuf"], [r + "fields.units used", "has", "318"], [r + "fields.amount due", "has", "24,780"]]],
  ["Job advert.", E("Vacancy: Data Analyst at Greenfield Bank, Port Harcourt. Salary range N350,000 - N420,000 monthly. Apply by 30 November 2026 to careers@greenfield.example.", "job title, employer, location, deadline, email"),
    [[r + "fields.job title", "has", "data analyst"], [r + "fields.employer", "has", "greenfield bank"], [r + "fields.location", "has", "port harcourt"], [r + "fields.deadline", "has", "30 november 2026"], [r + "fields.email", "eq", "careers@greenfield.example"]]],
  ["Rent receipt.", E("RECEIPT No. 20931 Date: 3 Dec 2026 Received from Bola Ige the sum of 75,000 for rent, July to September.", "receipt number, payer, amount, purpose"),
    [[r + "fields.receipt number", "has", "20931"], [r + "fields.payer", "has", "bola ige"], [r + "fields.amount", "has", "75,000"], [r + "fields.purpose", "has", "rent"]]],
  ["Fields not in the text.", E("Reminder: team lunch on Thursday at noon.", "phone number, invoice total"),
    [[r + "fields.phone number", "eq", null], [r + "fields.invoice total", "eq", null]]],
  ["Medicine label.", E("PARACETAMOL TABLETS 500 mg. Batch B4471. Manufactured 03/2026. Expires 03/2028. Pack of 24.", "product, strength, batch number, expiry date"),
    [[r + "fields.product", "has", "paracetamol"], [r + "fields.strength", "has", "500 mg"], [r + "fields.batch number", "has", "b4471"], [r + "fields.expiry date", "has", "03/2028"]]],
  ["Email header.", E("From: Amaka Eze <amaka@harbor.example>\nTo: Dele Bass\nSubject: Contract renewal\nDate: 9 December 2026", "sender, recipient, subject, date"),
    [[r + "fields.sender", "has", "amaka@harbor.example"], [r + "fields.recipient", "has", "dele bass"], [r + "fields.subject", "has", "contract renewal"], [r + "fields.date", "has", "9 december 2026"]]],
  ["Invoice.", E("INVOICE INV-3302 Issued 1 December 2026 to Kestrel Labs. Consulting: 12 hours at 15,000 = 180,000. VAT 7.5% = 13,500. Total due 193,500.", "invoice number, client, vat, total due"),
    [[r + "fields.invoice number", "has", "inv-3302"], [r + "fields.client", "has", "kestrel labs"], [r + "fields.vat", "has", "13,500"], [r + "fields.total due", "has", "193,500"]]],
  ["Car rental.", E("Rental agreement: Toyota Corolla, plate KJA 482 AB, rented by Ifeanyi Okeke from 8 January 2027 to 11 January 2027. Daily rate N45,000.", "vehicle, plate number, renter, daily rate"),
    [[r + "fields.vehicle", "has", "corolla"], [r + "fields.plate number", "has", "kja 482 ab"], [r + "fields.renter", "has", "ifeanyi okeke"], [r + "fields.daily rate", "has", "45,000"]]],
  ["Weather bulletin.", E("Weather bulletin 14 December 2026: Lagos will see thunderstorms with a high of 31 C and a low of 24 C. Wind 18 km/h from the southwest.", "city, high temperature, low temperature, wind speed"),
    [[r + "fields.city", "has", "lagos"], [r + "fields.high temperature", "has", "31"], [r + "fields.low temperature", "has", "24"], [r + "fields.wind speed", "has", "18"]]],
]);

const cc = (q, text, categories, want) => [q, { text, categories }, [[r + "category", "eq", want], [r + "confidence", "atLeast", 0.5]]];
save("osuwon-classify", "/classify", [
  cc("Ticket", "My card was charged twice for the same order.", "billing, shipping, product defect, account access", "billing"),
  cc("Ticket", "The app crashes whenever I upload a photo larger than 5 MB.", "bug, feature request, billing, how-to question", "bug"),
  cc("Ticket", "Can you add a dark mode to the dashboard?", "bug, feature request, billing, how-to question", "feature request"),
  cc("News", "The central bank raised interest rates by half a point today.", "politics, health, sport, business", "business"),
  cc("Review", "The hotel was spotless and the staff were wonderful!", "positive, neutral, negative", "positive"),
  cc("Message", "Congratulations! You have won a prize. Click here and enter your bank details to claim it.", "phishing, newsletter, personal", "phishing"),
  cc("Intent", "Please cancel my reservation for Saturday and refund the deposit.", "new booking, reschedule, cancellation, complaint", "cancellation"),
  cc("Department", "My laptop will not connect to the office Wi-Fi.", "it support, payroll, facilities, legal", "it support"),
  cc("Topic", "The goalkeeper saved two penalties in the final.", "sports, finance, technology, law", "sports"),
  cc("Priority", "There is a small typo in the footer of the homepage.", "low, medium, critical", "low"),
]);
console.log("written");
