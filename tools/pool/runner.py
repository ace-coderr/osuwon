"""Runs a pool case's code for real and returns what it printed.

Python cases run with `python -I`, JavaScript cases with `node`. A probe is one expression; its result (or the
name of the error it raised) is recorded for the before and the after version. A test is one line that must not
raise. Nothing here is mocked: the numbers quoted in a row's text are the ones this printed.
"""
import json, os, subprocess, sys, tempfile

PY_HARNESS = '''
import json
def raises(exc, fn, *a):
    try:
        fn(*a)
    except exc:
        return True
    return False
PROBES = json.loads(%(probes)s)
TESTS = json.loads(%(tests)s)
out = []
for expr in PROBES:
    try:
        out.append(repr(eval(expr)))
    except BaseException as e:
        out.append(type(e).__name__)
ok = []
for line in TESTS:
    try:
        exec(line)
        ok.append(True)
    except BaseException:
        ok.append(False)
print(json.dumps({"probes": out, "tests": ok}))
'''

JS_HARNESS = '''
const assert = require("node:assert/strict");
const PROBES = %(probes)s;
const TESTS = %(tests)s;
const out = PROBES.map((expr) => { try { return JSON.stringify(eval(expr)); } catch (e) { return e.name; } });
const ok = TESTS.map((line) => { try { eval(line); return true; } catch (e) { return false; } });
console.log(JSON.stringify({ probes: out, tests: ok }));
'''


def run(lang, code, probes, tests):
    body = (PY_HARNESS if lang == "py" else JS_HARNESS) % {"probes": json.dumps(json.dumps(probes)) if lang == "py" else json.dumps(probes),
                                                            "tests": json.dumps(json.dumps(tests)) if lang == "py" else json.dumps(tests)}
    source = code.strip() + "\n" + body
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, "case." + ("py" if lang == "py" else "cjs"))
        with open(path, "w", encoding="utf8", newline="\n") as f:
            f.write(source)
        cmd = [sys.executable, "-I", path] if lang == "py" else ["node", path]
        done = subprocess.run(cmd, capture_output=True, encoding="utf8", timeout=20, cwd=folder)
    if done.returncode != 0:
        raise RuntimeError(f"{lang} case crashed: {done.stderr[-400:]}")
    return json.loads(done.stdout.strip().splitlines()[-1])


def fill(text, values):
    for key, value in values.items():
        text = text.replace(f"<<{key}>>", str(value))
    if "<<" in text:
        raise ValueError("unfilled placeholder in: " + text[text.index("<<"):][:40])
    return text
