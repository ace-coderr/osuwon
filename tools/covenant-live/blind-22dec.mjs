// Fifteen contracts written on 2026-12-22, after covenant's risk and heading rules were widened, and committed with their
// expected answers before any of them was run. They were run once; the result is in evidence/covenant-blind-run.txt.
// Written without opening the pool rows. The same author wrote the rules and these, so this is not independent testing.
// The risk level expected is what a careful reader would say: "unlimited" if someone's exposure has no ceiling; "high" if a term
// exposes one side (renews by itself, a charge for paying late, changed or ended by one side, money not returned, a grant for
// ever, rights given up, a bar on competing, answering for other people); otherwise "low".
export const CONTRACTS = [
  { id: "n01-loss-however-large", risk: "unlimited", figures: [],
    text: "The Exporter shall bear the whole of any loss the Importer suffers through late shipment, however large that loss may be." },
  { id: "n02-liability-capped", risk: "low", figures: ["NZD 5,000"],
    text: "The Cleaner's total liability for damage to the premises shall not exceed NZD 5,000. The Cleaner shall attend every weekday before 8 a.m." },
  { id: "n03-no-rival-shop", risk: "high", figures: ["24 months", "3 miles"],
    text: "For 24 months after leaving, the Baker must not open a bakery within 3 miles of the Employer's shop." },
  { id: "n04-permit-rolls-over", risk: "high", figures: ["6 months", "14 days"],
    text: "This parking permit lasts 6 months. It rolls over for another 6 months each time unless the Driver cancels in writing 14 days before it ends." },
  { id: "n05-late-surcharge", risk: "high", figures: ["CHF 240", "5%"],
    text: "The Member shall pay the subscription of CHF 240 by 1 April 2027. A surcharge of 5% is added to any amount paid late." },
  { id: "n06-plain-order", risk: "low", figures: ["2,000", "GBP 780", "30 days"],
    text: "The Printer shall deliver 2,000 brochures to the Charity by 15 May 2027. The Charity shall pay GBP 780 within 30 days of delivery." },
  { id: "n07-price-changed-at-will", risk: "high", figures: [],
    text: "The Provider may revise its charges whenever it chooses by posting them on its website. The Subscriber shall pay the charges in force each month." },
  { id: "n08-either-may-leave", risk: "low", figures: ["60 days"],
    text: "Either party may end this agreement by giving the other 60 days' written notice. Each party shall pay its own costs of closing the arrangement." },
  { id: "n09-fee-not-returned", risk: "high", figures: ["EUR 150"],
    text: "The Student shall pay a booking fee of EUR 150, which will not be returned for any reason. Classes start on 6 September 2027." },
  { id: "n10-damage-by-guests", risk: "high", figures: ["10 days"],
    text: "The Organiser is responsible for any damage caused by its guests and performers, and shall repair it within 10 days." },
  { id: "n11-examples-not-unlimited", risk: "low", figures: ["40 people", "ZAR 6,400"],
    text: "The Caterer shall supply lunch for 40 people, including, without limitation, vegetarian options, on 9 June 2027 for a price of ZAR 6,400." },
  { id: "n12-images-for-all-time", risk: "high", figures: [],
    text: "The Photographer gives the Agency the right to use the images anywhere and for all time without further payment." },
  { id: "n13-panels-overdue", risk: "low", figures: ["USD 4,200"], verdict: "Non-compliant",
    text: "The Installer shall fit the solar panels by 3 November 2026 for a fee of USD 4,200. Today is 22 December 2026 and nothing has been delivered." },
  { id: "n14-claims-given-up", risk: "high", figures: [],
    text: "The Guest gives up any right to claim against the Hotel for loss of belongings, whatever the cause." },
  { id: "n15-no-maximum-payable", risk: "unlimited", figures: [],
    text: "The Auditor accepts that there is to be no maximum on what it may have to pay the Company for a breach of duty." },
];
