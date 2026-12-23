/*
 * Which risks a quotation actually states. The model can name a risk beside words that do not say it: "charges for paying
 * late" beside "pay EUR 900 within 30 days of delivery". One rule covers every kind on the checklist: a risk is kept only if
 * the words quoted say it. Lateness, a shared right and a fixed maximum are read from the sentence around the quotation.
 */

export type Kind = "late" | "refund" | "renewal" | "termination" | "liability" | "indemnity" | "onesided" | "restriction";

const flat = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();

/** A charge: something paid on top. */
const CHARGE = /\binterest\b|\bpenalt\w+|\bsurcharge\w*|\bfees?\b|\bfined?\b|\bfines\b|\bcharged?\b|\bcharges\b|\bextra\b|\badditional\b|\bfurther\b|\badded\b|\bon top\b|\bincreas\w+|\brises?\b|per ?cent|%|\bcosts? of (?:recover|collect|chas)\w+|\bdiscount\b[^.]{0,30}\b(?:lost|withdrawn)|\blos\w+ (?:the |any )?discount/i;
const LATE = /\blate\b|\blately\b|\bover[- ]?due\b|\bunpaid\b|\barrears\b|\bpast due\b|\bafter (?:the |its |their )?(?:due|date|day|\d)|\bnot (?:been )?(?:paid|made|received|settled)\b|\bnot (?:paid|made|received|settled)? ?(?:on time|when due)|\bfail\w* to (?:pay|settle|return|deliver|collect)|\bmiss\w*\b|\bdelay\w*|\bbehind\b|\bbeyond\b|\boutstanding\b|\bunsettled\b|\bnot (?:\w+ )?(?:paid|cleared|settled|received|met)\b|\b(?:stays?|remains?) (?:open|unpaid|unsettled|outstanding)\b|\bif\b[^.]{0,60}\b(?:after|later than)\b|\b(?:received|arrives?|reaches?|paid|returned) (?:after|later)\b/i;

const NOT_RETURNED = /non[- ]?refundable|non[- ]?returnable|\bnot (?:be )?(?:refundable|returned|refunded|repaid|given back|paid back)\b|\bno refunds?\b|\bforfeit\w*|\b(?:keeps?|retains?|kept|retained)\b[^.]{0,30}\b(?:deposit|fees?|money|payments?|sums?|amounts?|balance|retainer|advance|it)\b(?![^.]{0,30}\b(?:private|confidential|secret|safe)\b)|\b(?:deposit|fee|money|payment|sum|amount|balance|retainer|advance)\b[^.]{0,40}\b(?:kept|retained)\b|\bretention\b|\bwithh\w+|\bheld back\b|\bholds? back\b|\bdeduct\w*|\bless (?:the |any )?(?:cost|charge|amount|sum)|\bset(?:s|ting)? (?:it |any )?off\b|\bstays? with\b|\blost\b|\bloses?\b|\b(?:no|none of)\b[^.]{0,40}\b(?:returned|refunded|repaid|given back)|\b(?:pays?|paid|due|payable|charged|owed?)\b[^.]{0,80}\b(?:even if|even when|whether or not|regardless|in any event)\b/i;

/** "It does not continue after that date unless both agree" is the opposite of renewing by itself. */
const NOT_RENEWED = /\b(?:does|do|will|shall) not (?:\w+ )?(?:continue|renew|extend|roll|carry)\w*/i;
const RENEWAL = /\b(?:renews?|renewed|renewal|continu\w+|extend\w*|rolls?|rolled|carr(?:y|ies|ied) on|runs? on|stays? in (?:force|place)|remains? in (?:force|effect|place))\b[^.]{0,100}\b(?:automatic\w*|unless|until|by itself|of itself|further|successive|another|each|every|again|same (?:term|period)|without)\b|\b(?:automatic\w*|unless)\b[^.]{0,100}\b(?:renew\w*|continu\w+|extend\w*|rolls?|carr(?:y|ies) on)\b|\b(?:year|month|week|term) (?:to|by|after) (?:year|month|week|term)\b|\b(?:renews?|continues?) (?:automatically|by itself)|\b(?:another|further|again)\b[^.]{0,80}\bunless\b|\bunless\b[^.]{0,80}\b(?:another|further|again)\b/i;

const ACT = "(?:end\\w*|terminat\\w*|cancel\\w*|clos\\w+|withdraw\\w*|stop\\w*|suspend\\w*|chang\\w+|alter\\w*|var(?:y|ies)|amend\\w*|revis\\w+|modif\\w+|increas\\w+|rais\\w+|reduc\\w+|replac\\w+|remov\\w+|refus\\w+|mov(?:e|es|ing)|set\\w*|reassign\\w*|substitut\\w+|switch\\w*|adjust\\w*|reset\\w*|drop\\w*|call\\w* off|bring\\w*|put(?:s|ting)? (?:up|down)|lift\\w*|cut\\w*|impos\\w+|decid\\w+|add\\w*|tak(?:e|es|ing) (?:back|away)|recall\\w*|paus\\w+|freez\\w+|extend\\w*|shorten\\w*|dismiss\\w*)";
const ONE_CAN = new RegExp(`\\b(?:may|can|might|reserves? the right to|has (?:the|a) right to|is (?:free|entitled|able) to|at (?:its|his|her|their) (?:sole |own |absolute )?(?:discretion|option|choice))\\b[^.]{0,80}\\b${ACT}\\b`, "i");
const AT_WILL = /\b(?:for any reason|for no reason|without (?:giving )?(?:a |any )?reasons?|whenever (?:it|he|she|they)\b|as (?:it|he|she|they) (?:sees? fit|pleases?|chooses?|likes?|wish\w*|think\w*|decides?)|(?:sole|absolute) discretion|from time to time|without (?:the )?(?:consent|agreement) of)/i;
const CHANGES_AT_WILL = new RegExp(`\\b${ACT}\\b`, "i");
const CANNOT_LEAVE = /\b(?:may|can|shall|must|will) not(?: \w+){0,3}? (?:end|leave|exit|cancel\w*|terminat\w*|withdraw|get out|opt out)\b|\bcannot(?: \w+){0,3}? (?:end|leave|exit|cancel\w*|terminat\w*|withdraw|get out)\b|\bno (?:way|right|option|entitlement) (?:to|of)\b[^.]{0,30}\b(?:leav\w+|end\w*|cancel\w*|terminat\w*)|\bnon[- ]?cancell?able|\birrevocabl|\bno (?:early )?(?:termination|cancellation)|\bcommitted (?:for|to)\b|\bbound (?:for|to remain)\b|\blocked in\b|\bminimum (?:term|period|commitment)/i;
/** A right to end that both sides share. */
const SHARED = /\b(?:either|each) (?:party|side|of (?:them|the parties|us))\b[^.]{0,30}\b(?:may|can|is free|is entitled|has)\b|\bboth (?:parties|sides)\b[^.]{0,20}\b(?:may|can)\b|\b(?:may|can) each\b|\beach (?:may|can)\b/i;

const NO_CAP = /\bunlimited\b|\buncapped\b|\bno (?:upper )?(?:limit|cap|maximum|ceiling)\b|without (?:any )?(?:upper )?(?:limit|cap|maximum|ceiling)\b|however (?:much|high|large|great)|whatever\b|any and (?:all|every)|\b(?:all|any|every) (?:and every )?(?:loss|losses|cost|costs|claim|claims|damage|damages|expense|expenses|liabilit\w+)\b|\bthe whole\b|\b(?:liable|responsible|pays?)\b[^.]{0,40}\bin full\b|\bfull (?:cost|amount|value)\b|(?:limit|cap|maximum)[^.]{0,80}\bnot apply|\bnot (?:be )?(?:limited|capped)\b/i;
const LIABLE = /\bliab\w+|\bresponsib\w+|\bbears?\b|\bborne\b|\bcompensat\w+|\breimburs\w+|\bmake(?:s)? good\b|\bmade good\b|\bpay(?:s)? (?:for |all |whatever )|\bpayable for\b|\bdamages\b|\bloss\w*\b/i;
const CAPPED = /\b(?:limited|capped|restricted) (?:to|at)\b|\b(?:not|never) (?:to )?exceed|\bno more than\b|\bnot more than\b|\bat most\b|\bthe most\b[^.]{0,80}\b(?:pay|liab\w+|owed?)\b|\bmaximum (?:of|is)\b|\bup to (?:[A-Z]{3}|[$€£₦])\s?\d/i;
const EXCEPT = /\bexcept\w*|\bsave (?:for|that|where|in)\b|\bother than\b|\bnot apply|\bdoes not limit\b|\bexclud\w+|\bbut not\b|\bunless\b|\bapart from\b/i;

const INDEMNITY = /\bindemni\w+|\bhold\w*\b[^.]{0,40}\bharmless\b|\bsave\w* harmless\b|\bkeep\w*\b[^.]{0,30}\bharmless\b/i;
const ONE_SIDED = /\banswer(?:s|able)? for\b|\bresponsible for\b[^.]{0,80}\b(?:caused by|guests?|others?|any(?:one|body)|third|their|its (?:guests|visitors|staff|users))|\bfor (?:the )?(?:acts?|behaviour|conduct|debts?|defaults?) of\b|\bat (?:its|his|her|their|the [\w-]+'s) (?:own |sole )?risk\b|\bwhoever\b|\bhowever (?:it is |they are )?caused\b|\b(?:even if|even when|even where|whether or not|regardless of|no matter)\b|\bguarantees?\b[^.]{0,40}\b(?:debts?|obligations?|payment)|\bstands? (?:as )?surety\b|\bjointly and severally\b|\bcaused by (?:its|his|her|their) (?:guests?|visitors?|customers?|performers?|users?|children)|\bwhatever\b[^.]{0,40}\b(?:breaks?|damages?|does|happens)\b|\bany of them\b|\bprocure that\b|\b(?:ensure|see to it) that (?:its|their|each|every|all)\b[^.]{0,60}\b(?:compl\w+|observ\w+|obey\w*)/i;

const NOT_TO = "(?:compet\\w*|solicit\\w*|approach\\w*|poach\\w*|work\\w*|deal\\w*|trad\\w*|take\\w*|open\\w*|set(?:ting)? up|start\\w*|engag\\w*|hir\\w+|employ\\w*|sell\\w*|sold|buy\\w*|purchas\\w+|suppl\\w+|promot\\w+|advertis\\w+|represent\\w*|serv\\w+|contact\\w*|join\\w*|run\\w*|offer\\w*|provid\\w+|act\\w*|teach\\w*|perform\\w*|manufactur\\w+|distribut\\w+)";
const RESTRICTION = new RegExp(
  `\\b(?:not|never|neither)\\b(?: to)?(?: \\w+){0,3}? ${NOT_TO}\\b|\\bno (?:competing|other)\\b|\\bnon[- ]?(?:compet\\w*|solicit\\w*)|\\brestrain\\w*|\\bexclusiv\\w+|\\b(?:solely|only) (?:from|with|to|for|through)\\b|\\bsole (?:supplier|provider|source|agent|distributor)\\b|for ?ever\\b|\\bfor all time\\b|\\bwithout limit of time\\b|\\bperpetu\\w+|\\bin perpetuity\\b|\\birrevocabl\\w+|\\bpermanent\\w*|\\boutright\\b|\\bwaiv\\w+|\\bgiv\\w+ up\\b|\\bsurrender\\w*|\\brenounc\\w+|\\bforgo\\w*|\\breleases?\\b[^.]{0,40}\\b(?:claims?|rights?)|\\bassigns?\\b|\\btransfers?\\b[^.]{0,40}\\b(?:rights?|ownership|title|copyright)|\\bbelongs? to\\b|\\bbecomes? the property\\b|\\bproperty of\\b|\\bowns? (?:all|every)\\b|\\bno (?:claim|right)\\b`,
  "i",
);

/** The kinds of risk these words state. `sentence` is the sentence the quotation is in. */
export function statedKinds(quote: string, sentence: string): Kind[] {
  const q = flat(quote);
  const s = flat(sentence);
  const found: Kind[] = [];
  if (CHARGE.test(q) && LATE.test(s)) found.push("late");
  if (NOT_RETURNED.test(q)) found.push("refund");
  if (RENEWAL.test(q) && !NOT_RENEWED.test(q)) found.push("renewal");
  if (CANNOT_LEAVE.test(q) || ((ONE_CAN.test(q) || (AT_WILL.test(q) && CHANGES_AT_WILL.test(s))) && !SHARED.test(s))) found.push("termination");
  if (INDEMNITY.test(q)) found.push("indemnity");
  if (ONE_SIDED.test(q)) found.push("onesided");
  if ((NO_CAP.test(q) || LIABLE.test(q)) && !(CAPPED.test(s) && !EXCEPT.test(s))) found.push("liability");
  if (RESTRICTION.test(q)) found.push("restriction");
  return found;
}

/** "Unlimited" needs words that leave someone's payment open, with no maximum beside them. */
export function statesNoMaximum(quote: string, sentence: string): boolean {
  const q = flat(quote);
  const s = flat(sentence);
  return (NO_CAP.test(q) || INDEMNITY.test(q) || LIABLE.test(q)) && !(CAPPED.test(s) && !EXCEPT.test(s));
}

/** The kind a reason speaks of, with the kinds of words that bear it out. Null when the reason names none of them. */
function claimed(why: string): Kind[] | null {
  if (/\blate\b|\bover[- ]?due\b|\barrears\b|\bpenalt\w+|\bsurcharge/i.test(why)) return ["late"];
  if (/\brefund\w*|non[- ]?return|\bnot returned\b|\bforfeit\w*|\bheld back\b|\bwithh\w+|\bdeduct\w*/i.test(why)) return ["refund"];
  if (/\brenew\w*|\brolls? over\b|\bcontinues? (?:by itself|automatically)/i.test(why)) return ["renewal"];
  if (/\bindemn\w+|\bharmless\b|\bliab\w+|\bmaximum\b|\buncapped\b|\bunlimited\b|\bresponsib\w+|\banswers? for\b|\bbears?\b/i.test(why)) return ["indemnity", "liability", "onesided"];
  if (/\bcompet\w*|\bsolicit\w*|\brestrict\w*|\bban\w*\b|\bexclusiv\w*|\bwaiv\w+|\bgives? up\b|for ?ever\b|\bperpetu\w+|\brights?\b/i.test(why) && !/\b(?:terminat|cancel|\bend)/i.test(why)) return ["restriction", "refund"];
  if (/\bend\b|\bends\b|\bterminat\w*|\bcancel\w*|\bleav\w+|\bexit\b|\bchang\w+|\balter\w*|\brevis\w+|\bamend\w*/i.test(why)) return ["termination", "renewal"];
  return null;
}

const PLAIN: Record<Kind, string> = {
  late: "there is a charge for paying late",
  refund: "money is not returned or is held back",
  renewal: "it continues or renews by itself",
  termination: "one side can end or change the deal",
  indemnity: "one side must indemnify the other",
  onesided: "one side answers for other people or for loss it may not cause",
  liability: "one side's liability has no stated maximum",
  restriction: "one side is restricted or gives up a right",
};

/** The reason to give for these words: the model's own where the words bear it out, or else what the words do state. */
export const reasonFor = (why: string, kinds: Kind[], quote: string): string => {
  const want = claimed(why);
  if (!want || want.some((k) => kinds.includes(k))) return why;
  return kinds[0] === "termination" && CANNOT_LEAVE.test(flat(quote)) ? "one side is barred from ending the deal" : PLAIN[kinds[0]];
};
