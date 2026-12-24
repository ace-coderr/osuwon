// A small check with the real language model, on a local or deployed address:
//   node tools/covenant-stress/model-check.mjs http://127.0.0.1:8791
// Risk is judged by the model, so these contracts each carry one real risk or none; three word their duties without "shall",
// so the model has to read them.
const BASE = process.argv[2];
const CASES = [
  { id: "m1-renewal", risk: "high", verdict: "Compliant", status: ["met", "met"],
    text: "Quillon Piano Care Ltd shall tune the six pianos at Saltmarsh Music School on the first Monday of each month. Saltmarsh Music School shall pay GBP 390 within 14 days of each invoice. This agreement renews automatically for a further 24 months unless Saltmarsh Music School gives at least 6 months written notice before it ends. On 7 December 2026 Quillon Piano Care Ltd tuned all six pianos and sent an invoice for GBP 390. Saltmarsh Music School paid GBP 390 on 18 December 2026." },
  { id: "m2-unlimited", risk: "unlimited", verdict: "Partially compliant", status: ["met", "met late"],
    text: "The Rigger shall erect the lighting truss by 2 October 2026. The Venue shall pay GBP 870 within 10 days of erection. The Venue shall indemnify the Rigger against all claims without any limit. The truss was erected on 1 October 2026. The Venue paid GBP 870 on 26 October 2026." },
  { id: "m3-present-tense", risk: "low", verdict: "Partially compliant", status: ["met", "met late"],
    text: "The Potter supplies 60 glazed bowls to the Tea House by 1 August 2026. The Tea House pays GBP 660 within 14 days of delivery. The bowls were delivered on 30 July 2026. The Tea House paid GBP 660 on 1 September 2026." },
  { id: "m4-present-unread", risk: "low", verdict: "Unclear", status: null,
    text: "The Archer Club lets the lower meadow to the Scouts for their camp. The Scouts leave the meadow clean. A colleague of the warden cleared some litter on 3 August 2026." },
  { id: "m5-uplift", risk: "high", verdict: "Unclear", status: null,
    text: "The Depot stores the pallets for the Trader. Any charge still unpaid after its due date grows by 4% on the first of each month until cleared." },
  { id: "m6-wrong-thing", risk: "low", verdict: "Unclear", status: ["past due date, performance not stated", "past due date, performance not stated"],
    text: "The Glazier shall replace the north window by 1 June 2026. The Glazier shall replace the east window by 15 June 2026. The south window was replaced on 28 May 2026." },
];

let right = 0;
for (const c of CASES) {
  const res = await fetch(`${BASE}/audit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contract: c.text }) });
  const body = await res.json();
  const r = body.result;
  if (!res.ok || !r) { console.log(c.id, "no answer", res.status, body.error?.code); continue; }
  const got = r.obligation_details.filter((o) => !o.term_only).map((o) => o.status);
  const level = r.risk?.level ?? r.risk;
  const ok = level === c.risk && r.verdict === c.verdict && (!c.status || JSON.stringify(got) === JSON.stringify(c.status));
  if (ok) right++;
  console.log(c.id, ok ? "right" : "DIFFERS", `risk ${level} (${c.risk}) verdict ${r.verdict} (${c.verdict})`, JSON.stringify(got), (body.limits ?? []).filter((l) => /unavailable|not assessed|model/i.test(l)).join(" | ").slice(0, 160));
}
console.log(`${right}/${CASES.length}`);
