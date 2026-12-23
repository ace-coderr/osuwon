/*
 * Which risks a quotation can be said to state. The model can name a risk beside words that do not say it: "charges for paying
 * late" beside "pay EUR 900 within 30 days of delivery". One rule covers every kind on the checklist: a risk is kept only if
 * the quoted words hold what that risk is made of. A late charge needs a fee, interest, penalty or added sum, and lateness; a
 * bar needs a "not" or an "only"; and so on. The test is for the ingredient, not for a set phrase, so that a risk worded in an
 * unforeseen way is still left to the model's judgement. A bare duty with its price and date holds none of them.
 */

export type Kind = "late" | "refund" | "renewal" | "termination" | "liability" | "restriction";

const flat = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();

const CHARGE = /\binterest\b|\bpenalt\w+|\bsurcharg\w+|\bfees?\b|\bfine[sd]?\b|\bcharg\w+|\bextra\b|\badditional\b|\bfurther\b|\badd(?:s|ed|ing)?\b|\bon top\b|\bincreas\w+|\brise[sn]?\b|per ?cent|%|\bcosts?\b|\bdiscount\b/i;
const LATE = /\blate\w*|\bover[- ]?due\b|\bunpaid\b|\bunsettled\b|\barrears\b|\bpast due\b|\bafter\b|\bnot (?:\w+ )?(?:paid|made|cleared|settled|received|met|on time)\b|\bfail\w*|\bmiss\w*|\bdelay\w*|\bbehind\b|\bbeyond\b|\boutstanding\b|\b(?:stays?|remains?) open\b|\bdefault\w*|\bif\b/i;

/** Money, or something paid for, that may not come back. */
const KEPT = /\brefund\w*|\breturn\w*|\brepa(?:y|id)\w*|\bgiven back\b|\bpaid back\b|\bforfeit\w*|\bkeeps?\b(?![^.]{0,40}\b(?:private|confidential|secret|safe|clean|informed|records?)\b)|\bkept\b|\bretain\w*|\bretention\b|\bwithh\w+|\bheld\b|\bholds?\b|\bdeduct\w*|\bless\b|\bset(?:s|ting)? (?:it |any )?off\b|\bstays? with\b|\blos\w+|\blaps\w+|\bexpir\w+|\beven (?:if|when)\b|\bwhether or not\b|\bregardless\b/i;
/** Carrying on into a further term. */
const AGAIN = /\brenew\w*|\bcontinu\w+|\bextend\w*|\broll\w*|\bcarr(?:y|ies|ied)\b|\bruns? on\b|\bagain\b|\banother\b|\bfurther\b|\bafresh\b|\bfresh\b|\bnew (?:term|period|year)\b|\bautomatic\w*|\b(?:year|month|week|term) (?:to|by|after) (?:year|month|week|term)\b|\bunless\b|\buntil\b|\bstays? in\b|\bremains? in\b|\bsuccessive\b/i;
const NOT_RENEWED = /\b(?:does|do|will|shall) not (?:\w+ )?(?:continue|renew|extend|roll|carry)\w*/i;
/** A choice for one side, a change or an end, or a bar on leaving. */
const CHOICE = /\bmay\b|\bcan\b|\bmight\b|\bentitled\b|\bright to\b|\bfree to\b|\bdiscretion\b|\boption\b|\bwhenever\b|\bas (?:it|he|she|they) \w+|\bany (?:time|moment|reason)\b|\bno reason\b|\bwithout\b|\bfrom time to time\b|\bend\w*|\bterminat\w*|\bcancel\w*|\bleav\w+|\bwithdraw\w*|\bnot\b|\bno\b|\bcommitted\b|\bbound\b|\btied\b|\blocked\b|\bminimum\b|\birrevocabl\w+/i;
/** A right to end that both sides share. */
const SHARED = /\b(?:either|each) (?:party|side|of (?:them|the parties|us))\b[^.]{0,30}\b(?:may|can|is free|is entitled|has)\b|\bboth (?:parties|sides)\b[^.]{0,20}\b(?:may|can)\b|\b(?:may|can) each\b|\beach (?:may|can)\b/i;
/** Answering for something: a word of responsibility or harm, or one that leaves the amount open. */
const ANSWERS = /\bliab\w+|\bresponsib\w+|\bindemn\w+|\bharmless\b|\bguarant\w+|\bsurety\b|\bbears?\b|\bborne\b|\brisk\b|\bloss\w*|\blose\w*|\bdamage\w*|\bclaims?\b|\bdebts?\b|\bexpens\w+|\bcosts?\b|\bcompensat\w+|\breimburs\w+|\brepa(?:y|id)\w*|\bmake(?:s)? good\b|\banswer(?:s|able)?\b|\bprocure\b|\bensure\b|\ball\b|\bany\b|\bevery\w*|\bwhatever\b|\bwhoever\b|\bhowever\b|\bwhether\b|\bregardless\b|\bno matter\b|\beven\b|\bjointly\b|\bunlimited\b|\buncapped\b/i;
/** A limit on what someone may do, or something given away. */
const LIMITS = /\bnot\b|\bno\b|\bnever\b|\bneither\b|\bcannot\b|n't\b|\bnon-\w+|\bonly\b|\bsole(?:ly)?\b|\bexclusiv\w+|\brestrain\w*|\brestrict\w*|\bwaiv\w+|\bgiv\w+ up\b|\bsurrender\w*|\brenounc\w+|\bforgo\w*|\brelease\w*|\bassign\w*|\btransfer\w*|\bbelong\w*|\bbecomes?\b|\bproperty\b|\bown\w*|\brights?\b|\blicen[cs]\w+|\bever\b|\bfor ?ever\b|\bperpetu\w+|\ball time\b|\birrevocabl\w+|\bpermanent\w*|\boutright\b/i;

const CAPPED = /\b(?:limited|capped|restricted) (?:to|at)\b|\b(?:not|never) (?:to )?exceed|\bno more than\b|\bnot more than\b|\bat most\b|\bthe most\b[^.]{0,80}\b(?:pay|liab\w+|owed?)\b|\bmaximum (?:of|is)\b|\bup to (?:[A-Z]{3}|[$€£₦])\s?\d/i;
const EXCEPT = /\bexcept\w*|\bsave (?:for|that|where|in)\b|\bother than\b|\bnot apply|\bdoes not limit\b|\bexclud\w+|\bbut not\b|\bunless\b|\bapart from\b/i;
/** A limit with no exception leaves nothing open. */
const fixedMost = (sentence: string) => CAPPED.test(sentence) && !EXCEPT.test(sentence);
/** Answering for other people, or whoever is at fault, stays a risk under a limit. */
const FOR_OTHERS = /\bguarant\w+|\banswer(?:s|able)? for\b|\bwhoever\b|\bwhether or not\b|\bregardless\b|\bno matter\b|\beven (?:if|when|where)\b|\bhowever (?:it is |they are )?caused\b|\bcaused by\b|\bof (?:others|any(?:one|body))\b/i;

/** The kinds of risk these words could state. `sentence` is the sentence the quotation is in. */
export function statedKinds(quote: string, sentence: string): Kind[] {
  const q = flat(quote);
  const s = flat(sentence);
  const found: Kind[] = [];
  if (CHARGE.test(q) && LATE.test(s)) found.push("late");
  if (KEPT.test(q)) found.push("refund");
  if (AGAIN.test(q) && !NOT_RENEWED.test(q)) found.push("renewal");
  if (CHOICE.test(q) && !SHARED.test(s)) found.push("termination");
  if (ANSWERS.test(q) && (!fixedMost(s) || FOR_OTHERS.test(s))) found.push("liability");
  if (LIMITS.test(q) && !fixedMost(s) && !SHARED.test(s)) found.push("restriction");
  return found;
}

const MONEY = /\bpa(?:y|id|ys|yment)\w*|\bcosts?\b|\bloss\w*|\bdamage\w*|\bclaims?\b|\bdebts?\b|\bliab\w+|\bindemn\w+|\bharmless\b|\bexpens\w+|\bsums?\b|\brepa(?:y|id)\w*|\breimburs\w+|\bcompensat\w+|\bpenny\b|\bbears?\b|\bguarant\w+/i;
const SAYS_NO_MOST = /\bunlimited\b|\buncapped\b|\bno (?:upper )?(?:limit|cap|maximum|ceiling)\b|without (?:any )?(?:upper )?(?:limit|cap|maximum|ceiling)\b|however (?:much|high|large|great)|whatever the/i;

/** "Unlimited" is taken back only where the words plainly cannot bear it: a fixed most, a late charge, or no money at all. */
export function cannotBeOpen(quote: string, sentence: string, why: string): boolean {
  const q = flat(quote);
  const s = flat(sentence);
  if (SAYS_NO_MOST.test(q)) return false;
  return fixedMost(s) || claimed(why)?.[0] === "late" || !MONEY.test(q);
}

/** What a reason speaks of, as the kinds of words that bear it out. Null when the reason names none of them. */
function claimed(why: string): Kind[] | null {
  if (/\blate\b|\bover[- ]?due\b|\barrears\b|\bpenalt\w+|\bsurcharge/i.test(why)) return ["late"];
  if (/\brefund\w*|non[- ]?return|\bnot returned\b|\bforfeit\w*|\bheld back\b|\bwithh\w+|\bdeduct\w*/i.test(why)) return ["refund"];
  if (/\brenew\w*|\brolls? over\b|\bcontinues? (?:by itself|automatically)/i.test(why)) return ["renewal"];
  if (/\bindemn\w+|\bharmless\b|\bliab\w+|\bmaximum\b|\buncapped\b|\bunlimited\b|\bresponsib\w+|\banswers? for\b|\bbears?\b/i.test(why)) return ["liability"];
  if (/\bterminat\w*|\bcancel\w*|\bend\b|\bends\b|\bleav\w+|\bexit\b|\bchang\w+|\balter\w*|\brevis\w+|\bamend\w*/i.test(why)) return ["termination", "renewal"];
  if (/\bcompet\w*|\bsolicit\w*|\brestrict\w*|\bban\w*\b|\bexclusiv\w*|\bwaiv\w+|\bgives? up\b|for ?ever\b|\bperpetu\w+|\brights?\b/i.test(why)) return ["restriction", "refund"];
  return null;
}

const PLAIN: Record<Kind, string> = {
  late: "there is a charge for paying late",
  refund: "money is not returned or is held back",
  renewal: "it continues or renews by itself",
  termination: "one side can end or change the deal",
  liability: "one side answers for loss or cost",
  restriction: "one side is restricted or gives up a right",
};

/**
 * Null when the words do not bear the risk out. A late charge or a renewal must be in the words when the reason says so; any
 * other reason may name a neighbouring kind, and is then replaced by what the words do hold.
 */
export function reasonFor(why: string, kinds: Kind[]): string | null {
  if (!kinds.length) return null;
  const want = claimed(why);
  if (!want || want.some((k) => kinds.includes(k))) return why;
  return want[0] === "late" || want[0] === "renewal" ? null : PLAIN[kinds[0]];
}
