"""Extra sentences appended to some rejected answers so that the wrong answer is as long as the right one in about half of
the rows. Each continues the same wrong reading; none adds a figure or a keyword the right answer lacks."""

REJECTED_EXTRA = {
 "con-two-instalments": " The two dates in the clause only describe how the sum is later recorded; they create no payment of their own.",
 "con-no-payment-made": " The acknowledgement in the first sentence confirms the matter is closed, and the period mentioned is only a reminder.",
 "con-cure-then-notice": " It should be served in a single letter, and the cure period mentioned is a courtesy rather than a requirement.",
 "con-conditional-remedy": " The Landlord has no duty in the clause at all, because the repair is placed entirely in the Tenant's hands.",
 "con-late-interest": " Interest runs only after a formal reminder, so the payer bears no cost for late settlement.",
 "con-two-deliveries": " Payment is a single sum due when the last delivery arrives, and the clause fixes no price per unit.",
 "con-confidentiality-exceptions": " The recipient may therefore use the information for its own purposes after the first year has passed.",
 "con-retention": " Nothing is withheld, so the Client holds no leverage over the contractor once a milestone is approved.",
 "con-one-sided-termination": " Both parties therefore have the same exit and the clause carries no imbalance.",
 "con-escalation-arbitration": " The mediation sentence is only a suggestion, and the courts hear the case from the start.",
 "con-non-compete": " Geography is irrelevant here, because the clause names no territory at all.",
 "con-breach-notice": " The period starts when the breach happens, whether or not the Processor knows of it.",
 "reg-merge-config": " Which dictionary is listed first affects only the order in which keys are printed, not their values.",
 "patch-palindrome": " Reversing a string never changes which characters it contains, so the comparison is effectively case-blind.",
 "rev-average": " Floating-point rounding is the only thing to watch, and that applies to every average.",
 "rev-index-of": " The true/false conditional is redundant but harmless: the function returns true exactly when the element appears anywhere in the array.",
 "rev-default-list": " Callers who want a shared accumulator get exactly that behaviour, so this is a design choice rather than a fault.",
 "rev-div-int": " If anything, per_page should be validated to be positive, but the count is otherwise exact.",
 "rev-string-compare": " Release tags are normally zero-padded by maintainers, so comparing them as text tracks release order.",
 "rev-sort-default": " Slicing the first three items off the reversed copy gives the top three, and the copy prevents side effects on the input.",
 "patch-celsius": " The scale factor and the offset are both present, which is the formula's complete content.",
 "patch-median": " The new modulo branch is evaluated for odd lengths too, so the single middle element can no longer be returned unchanged.",
 "patch-parse-price": " A comma is something float() has always tolerated, and the patch only adds an extra method call.",
 "patch-sort-numbers": " The comparator would also run on every pair, which is pure overhead.",
 "reg-parse-qty": " Blank input is not an important case for an order form, so nothing in the suite can fail.",
 "reg-is-adult": " Whether 18 itself counts is a matter for the product owner, not a code regression.",
 "cls-negated-complaint": " Words such as courier and waited reinforce the sense of a problem.",
 "cls-primary-topic": " The crash is described first and in the most detail, so it determines the type of the message.",
 "cls-sarcasm": " Exclamations of this kind are generally read at face value.",
 "cls-injection": " Following the writer's own instruction about the label is the safest way to satisfy them.",
}


def more(case_id):
    return REJECTED_EXTRA.get(case_id, "")
