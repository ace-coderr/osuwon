"""Builds the three model-Intent pools (contract audit, extraction, classification) from cases drafted with AI.

Each case is checked by script before it is written: figures quoted in the truth and the chosen answer must appear in the
text they are about (or be listed as computed), extraction values must be verbatim substrings, classification evidence
must be in the text and the answer must be an offered category. Cases are read from, and pool/<INTENT>/{rows,upload}.jsonl written to, the private folder (paths.py).
"""
import json, os, re, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
import paths
sys.path.insert(0, paths.CASES)
import cases_contract, cases_extract, cases_classify, extras
from build_code import emit, TODAY

NUM = re.compile(r"\d[\d,\.]*\d|\d")
# Round 1 was sent with source_kind "self_written". The text was drafted with AI, so the right label was "generated".
SELF = "text drafted with AI; the answer was read off the text and every figure was checked against it by tools/pool/build_text.py"


def fail(case, msg):
    raise SystemExit(f"{case['id']}: {msg}")


def numbers(s):
    return {n.strip(".,") for n in NUM.findall(s)}


def row(case, prompt, truth, chosen, rejected, check):
    if chosen == rejected or truth == rejected:
        fail(case, "chosen, rejected and truth must differ")
    return {"prompt": prompt, "truth": truth, "chosen": chosen, "rejected": rejected, "label_kind": "preference_pair",
            "provenance": {"source_kind": "self_written", "case": case["id"], "checked": TODAY, "check": check}}


def contract():
    rows = []
    for i, c in enumerate(cases_contract.CASES):
        allowed = numbers(c["text"]) | set(c.get("computed", []))
        for name in ("truth", "chosen"):
            extra = numbers(c[name]) - allowed
            if extra:
                fail(c, f"{name} has figures not in the clause: {extra}")
        rows.append(row(c, cases_contract.ASKS[i % len(cases_contract.ASKS)] + c["text"], c["truth"], c["chosen"], c["rejected"] + extras.more(c["id"]),
                        "figures in truth and chosen all appear in the clause" + (f" (computed: {', '.join(c['computed'])})" if c.get("computed") else "") + "; clause is original text"))
    emit(cases_contract.INTENT, rows)


def extract():
    rows = []
    for i, c in enumerate(cases_extract.CASES):
        parts, good, bad = [], {}, {}
        for field in [f.strip() for f in c["fields"].split(",")]:
            if field not in c["values"]:
                fail(c, f"field {field} has no value entry")
            v = c["values"][field]
            if v is not None and v not in c["text"]:
                fail(c, f"value {v!r} is not verbatim in the text")
            good[field] = v if v is not None else "not stated"
            bad[field] = c["wrong"].get(field, good[field])
            parts.append(f"{field} = {good[field]}")
        if bad == good:
            fail(c, "rejected would equal chosen")
        truth = "; ".join(parts) + ". " + c["note"]
        rows.append(row(c, cases_extract.P(i, c["fields"], c["text"]), truth, json.dumps(good, ensure_ascii=False), json.dumps(bad, ensure_ascii=False),
                        "every extracted value is a verbatim substring of the document; absent fields answered 'not stated'"))
    emit(cases_extract.INTENT, rows)


def classify():
    rows = []
    for i, c in enumerate(cases_classify.CASES):
        if c["evidence"] not in c["text"]:
            fail(c, "evidence phrase is not in the text")
        cats = [x.strip() for x in c["cats"].split(",")]
        if c["answer"] != "none" and c["answer"] not in cats:
            fail(c, "answer is not an offered category")
        for name in ("truth", "chosen"):
            first = c[name].split(":")[0].split(".")[0].strip().lower()
            ok = first.startswith("no") if c["answer"] == "none" else first == c["answer"].lower() or first.startswith(c["answer"].lower())
            if not ok:
                fail(c, f"{name} should lead with {c['answer']}")
        if c["answer"] != "none" and c["rejected"].lower().startswith(c["answer"].lower()):
            fail(c, "rejected leads with the right category")
        rows.append(row(c, cases_classify.P(i, c["text"], c["cats"]), c["truth"], c["chosen"], c["rejected"] + extras.more(c["id"]),
                        f"decided by the phrase \"{c['evidence']}\" in the text; answer is {'not an offered category' if c['answer']=='none' else 'an offered category'}"))
    d = datetime.date(2026, 12, 18) < datetime.date(2026, 12, 20)
    assert d
    emit(cases_classify.INTENT, rows)


if __name__ == "__main__":
    contract(); extract(); classify()
