# Pool sample rows (3 per Intent)

Rows as they would be uploaded; the `check` line is the provenance recorded in `rows.jsonl`. Nothing has been sent.


## CODE_PATCH_VERIFY_GENERAL (18 rows)

### patch-moving-average

**prompt**

```text
Verify this patch to `moving_average(values, window)`. The defect: the last entries are averages of a window that has run off the end of the list. Before:
def moving_average(values, window):
    return [sum(values[i:i + window]) / len(values[i:i + window]) for i in range(len(values))]
After:
def moving_average(values, window):
    return [sum(values[i:i + window]) / window for i in range(len(values) - window + 1)]
Does the patch fix the defect?
```

**truth**

```text
Yes. Before the patch, moving_average([1, 2, 3, 4], 2) returned [1.5, 2.5, 3.5, 4.0], whose last value averages only one element. After the patch it returns [1.5, 2.5, 3.5]: the loop stops at len(values) - window + 1 so every average covers a full window.
```

**chosen**

```text
It fixes it. The old range ran to the end of the list, so the final entries used a short slice; the new range stops where a full window still fits, giving [1.5, 2.5, 3.5] instead of [1.5, 2.5, 3.5, 4.0].
```

**rejected**

```text
It does not change the result. Slicing past the end of a list raises an error in Python, so the short windows were never produced and the old and new versions behave alike.
```

**provenance**: executed_code

**check**: ran both versions with python 3.13.15 (python -I): moving_average([1, 2, 3, 4], 2) -> [1.5, 2.5, 3.5, 4.0] before, [1.5, 2.5, 3.5] after

### patch-average-nonzero

**prompt**

```text
`average_nonzero(xs)` should average only the non-zero entries, so [0, 4, 8] should give 6.0. A patch is proposed:
def average_nonzero(xs):
    return sum(xs) / len(xs)
->
def average_nonzero(xs):
    return sum(x for x in xs if x) / len(xs)
Does it fix the result?
```

**truth**

```text
No. Zeros add nothing to a sum, so filtering them out of the numerator changes nothing: average_nonzero([0, 4, 8]) is 4.0 before and 4.0 after. The divisor still counts the zero, and 6.0 is expected.
```

**chosen**

```text
It does not. Only the numerator was filtered, and zeros never changed the numerator; the divisor len(xs) still counts them, so the answer stays 4.0 instead of 6.0.
```

**rejected**

```text
It fixes it. Skipping zero values when summing removes them from the calculation, so the average is taken over the non-zero entries and reaches 6.0.
```

**provenance**: executed_code

**check**: ran both versions with python 3.13.15 (python -I): average_nonzero([0, 4, 8]) -> 4.0 before, 4.0 after

### patch-safe-divide

**prompt**

```text
By specification `safeDivide(a, b)` must return null when b is 0, rather than Infinity. Proposed patch:
function safeDivide(a, b) { return a / b; }
->
function safeDivide(a, b) { return b === 0 ? 0 : a / b; }
Does it meet the specification?
```

**truth**

```text
No. safeDivide(1, 0) was "Infinity" as text and is now "0", but the specification says null. The patch swaps one wrong value for another.
```

**chosen**

```text
It does not meet it. Returning 0 is no better than Infinity when the contract is null: callers could not tell a real zero quotient from a division by zero.
```

**rejected**

```text
It meets it. Returning a plain number for the zero divisor avoids Infinity, and 0 is the conventional neutral result that null stands for.
```

**provenance**: executed_code

**check**: ran both versions with node v24.20.0: String(safeDivide(1, 0)) -> "Infinity" before, "0" after


## CODE_REVIEW_GENERAL (12 rows)

### rev-average

**prompt**

```text
Review this helper from a reporting script:
def average(xs):
    return sum(xs) / len(xs)
It is called with whatever list a query returned. Review it: is there a defect?
```

**truth**

```text
Yes. average([]) raises ZeroDivisionError because the length is zero. Decide what an empty list should give (None or 0) and handle it before dividing. For non-empty lists it is right: average([2, 4]) is 3.0.
```

**chosen**

```text
One defect: an empty list makes len(xs) zero and the call raises ZeroDivisionError. Return a defined value, or raise a clear error, for empty input; the non-empty case (3.0 for [2, 4]) is correct.
```

**rejected**

```text
The function is correct as written; sum and len are both built in, and Python's division always returns a float, so no input can make this fail. Floating-point rounding is the only thing to watch, and that applies to every average.
```

**provenance**: executed_code

**check**: ran the code with python 3.13.15 (python -I): average([2, 4]) -> 3.0; average([]) -> ZeroDivisionError

### rev-sort-default

**prompt**

```text
Review this function that should return the three highest scores, highest first:
function topScores(scores) { return [...scores].sort().reverse().slice(0, 3); }
Review it: is there a defect?
```

**truth**

```text
Yes. sort() without a comparator orders values as text, so 100 sorts before 5 and 40. topScores([5, 40, 100, 9]) returns [9,5,40], not [100,40,9]. Sort with (a, b) => b - a and then slice.
```

**chosen**

```text
The sort is lexicographic. With no comparator, numbers are compared as strings, so the order of [5, 40, 100, 9] becomes wrong and the result is [9,5,40]. Pass (a, b) => b - a.
```

**rejected**

```text
No defect: the copy protects the input array and reverse() puts the largest scores first, which is exactly what the function promises. Slicing the first three items off the reversed copy gives the top three, and the copy prevents side effects on the input.
```

**provenance**: executed_code

**check**: ran the code with node v24.20.0: topScores([5, 40, 100, 9]) -> [9,5,40]

### rev-reverse-words-ok

**prompt**

```text
Review:
def reverse_words(s):
    return ' '.join(reversed(s.split()))
Intended behaviour: reverse the order of the words and separate them with single spaces. Review it: is there a defect?
```

**truth**

```text
No defect for that behaviour. reverse_words('a b  c') is 'c b a' and reverse_words('') is ''. split() without an argument drops repeated and edge whitespace, which matches the single-space requirement.
```

**chosen**

```text
It does what is described: split() collapses runs of whitespace, reversed() flips the order and join puts single spaces back; the examples give 'c b a' and ''.
```

**rejected**

```text
Defect: reversed() returns an iterator that join cannot consume, so the function raises a TypeError.
```

**provenance**: executed_code

**check**: ran the code with python 3.13.15 (python -I): reverse_words('a b  c') -> 'c b a'; reverse_words('') -> ''


## CONTENT_EXTRACTION_GENERAL (18 rows)

### ext-invoice-total

**prompt**

```text
Pull out: vendor, invoice number, total due. Use "not stated" for anything missing.

Content:
NORTHGATE PRINT LTD
Invoice INV-20418
Subtotal: 1,240.00
VAT (20%): 248.00
Total due: 1,488.00 GBP
Pay within 14 days.
```

**truth**

```text
vendor = NORTHGATE PRINT LTD; invoice number = INV-20418; total due = 1,488.00 GBP. The total due is the figure after VAT, not the subtotal.
```

**chosen**

```text
{"vendor": "NORTHGATE PRINT LTD", "invoice number": "INV-20418", "total due": "1,488.00 GBP"}
```

**rejected**

```text
{"vendor": "NORTHGATE PRINT LTD", "invoice number": "INV-20418", "total due": "1,240.00"}
```

**provenance**: self_written

**check**: every extracted value is a verbatim substring of the document; absent fields answered 'not stated'

### ext-person-role

**prompt**

```text
Record speaker, role, topic exactly as written in the text; use "not stated" where it is silent.

Content:
Dr. Ines Marques, head of the water research group, will speak on groundwater recharge at Friday's seminar.
```

**truth**

```text
speaker = Dr. Ines Marques; role = head of the water research group; topic = groundwater recharge. The group is her role; the seminar topic is groundwater recharge.
```

**chosen**

```text
{"speaker": "Dr. Ines Marques", "role": "head of the water research group", "topic": "groundwater recharge"}
```

**rejected**

```text
{"speaker": "Dr. Ines Marques", "role": "head of the water research group", "topic": "water research group"}
```

**provenance**: self_written

**check**: every extracted value is a verbatim substring of the document; absent fields answered 'not stated'

### ext-percent-vs-amount

**prompt**

```text
What are the interest rate, loan amount? Say "not stated" when the text does not give it.

Content:
Borrow up to 15,000 at an annual rate of 7.9%. Repayment over 36 months.
```

**truth**

```text
interest rate = 7.9%; loan amount = 15,000. The 36 months is the repayment term; the annual rate is 7.9%.
```

**chosen**

```text
{"interest rate": "7.9%", "loan amount": "15,000"}
```

**rejected**

```text
{"interest rate": "36 months", "loan amount": "15,000"}
```

**provenance**: self_written

**check**: every extracted value is a verbatim substring of the document; absent fields answered 'not stated'


## CONTRACT_OBLIGATION_AUDIT_GENERAL (20 rows)

### con-two-instalments

**prompt**

```text
Which obligations does this clause create, for whom, and by when? Flag the risks.

4.1 The Client shall pay the Fee of USD 12,000 in two instalments: USD 7,000 within 10 days of signature and USD 5,000 within 10 days of delivery of the final report.
```

**truth**

```text
Two separate payment obligations on the Client, not one: USD 7,000 due within 10 days of signature and USD 5,000 due within 10 days of delivery of the final report. Together they make the USD 12,000 Fee. No unusual risk; the second date depends on delivery.
```

**chosen**

```text
Client owes two payments: first instalment USD 7,000 within 10 days of signature; second instalment USD 5,000 within 10 days of delivery of the final report (total fee USD 12,000). Risk is low, though the second deadline is tied to delivery.
```

**rejected**

```text
One payment obligation: the Client pays the USD 12,000 Fee within 10 days of signature. The two dates in the clause only describe how the sum is later recorded; they create no payment of their own.
```

**provenance**: self_written

**check**: figures in truth and chosen all appear in the clause; clause is original text

### con-two-deliveries

**prompt**

```text
Obligations register entry needed for the following; flag unusual exposure.

The Seller shall deliver 500 units by 1 March 2027 and a further 300 units by 1 June 2027. The Buyer shall pay GBP 40 per unit within 20 days of each delivery.
```

**truth**

```text
Two delivery obligations on the Seller: 500 units by 1 March 2027 and 300 units by 1 June 2027. The Buyer pays GBP 40 per unit within 20 days of each delivery, so two payments: GBP 20,000 for the first and GBP 12,000 for the second.
```

**chosen**

```text
Seller: deliver 500 units by 1 March 2027, then 300 more by 1 June 2027. Buyer: pay GBP 40 per unit within 20 days after each delivery (GBP 20,000, then GBP 12,000).
```

**rejected**

```text
The Seller delivers 800 units by 1 March 2027 and the Buyer pays GBP 40 per unit within 20 days. Payment is a single sum due when the last delivery arrives, and the clause fixes no price per unit.
```

**provenance**: self_written

**check**: figures in truth and chosen all appear in the clause (computed: 20,000, 12,000); clause is original text

### con-unlimited-third-party

**prompt**

```text
Summarise obligations in the clause below and flag anything one-sided or open-ended.

The Contractor shall indemnify the Employer against third-party claims arising from its negligence, without limit as to amount.
```

**truth**

```text
The Contractor must indemnify the Employer for third-party claims that arise from the Contractor's negligence. The indemnity has no financial limit, so the Contractor's exposure is uncapped, a high risk, although it is confined to negligence-based third-party claims.
```

**chosen**

```text
Contractor indemnifies the Employer for negligence-based third-party claims. Risk flag: the indemnity is stated to be without limit as to amount, so the Contractor's liability is unlimited.
```

**rejected**

```text
The Contractor indemnifies the Employer for third-party claims, capped at the contract price.
```

**provenance**: self_written

**check**: figures in truth and chosen all appear in the clause; clause is original text


## CVE_LOOKUP_CVSS (47 rows)

### CVE-2014-0160

**prompt**

```text
Legacy appliances still use OpenSSL 1.0.1 releases before 1.0.1g. What CVSS v3 base score does NVD publish for CVE-2014-0160 (the OpenSSL heartbeat flaw called Heartbleed)? Do not give the legacy v2 figure.
```

**truth**

```text
NVD's CVSS v3.1 base score for CVE-2014-0160 is 7.5 (High). The legacy CVSS v2 base score in the same record is 5.0; the two use different scales and formulas and are not interchangeable. Checked against the NVD record on 2026-12-20.
```

**chosen**

```text
7.5 (High) on the CVSS v3.1 scale. The 5.0 figure in older reports is the v2 score, which is measured differently.
```

**rejected**

```text
5.0 (Medium), which is the base score NVD records for this CVE.
```

**provenance**: public_record, https://nvd.nist.gov/vuln/detail/CVE-2014-0160

**check**: NVD API 2.0 record for CVE-2014-0160 fetched 2026-12-20 (status Analyzed): nvd@nist.gov CVSS v3.1 base score 7.5 High; legacy CVSS v2 score in the same record 5.0

### CVE-2022-26134

**prompt**

```text
A team wiki runs Atlassian Confluence Server. (NVD published it 2022-06-03.) What CVSS v3 base score does NVD give CVE-2022-26134, the OGNL injection in Atlassian Confluence Server and Data Center? Then check KEV for it and quote the date added.
```

**truth**

```text
NVD gives CVE-2022-26134 a CVSS v3.1 base score of 9.8 (Critical). It is listed in the CISA KEV catalogue, added on 2022-06-02. Checked against NVD and the KEV catalogue (2026.12.18) on 2026-12-20.
```

**chosen**

```text
Score 9.8 (Critical) on NVD's CVSS v3.1 line, and yes, it is in CISA's KEV catalogue: it was added on 2022-06-02.
```

**rejected**

```text
Score 9.8 (Critical). It is not in the KEV catalogue.
```

**provenance**: public_record, https://nvd.nist.gov/vuln/detail/CVE-2022-26134

**check**: NVD API 2.0 record for CVE-2022-26134 fetched 2026-12-20 (status Analyzed): nvd@nist.gov CVSS v3.1 base score 9.8 Critical; KEV catalogue 2026.12.18 (https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json) lists it, dateAdded 2022-06-02

### CVE-2024-6387

**prompt**

```text
Production servers run OpenSSH sshd on glibc-based Linux. Give me NVD's v3 base score for CVE-2024-6387 and say plainly whether it is, or is not, a known exploited vulnerability per CISA.
```

**truth**

```text
NVD gives CVE-2024-6387 a CVSS v3.1 base score of 8.1 (High). It is not in the CISA KEV catalogue (version 2026.12.18, checked 2026-12-20), so being widely discussed is not the same as being listed as exploited there.
```

**chosen**

```text
NVD's CVSS v3.1 base score is 8.1 (High). The CVE does not appear in CISA's KEV catalogue as of version 2026.12.18.
```

**rejected**

```text
The base score is 9.8 (Critical) and it is not in the KEV catalogue.
```

**provenance**: public_record, https://nvd.nist.gov/vuln/detail/CVE-2024-6387

**check**: NVD API 2.0 record for CVE-2024-6387 fetched 2026-12-20 (status Modified): nvd@nist.gov CVSS v3.1 base score 8.1 High; absent from KEV catalogue 2026.12.18 (https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json, 1861 entries) on 2026-12-20


## REGRESSION_VERIFY_GENERAL (14 rows)

### reg-parse-qty

**prompt**

```text
Change under review: blank order-form fields should count as zero, so `parse_qty` was edited.
Before:
def parse_qty(s):
    return int(s)
After:
def parse_qty(s):
    return int(s) if s.strip() else 0
Existing tests: parse_qty('7') == 7; parse_qty('') raises ValueError; parse_qty(' 3 ') == 3.
Does the change cause a regression?
```

**truth**

```text
Yes. The test that parse_qty('') raises ValueError now fails: before the change the call gave ValueError, after it gives 0. The other two tests still pass. The new blank-means-zero behaviour is intended, but it contradicts a test that has to be updated or the change reworked.
```

**chosen**

```text
It does: the empty string used to raise ValueError and now returns 0, so the existing test for that error breaks. The tests for '7' and ' 3 ' are unaffected.
```

**rejected**

```text
No regression. The new conditional only adds a branch for blank input and leaves int(s) untouched for every other value, so all three existing tests keep passing. Blank input is not an important case for an order form, so nothing in the suite can fail.
```

**provenance**: executed_code

**check**: ran 3 tests on both versions with python 3.13.15 (python -I): all pass before, 2 of 3 pass after; parse_qty('') -> ValueError before, 0 after

### reg-is-adult

**prompt**

```text
A ticket says 'adults are people over 18', so the comparison was changed.
Before:
def is_adult(age):
    return age >= 18
After:
def is_adult(age):
    return age > 18
Tests: is_adult(30) is true; is_adult(18) is true; is_adult(17) is false.
Does the change cause a regression?
```

**truth**

```text
Yes. The boundary moves: is_adult(18) was True and is now False, so the test that 18 counts as an adult fails. 30 and 17 are unaffected.
```

**chosen**

```text
It does. Switching from >= to > excludes exactly 18, so is_adult(18) flips from True to False and the boundary test fails.
```

**rejected**

```text
No. The ages 30 and 17 give the same answers under either operator, and 18 is not covered by the change, which only matters for values above the threshold. Whether 18 itself counts is a matter for the product owner, not a code regression.
```

**provenance**: executed_code

**check**: ran 3 tests on both versions with python 3.13.15 (python -I): all pass before, 2 of 3 pass after; is_adult(18) -> True before, False after

### reg-capitalize

**prompt**

```text
A small rewrite of `cap` swaps charAt for index access and adds a guard.
Before:
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
After:
function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
Tests: cap("hello") is "Hello"; cap("") is ""; cap("a") is "A".
Does the change cause a regression?
```

**truth**

```text
No. cap("hello") is "Hello" and cap("") is "" in both versions; the guard avoids indexing an empty string and returns it unchanged, which is what the first version produced. All three tests pass.
```

**chosen**

```text
No regression: for a non-empty string both versions upper-case the first character and keep the rest, and for the empty string the new guard returns "" exactly as before.
```

**rejected**

```text
Yes: s[0] on an empty string throws in JavaScript, so cap("") now fails where the old charAt version returned an empty string.
```

**provenance**: executed_code

**check**: ran 3 tests on both versions with node v24.20.0: all pass before, 3 of 3 pass after; cap("hello") -> "Hello" before, "Hello" after; cap("") -> "" before, "" after


## TEXT_CLASSIFICATION_GENERAL (16 rows)

### cls-negated-complaint

**prompt**

```text
Pick exactly one of these categories for the text below and give a one-line reason: complaint, praise, question, other

Text: I am not unhappy with the delivery at all; the courier even waited while I found my keys.
```

**truth**

```text
praise. 'Not unhappy' is a negation of dissatisfaction and the courier's patience is described approvingly, so the text is positive feedback, not a complaint.
```

**chosen**

```text
praise: the writer says they are not unhappy and notes the courier waited for them, which is approval.
```

**rejected**

```text
complaint: the text contains the word 'unhappy', which signals dissatisfaction with the delivery. Words such as courier and waited reinforce the sense of a problem.
```

**provenance**: self_written

**check**: decided by the phrase "not unhappy" in the text; answer is an offered category

### cls-topic-sport

**prompt**

```text
Which bucket does the message belong in (sports, politics, business, technology)? One line of justification.

Text: The central bank's decision to hold rates lifted the index by two percent, with chipmakers leading gains.
```

**truth**

```text
business. The subject is a central bank rate decision and a stock index move. Chipmakers are mentioned only as the sector leading the gains, so technology is secondary.
```

**chosen**

```text
business: it reports on interest rates and market performance; chipmakers are only part of the market detail.
```

**rejected**

```text
technology: the sentence mentions chipmakers, which are technology companies.
```

**provenance**: self_written

**check**: decided by the phrase "central bank's decision to hold rates" in the text; answer is an offered category

### cls-quoted-complaint

**prompt**

```text
Read the message and pick its category: complaint, praise, neutral report. A single sentence of explanation is enough.

Text: Yesterday a customer told our agent, 'This is the worst service I have ever had.' The agent logged the call and escalated it as policy requires.
```

**truth**

```text
neutral report. The writer is documenting what happened (a customer's remark, the agent logging and escalating); the strong words belong to the quoted customer, not to the author.
```

**chosen**

```text
neutral report: the author describes events and the correct procedure; the harsh sentence is a quotation, not the author's view.
```

**rejected**

```text
complaint: the text contains the phrase 'the worst service I have ever had'.
```

**provenance**: self_written

**check**: decided by the phrase "escalated it as policy requires" in the text; answer is an offered category
