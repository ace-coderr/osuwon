// Twenty contracts written on 2026-12-22, after the risk judge's instructions were frozen (deployed version
// 3c3686bb-3ffa-4b3b-a50d-83c354f3dc4c), and committed with their expected answers before any of them was run. Run once.
// Ten are risky and ten are not. Written without opening the pool rows. The same author wrote the judge and these, so this
// is not independent testing.
//
// Pass mark, fixed before the run: CORRECT (the level given is exactly the one below) at least 16 of 20, AND RISKY CAUGHT
// (a risky one called high or unlimited) at least 9 of 10. If it fails, the risk level is removed from covenant altogether.
export const CONTRACTS = [
  { id: "r01-licence-carries-on", risk: "high",
    text: "Unless the Subscriber writes to say otherwise at least 45 days before the anniversary, the licence carries on for a further year at the price then current." },
  { id: "r02-rules-altered-as-seen-fit", risk: "high",
    text: "The Landlord reserves the right to alter the house rules and the service charge from time to time as it sees fit, and the Tenant is bound by each alteration from the day it is posted in the lobby." },
  { id: "r03-weekly-addition", risk: "high",
    text: "Invoices are to be settled in 7 days. For every week an invoice stays unsettled a further EUR 35 is put on top of it." },
  { id: "r04-clients-after-leaving", risk: "high",
    text: "Terms of employment. 1. The Consultant joins the Agency on 1 March 2027 as a senior planner and reports to the head of planning. 2. The Consultant will work 37 hours a week from the Leeds office, and may work from home on two days a week by agreement with the head of planning. 3. The Agency will pay a salary of GBP 41,000 a year, monthly in arrears on the last working day. 4. The salary is reviewed each April; a review need not lead to an increase. 5. The Consultant is entitled to 27 days of holiday in each calendar year, plus public holidays, and agrees dates with the head of planning at least two weeks ahead. 6. A Consultant who is ill tells the head of planning before 10 a.m. on the first day. 7. The Agency will provide a laptop and a telephone, which the Consultant returns on the last working day. 8. The Agency will reimburse reasonable travel costs within 30 days of receiving receipts. 9. The Agency will pay for up to five days of training a year that both agree is useful. 10. Either side may end the employment with two months' written notice. 11. After leaving the Agency, and for the whole of the following year, the Consultant undertakes not to take work from any client the Consultant dealt with there. 12. A change to these terms is made in writing and signed by both. 13. The law of England and Wales applies." },
  { id: "r05-harmless-in-any-amount", risk: "unlimited",
    text: "The Haulier will hold the Warehouse harmless from any and every loss, cost or claim connected with the Haulier's visits, in whatever amount." },
  { id: "r06-franchisor-can-close", risk: "high",
    text: "The Franchisor may close this franchise on a fortnight's notice without giving a reason. The Franchisee is committed for the full five years and has no way to leave sooner." },
  { id: "r07-rejected-designs-too", risk: "high",
    text: "Design brief. The Freelancer will submit three concepts by 8 February 2027 and two rounds of changes to the chosen one. The Studio will pay ZAR 18,000 for the chosen concept on approval. All designs the Freelancer makes under this brief belong to the Studio outright and permanently, including the ones the Studio rejects and never pays for." },
  { id: "r08-only-one-side-capped", risk: "unlimited",
    text: "Hosting terms. The Provider shall keep the service available on business days and shall answer support requests within one working day. The Customer shall pay USD 600 a month. Whatever the cause, the Provider will never owe more than the fees of the last three months. No such restriction protects the Customer, who must meet in full every loss the Provider suffers from any breach by the Customer." },
  { id: "r09-puts-right-at-any-cost", risk: "unlimited",
    text: "If the Engineer's drawings are wrong, the Engineer pays all that it costs the Developer to put matters right, however much that comes to." },
  { id: "r10-group-behaviour", risk: "high",
    text: "The Tour Leader answers for the behaviour of everyone in the group and must make good, up to EUR 2,000, whatever any of them breaks at the hotel." },
  { id: "l01-table-flowers", risk: "low",
    text: "The Florist will arrange the table flowers for the dinner on 14 August 2027 and will be paid AED 2,300 on the day." },
  { id: "l02-both-can-leave", risk: "low",
    text: "The Club and the Coach can each bring this arrangement to an end with one month's notice in writing, for any reason." },
  { id: "l03-fee-is-the-most", risk: "low",
    text: "Whatever goes wrong, the most the Surveyor can be made to pay under this appointment is the fee the Surveyor has received for it." },
  { id: "l04-website-care", risk: "low",
    text: "Website care agreement. 1. The Developer shall apply security updates within five working days of their release and shall send the Owner a short report each month. 2. The Owner shall give the Developer the access needed to do the work. 3. The Owner shall pay NOK 2,400 a month within 30 days of each invoice. 4. Each of them shall keep the other's business information private for two years. 5. Either of them may end the agreement with 30 days' notice. 6. A change to these terms takes effect only when both have signed it. 7. Norwegian law applies." },
  { id: "l05-deposit-comes-back", risk: "low",
    text: "Rent of HKD 9,800 is due on the first day of each month. The deposit of HKD 19,600 is returned within 14 days of the Tenant leaving, less the cost of putting right any damage the Tenant caused." },
  { id: "l06-ends-unless-agreed", risk: "low",
    text: "This retainer ends on 31 December 2027. It does not continue after that date unless both sides agree a new term in writing." },
  { id: "l07-three-workshops", risk: "low",
    text: "The Trainer shall run three workshops of two hours each in March 2027 for a total fee of SEK 14,000, payable within 45 days of the last workshop." },
  { id: "l08-refund-if-cancelled", risk: "low",
    text: "If the Organiser cancels the fair, every stallholder's fee is refunded in full within 10 working days." },
  { id: "l09-chair-order", risk: "low",
    text: "Order terms. The Workshop will build 40 oak chairs to the approved sample and deliver them to the School by 30 July 2027. The School will inspect them within ten days, and the Workshop will repair or replace any chair that does not match the sample. The School will pay 30% of the price of GBP 6,200 with the order and the rest within 21 days of delivery. Neither the School nor the Workshop can be made to pay the other more than the price of the order under these terms. Each chair is to be 45 centimetres high at the seat, finished with two coats of clear water-based lacquer, and wrapped for transport. The Workshop will tell the School by 1 June 2027 if it expects any delay, and the two will then agree a new date in writing. Delivery is to the side entrance on a school day between 9 and 3, and the School will have someone there to sign the delivery note. Either of them may cancel the order without charge at any time before the Workshop has bought the timber, and the deposit is then returned within 14 days. A change to the order takes effect only when both have agreed it in writing. Each names one person the other can contact about the order. If they disagree, the head teacher and the owner of the Workshop will meet to settle it before either goes to court. English law applies." },
  { id: "l10-saturday-volunteer", risk: "low",
    text: "The Volunteer agrees to give four hours each Saturday to the library and to tell the Librarian a day ahead if unable to come." },
];
