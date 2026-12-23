/*
 * The model's reason for a risk is its own wording, so it can claim more than the contract says: "cannot leave" for a clause
 * that only renews, "no maximum" where no maximum is merely mentioned. One rule covers this: a reason may say that something
 * is barred, unlimited, unannounced, unreturned, exclusive or permanent only if the contract's own words say so. Where they do
 * not, the reason is reworded to what the text does show: what it states, or that it does not state the point.
 */

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const flat = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, " ").trim();
const sentences = (s: string) => flat(s).split(/(?<=[.;!?])\s+(?=[A-Z("\d])/);

/** Ending the deal, however it is worded. */
const END = "(?:leave|leaving|exit|exiting|cancel\\w*|terminat\\w*|end(?:s|ed|ing)?\\b|withdraw\\w*|get(?:ting)? out|opt(?:s|ing)? out|stop(?:s|ping)?\\b)";
const NOT_ABLE = "(?:cannot|can't|can not|may not|must not|shall not|unable to|no (?:way|right|option|ability) to|not (?:able|allowed|permitted|entitled|free) to|without (?:a |any )?(?:right|way|option) to)";

/** A reason that says a party cannot get out. */
const CLAIMS_NO_EXIT = new RegExp(
  `${NOT_ABLE}(?: \\w+){0,3}? ${END}|locked[- ]in|tied[- ]in|\\bstuck\\b|no (?:exit|way out|escape)|no (?:early )?(?:termination|cancellation|exit)|non[- ]?cancell?able|(?:cannot|can't) be (?:cancell?ed|terminated|ended|stopped)|(?:bound|committed|tied) (?:for|to) the (?:full|whole|entire)`,
  "i",
);
/** Contract words that do bar or restrict getting out. */
const BARS_EXIT = new RegExp(
  `(?:may|can|shall|must|will) not(?: \\w+){0,3}? ${END}|cannot(?: \\w+){0,3}? ${END}|no (?:right|way|option|entitlement) to(?: \\w+){0,2}? ${END}|not (?:be )?(?:entitled|permitted|allowed|able) to(?: \\w+){0,2}? ${END}|non[- ]?cancell?able|irrevocabl|no (?:early )?(?:termination|cancellation)|(?:neither|no) (?:party|side) (?:may|can|shall|will)\\b|committed (?:for|to) the (?:full|whole|entire)|minimum (?:term|period|commitment)|(?:terminat\\w*|cancell?\\w*) (?:is |are )?not (?:permitted|allowed|possible)|waives?\\b[^.]{0,40}\\b(?:terminat\\w*|cancel\\w*)|(?:may|can) only (?:be )?(?:terminat\\w*|cancel\\w*|end)`,
  "i",
);
/** Contract words that give or describe some way of getting out. */
const WAY_OUT = new RegExp(
  `\\bterminat\\w*|\\bcancel\\w*|\\bunless\\b[^.]{0,80}\\b(?:notice|writes?|says?|tells?|informs?|notif\\w*)|\\bbrings?\\b[^.]{0,60}\\bto an end|\\b(?:may|can)\\b[^.]{0,30}\\b(?:end|leave|withdraw|close|stop|opt out)\\b|\\bnotice (?:to (?:end|leave|quit)|of (?:non-renewal|termination|cancellation))`,
  "i",
);
const RENEWS = /\b(?:renews?|renewed|continues?|extends?|rolls? (?:over|on)|carries on)\b[^.]{0,80}\b(?:automatically|unless|by itself|of itself|further|successive|each|every)\b|\bautomatic(?:ally)? (?:renew\w*|continu\w*|extend\w*|roll\w*)|\b(?:renews?|continues?) (?:automatically|by itself)/i;

/** The party a reason speaks of, written as the contract writes it ("the Licensee", "Acme"), or null when it names none. */
function partyIn(why: string, contract: string): string | null {
  const words = why.replace(/^(?:the|a|an)\s+/i, "").split(/\s+/);
  for (const size of [3, 2, 1]) {
    const name = words.slice(0, size).join(" ").replace(/'s?$/, "");
    if (!name || /^(?:one|either|each|both|no|this|that|it|agreement|contract|lease|licen[cs]e|subscription|renewal|term|terms|automatic|auto)\b/i.test(name)) return null;
    const found = new RegExp(`\\b(the )?(${esc(name)})\\b`, "i").exec(contract);
    if (found && /^[A-Z]/.test(found[2])) return found[1] ? `the ${found[2]}` : found[2];
  }
  return null;
}

const bare = (party: string) => party.replace(/^the /i, "");
/** A sentence that speaks of this party: names it, speaks of both sides, or names no one side. */
const concerns = (sentence: string, party: string | null) =>
  !party || new RegExp(`\\b${esc(bare(party))}\\b`, "i").test(sentence) || /\b(?:either|each|both|neither|any|no) (?:party|parties|side|one)\b|\b(?:this|the) (?:agreement|contract|lease|licen[cs]e|subscription|membership|booking) (?:may|can|cannot|is|shall)/i.test(sentence);

const says = (contract: string, pattern: RegExp, party: string | null) => sentences(contract).some((s) => pattern.test(s) && concerns(s, party));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What the deal is called in the quoted words. */
const dealIn = (quote: string) => /\b(agreement|contract|lease|licen[cs]e|subscription|membership|booking|policy|arrangement)\b/i.exec(quote)?.[1].toLowerCase();

function exit(why: string, quote: string, contract: string): string {
  const party = partyIn(why, contract);
  const claims = CLAIMS_NO_EXIT.test(why);
  const renews = RENEWS.test(quote);
  if (claims && says(contract, BARS_EXIT, party)) return why;
  if (!claims && !renews) return why;
  const stated = says(contract, WAY_OUT, party) || says(contract, BARS_EXIT, party);
  const gap = `the contract does not state whether or how ${party ? `${party} can cancel` : "it can be cancelled"}`;
  if (renews) {
    const base = claims ? `The ${dealIn(quote) ?? "deal"} renews automatically` : why;
    return stated ? base : `${base}; ${gap}`;
  }
  return cap(gap);
}

/** "The Landlord alone can end the lease" says the other side cannot: kept only where the contract says "only" or "sole", or bars the other side. */
const ALONE = /\s+(?:alone|only|unilaterally|single-handedly)(?=\s+(?:can|could|may|might|has|is able to)\b[^.]*?\b(?:end|cancel|terminate|leave|close|withdraw))|(?<=\b(?:can|may))\s+unilaterally(?=\s+(?:end|cancel|terminate|close|withdraw))/i;
const onlyOne = (why: string, contract: string) => (ALONE.test(why) && !/\b(?:only|alone|sole(?:ly)?)\b/i.test(contract) && !BARS_EXIT.test(flat(contract)) ? why.replace(ALONE, "") : why);

const CLAIMS_NO_CAP = /\bno (?:maximum|limit|cap|ceiling)\b|without (?:a |any )?(?:maximum|limit|cap|ceiling)\b|\bunlimited\b|\buncapped\b/i;
const SAYS_NO_CAP = /\bunlimited\b|without (?:any )?(?:upper )?(?:limit|cap|maximum|ceiling)\b|\bno (?:upper )?(?:limit|cap|maximum|ceiling)\b|however (?:much|high|large)|whatever (?:the )?(?:amount|cost|sum)|in whatever amount|whatever (?:it|that) (?:costs|comes to|amounts to)|(?:limit|cap|maximum)[^.]{0,60}\bnot apply|\bnot (?:be )?(?:limited|capped)\b/i;
const SAYS_CAP = /\b(?:limited|capped) (?:to|at)\b|\b(?:not|never) exceed|\bmaximum of\b|\bup to (?:[A-Z]{3}|[$€£₦])\s?\d/i;

function liability(why: string, quote: string, contract: string): string {
  if (!CLAIMS_NO_CAP.test(why) || SAYS_NO_CAP.test(flat(quote)) || says(contract, SAYS_NO_CAP, partyIn(why, contract))) return why;
  // A maximum in the very words quoted: the claim is simply wrong, so none of it is kept.
  if (SAYS_CAP.test(quote)) return "a term that exposes one side";
  return why
    .replace(/\b(?:unlimited|uncapped)\s+([a-z][\w-]*(?: liability)?)/i, "$1 with no stated maximum")
    .replace(/\bno (?:maximum|limit|cap|ceiling)\b/i, "no stated maximum")
    .replace(/without (?:a |any )?(?:maximum|limit|cap|ceiling)\b/i, "with no stated maximum")
    .replace(/\b(?:unlimited|uncapped)\b/i, "with no stated maximum");
}

const CLAIMS_NO_NOTICE = /\bwithout (?:any |prior |advance |giving )?(?:notice|warning)\b|\bwith no notice\b/i;
const SAYS_NO_NOTICE = /without (?:any )?(?:prior |advance )?(?:notice|warning)|\bno notice\b|with immediate effect|\bimmediately\b|\bforthwith\b|need not (?:give notice|tell|warn)/i;

function notice(why: string, quote: string, contract: string): string {
  if (!CLAIMS_NO_NOTICE.test(why) || SAYS_NO_NOTICE.test(quote)) return why;
  return why.replace(CLAIMS_NO_NOTICE, /\bnotice\b/i.test(contract) ? "" : "with no notice period stated");
}

const CLAIMS_NOT_RETURNED = /non[- ]?refundable|\bnot refundable\b|\bno refunds?\b|\bnot (?:be )?(?:returned|refunded|repaid)\b|\bforfeit\w*/i;
const SAYS_NOT_RETURNED = /non[- ]?refundable|\bnot (?:be )?(?:refundable|returned|refunded|repaid)\b|\bno refunds?\b|\bforfeit\w*|\b(?:keeps?|retains?|kept|retained)\b|\b(?:no|none of)\b[^.]{0,40}\b(?:returned|refunded|repaid)\b|\b(?:pays?|paid|due|charged|owed?)\b[^.]{0,80}\b(?:even if|even when|whether or not|regardless|in any event)\b/i;

function refund(why: string, quote: string, contract: string): string {
  if (!CLAIMS_NOT_RETURNED.test(why) || SAYS_NOT_RETURNED.test(flat(quote)) || says(contract, SAYS_NOT_RETURNED, partyIn(why, contract))) return why;
  return "The contract does not state whether the money is returned";
}

const CLAIMS_EXCLUSIVE = /\bexclusive(?:ly)?\b|\bexclusivity\b|\bsole (?:supplier|provider|source|agent|distributor)\b/i;
const SAYS_EXCLUSIVE = /exclusiv\w*|\bsole(?:ly)?\b|\bonly (?:from|with|to|for|through)\b|\b(?:shall|may|must|will) not\b|\bcannot\b|\b(?:undertakes?|agrees?) not\b/i;

function exclusive(why: string, contract: string): string {
  return CLAIMS_EXCLUSIVE.test(why) && !SAYS_EXCLUSIVE.test(flat(contract)) ? "The contract does not state that the arrangement is exclusive" : why;
}

/** "Cannot deal with others" for a clause that limits one kind of buying or work: wider than what is written. */
const CLAIMS_NO_DEALING = /\bcannot (?:deal|trade|work|do business|buy|purchase|sell|supply)(?: (?:with|from|for|to))? (?:others|anyone else|anybody else|other (?:parties|people|suppliers|firms|clients|buyers))\b/i;

function dealing(why: string, quote: string, contract: string): string {
  if (!CLAIMS_NO_DEALING.test(why) || /\b(?:deal|trade|work|do business)\b/i.test(quote)) return why;
  return `${cap(partyIn(why, contract) ?? "one side")} is limited in who it can deal with, as the quoted words set out`;
}

const PERMANENT = /\s*\b(?:for ?ever|permanently|perpetually|in perpetuity|irrevocably|permanent|perpetual|irrevocable)\b/i;
const SAYS_PERMANENT = /for ?ever|permanent\w*|perpetu\w*|irrevoc\w*/i;
const permanent = (why: string, contract: string) => (PERMANENT.test(why) && !SAYS_PERMANENT.test(contract) ? why.replace(PERMANENT, "") : why);

/** Any other "cannot": the words quoted must themselves deny, limit or bind. */
const CANNOT = /^(.{1,60}?)\s+(?:cannot|can't|can not|may not|has no right to|is not (?:able|allowed|permitted|entitled) to)\s+(.+)$/i;
const DENIES = /\b(?:not|no|never|neither|nor|only|waiv\w*|without|unless|bound|gives? up|non-\w+)\b|n't\b/i;

function cannot(why: string, quote: string): string {
  const m = CANNOT.exec(why);
  if (!m || DENIES.test(quote) || CLAIMS_NO_EXIT.test(why)) return why;
  return `The contract does not state whether ${m[1].replace(/^(The|One|Either)\b/, (w) => w.toLowerCase())} can ${m[2]}`;
}

/** The reason as the contract's own words bear it out. */
export function grounded(why: string, quote: string, contract: string): string {
  let out = onlyOne(why, contract);
  out = exit(out, quote, contract);
  out = liability(out, quote, contract);
  out = notice(out, quote, contract);
  out = refund(out, quote, contract);
  out = exclusive(out, contract);
  out = dealing(out, quote, contract);
  out = permanent(out, contract);
  out = cannot(out, quote);
  return out.replace(/\s+/g, " ").replace(/\s+([;,])/g, "$1").trim();
}
