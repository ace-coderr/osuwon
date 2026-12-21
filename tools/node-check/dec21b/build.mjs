// The second 2026-12-21 question set: 10 new covenant questions, written before the fixed miner saw any of them,
// and the one extract case about a VAT amount written with its rate. Run: node build.mjs
import { writeFileSync } from "node:fs";

const save = (name, path, cases) =>
  writeFileSync(new URL(`${name}.json`, import.meta.url), JSON.stringify({ path, cases: cases.map(([q, params, expect]) => ({ q, params, expect })) }, null, 1) + "\n");
const r = "result.";
const A = (contract) => ({ contract });

save("osuwon-covenant", "/audit", [
  ["Was the portal deployed on time?", A("The Vendor shall deploy the portal by 20 May 2026. The portal was deployed on 18 May 2026. As of 2 June 2026."),
    [[r + "verdict", "eq", "Compliant"], [r + "obligations", "has", "vendor"], [r + "obligations", "has", "met"]]],
  ["Was the audit report on time?", A("The Consultant shall deliver the audit report by 30 June 2026. The audit report was delivered on 9 July 2026. As of 15 July 2026."),
    [[r + "verdict", "eq", "Non-compliant"], [r + "obligations", "has", "consultant"]]],
  ["What must Lagos Cement do, and when?", A("Lagos Cement shall deliver 200 bags by 5 March 2027 and shall invoice Harbour Builders USD 3,200 by 12 March 2027."),
    [[r + "obligations", "has", "lagos cement"], [r + "obligations", "has", "2027-03-05"], [r + "obligations", "has", "2027-03-12"], [r + "obligations", "has", "3,200"]]],
  ["List the tenant's duties.", A("The Tenant shall pay the deposit of NGN 500,000 on signature and shall vacate the flat by 31 August 2027."),
    [[r + "obligations", "has", "tenant"], [r + "obligations", "has", "500,000"], [r + "obligations", "has", "2027-08-31"]]],
  ["How far has Atlas Media complied?", A("1. Atlas Media shall publish the report by 1 September 2026. 2. Atlas Media shall pay the editor GBP 800 by 10 October 2026. The report was published on 28 August 2026. The payment has not been made. As of 15 November 2026."),
    [[r + "verdict", "eq", "Partially compliant"], [r + "obligations", "has", "overdue"], [r + "obligations", "has", "met"]]],
  ["What are the red flags?", A("The Licensee waives all claims against the Licensor. The licence is perpetual and irrevocable. Fees are non-refundable."),
    [["result.risks", "has", "waiver"], ["result.risks", "has", "perpetual"], ["result.risks", "has", "non-refundable"]]],
  ["What is missing from this contract?", A("The Agency shall provide monthly reports. The Client may terminate on 30 days notice. Disputes shall be settled by arbitration in Accra. This agreement is governed by the laws of Ghana."),
    [[r + "missing_clauses", "lacks", "termination"], [r + "missing_clauses", "lacks", "governing law"], [r + "missing_clauses", "lacks", "dispute resolution"], [r + "obligations", "has", "agency"]]],
  ["What are the time limits?", A("The Seller shall ship the goods within 10 days of receiving payment. The Buyer shall pay within 30 days of the invoice."),
    [[r + "obligations", "has", "seller"], [r + "obligations", "has", "10 days"], [r + "obligations", "has", "buyer"], [r + "obligations", "has", "30 days"]]],
  ["Is the franchisee behind?", A("The Franchisee shall submit the annual accounts by 31 March 2027. As of 21 December 2026 nothing has been done."),
    [[r + "verdict", "eq", "Unclear"], [r + "obligations", "has", "2027-03-31"], [r + "obligations", "has", "not yet due"]]],
  ["What does the publisher commit to?", A("The Publisher shall print 5,000 copies of the book and shall pay the Author a royalty of 12 percent of net sales."),
    [[r + "obligations", "has", "publisher"], [r + "obligations", "has", "5,000"], [r + "obligations", "has", "royalty"]]],
]);

save("osuwon-extract", "/extract", [
  ["VAT with its rate (the case that failed on 2026-12-21).", { content: "INVOICE INV-3302 Issued 1 December 2026 to Kestrel Labs. Consulting: 12 hours at 15,000 = 180,000. VAT 7.5% = 13,500. Total due 193,500.", fields: "invoice number, client, vat, total due" },
    [[r + "fields.invoice number", "has", "inv-3302"], [r + "fields.client", "has", "kestrel labs"], [r + "fields.vat", "has", "13,500"], [r + "fields.total due", "has", "193,500"], [r + "rates.vat", "has", "7.5%"]]],
]);
console.log("written");
