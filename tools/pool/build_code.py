"""Builds the three code-Intent pools by running every case's code and checking the written expectations.

Usage: python -X utf8 tools/pool/build_code.py
Reads the cases from the private folder (paths.py) and writes pool/<INTENT>/rows.jsonl there (full rows with the check recorded under provenance.check) and pool/<INTENT>/upload.jsonl
(only the documented fields). Stops on the first case whose real output differs from what the case file says.
"""
import json, os, sys, datetime
sys.path.insert(0, os.path.dirname(__file__))
import paths, runner
sys.path.insert(0, paths.CASES)
import cases_patch, cases_regression, cases_review, extras
TODAY = datetime.date.today().isoformat()
PY = sys.version.split()[0]
try:
    import subprocess
    NODE = subprocess.run(["node", "--version"], capture_output=True, encoding="utf8").stdout.strip()
except Exception:
    NODE = "node"


def lang_name(lang):
    return f"python {PY} (python -I)" if lang == "py" else f"node {NODE}"


def need(cond, case, what):
    if not cond:
        raise SystemExit(f"{case['id']}: {what}")


def emit(intent, rows):
    folder = os.path.join(paths.POOL, intent)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "rows.jsonl"), "w", encoding="utf8", newline="\n") as full, \
         open(os.path.join(folder, "upload.jsonl"), "w", encoding="utf8", newline="\n") as up:
        for row in rows:
            full.write(json.dumps(row, ensure_ascii=False) + "\n")
            slim = {k: v for k, v in row.items() if k != "provenance"}
            slim["provenance"] = {"source_kind": row["provenance"]["source_kind"]}
            up.write(json.dumps(slim, ensure_ascii=False) + "\n")
    print(f"{intent}: {len(rows)} rows")


def finish(case, values, intent, check):
    row = {"prompt": runner.fill(case["prompt"], values),
           "truth": runner.fill(case["truth"], values),
           "chosen": runner.fill(case["chosen"], values),
           "rejected": runner.fill(case["rejected"], values) + extras.more(case["id"]),
           "label_kind": "preference_pair",
           "provenance": {"source_kind": "executed_code", "case": case["id"], "checked": TODAY, "check": check}}
    return row


def build_patch():
    rows = []
    for c in cases_patch.CASES:
        exprs = [p[0] for p in c["probes"]]
        before = runner.run(c["lang"], c["before"], exprs, [])
        after = runner.run(c["lang"], c["after"], exprs, [])
        values = {"before": c["before"], "after": c["after"]}
        for i, (expr, eb, ea) in enumerate(c["probes"]):
            need(before["probes"][i] == eb, c, f"before {expr} gave {before['probes'][i]}, case says {eb}")
            need(after["probes"][i] == ea, c, f"after {expr} gave {after['probes'][i]}, case says {ea}")
            values[f"b{i}"] = before["probes"][i]
            values[f"a{i}"] = after["probes"][i]
        if c["fix"]:
            need(any(p[1] != p[2] for p in c["probes"]), c, "a fix must change at least one probe")
        check = f"ran both versions with {lang_name(c['lang'])}: " + "; ".join(f"{e} -> {b} before, {a} after" for (e, _, _), b, a in zip(c["probes"], before["probes"], after["probes"]))
        rows.append(finish(c, values, cases_patch.INTENT, check))
    emit(cases_patch.INTENT, rows)


def build_regression():
    rows = []
    for c in cases_regression.CASES:
        exprs = [p[0] for p in c["probes"]]
        before = runner.run(c["lang"], c["before"], exprs, c["tests"])
        after = runner.run(c["lang"], c["after"], exprs, c["tests"])
        need(all(before["tests"]), c, f"tests must all pass before: {before['tests']}")
        need(after["tests"] == c["expect_after"], c, f"after tests {after['tests']} differ from {c['expect_after']}")
        need((not all(after["tests"])) == c["regress"], c, "regress flag disagrees with the tests")
        values = {"before": c["before"], "after": c["after"]}
        for i, (expr, eb, ea) in enumerate(c["probes"]):
            need(before["probes"][i] == eb, c, f"before {expr} gave {before['probes'][i]}, case says {eb}")
            need(after["probes"][i] == ea, c, f"after {expr} gave {after['probes'][i]}, case says {ea}")
            values[f"b{i}"] = before["probes"][i]
            values[f"a{i}"] = after["probes"][i]
        passed = f"{sum(after['tests'])} of {len(after['tests'])}"
        check = f"ran {len(c['tests'])} tests on both versions with {lang_name(c['lang'])}: all pass before, {passed} pass after; " + "; ".join(f"{e} -> {b} before, {a} after" for (e, _, _), b, a in zip(c["probes"], before["probes"], after["probes"]))
        rows.append(finish(c, values, cases_regression.INTENT, check))
    emit(cases_regression.INTENT, rows)


def build_review():
    rows = []
    for c in cases_review.CASES:
        exprs = [p[0] for p in c["probes"]]
        got = runner.run(c["lang"], c["before"], exprs, [])
        values = {"before": c["before"]}
        for i, (expr, expected) in enumerate(c["probes"]):
            need(got["probes"][i] == expected, c, f"{expr} gave {got['probes'][i]}, case says {expected}")
            values[f"p{i}"] = got["probes"][i]
        check = f"ran the code with {lang_name(c['lang'])}: " + "; ".join(f"{e} -> {g}" for (e, _), g in zip(c["probes"], got["probes"]))
        rows.append(finish(c, values, cases_review.INTENT, check))
    emit(cases_review.INTENT, rows)


if __name__ == "__main__":
    build_patch(); build_regression(); build_review()
