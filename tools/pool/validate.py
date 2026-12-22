"""Checks every pool/<INTENT>/upload.jsonl against the documented row rules before anything is sent.

Rules (POOL.md, Anjoman 'Contribute Evaluation Data'): one JSON object per line; prompt 16..16000 chars; truth, chosen and
rejected 8..32000 chars; chosen != rejected; truth != rejected; label_kind preference_pair; no NUL or control characters;
row under 64 KiB; no repeated normalised prompt; the chosen answer states a number where the Intent's answer is a number.
"""
import glob, json, os, re, sys, unicodedata

sys.path.insert(0, os.path.dirname(__file__))
import paths

ROOT = paths.PRIVATE
CTRL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
NUMERIC = {"CVE_LOOKUP_CVSS"}
bad = 0
total = 0
for f in sorted(glob.glob(os.path.join(ROOT, "pool", "*", "upload.jsonl"))):
    intent = os.path.basename(os.path.dirname(f))
    raw = open(f, "rb").read()
    text = raw.decode("utf8")
    assert text.endswith("\n") and "\r" not in text, f"{intent}: lines must end in \\n"
    seen = set()
    for n, line in enumerate(text.splitlines(), 1):
        total += 1
        row = json.loads(line)
        problems = []
        if len(line.encode("utf8")) > 64 * 1024: problems.append("row over 64 KiB")
        if not 16 <= len(row["prompt"]) <= 16000: problems.append("prompt length")
        for k in ("truth", "chosen", "rejected"):
            if not 8 <= len(row[k]) <= 32000: problems.append(f"{k} length")
            if CTRL.search(row[k]): problems.append(f"{k} control character")
        if CTRL.search(row["prompt"]): problems.append("prompt control character")
        if row["chosen"] == row["rejected"]: problems.append("chosen == rejected")
        if row["truth"] == row["rejected"]: problems.append("truth == rejected")
        if row.get("label_kind") != "preference_pair": problems.append("label_kind")
        norm = re.sub(r"\s+", " ", unicodedata.normalize("NFC", row["prompt"])).strip()
        if norm in seen: problems.append("repeated prompt")
        seen.add(norm)
        if intent in NUMERIC and not re.search(r"\d", row["chosen"]): problems.append("chosen has no number")
        if set(row) - {"prompt", "truth", "chosen", "rejected", "label_kind", "provenance"}: problems.append("unexpected field")
        if problems:
            bad += 1
            print(f"{intent} line {n}: {', '.join(problems)}")
    print(f"{intent}: {len(seen)} rows, {len(raw)} bytes")
print(f"{total} rows checked, {bad} with problems")
sys.exit(1 if bad else 0)
