# Scans every version of every file in git history for credentials. Reads nothing outside the repository.
import re, subprocess, sys
log = subprocess.run(["git", "log", "--all", "-p", "--no-color", "--format=commit %H%n%B"], capture_output=True, encoding="utf8", errors="replace", check=True).stdout
patterns = {
    "private key block": r"BEGIN [A-Z ]*PRIVATE KEY",
    "key or mnemonic assignment": r"(?i)(private[_ -]?key|mnemonic|seed[_ -]?phrase|secret)[\"']?\s*[:=]\s*[\"'][^\"']{16,}",
    "token": r"\b(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-[A-Za-z0-9_-]{30,}|AKIA[0-9A-Z]{16}|xox[bp]-[A-Za-z0-9-]{20,})\b",
    "api key header": r"(?i)(apikey|api_key|authorization)[\"']?\s*[:=]\s*[\"'](?:Bearer )?[A-Za-z0-9_\-]{24,}",
    # "Microsoft 365 Copilot" is a product named in a supplier link, not a note on how this project was made.
    "AI attribution": r"(?i)co-authored-by|generated (with|by) (claude|ai)|(?<!microsoft 365 )\bcopilot\b",
}
file, bad = "?", 0
unlabelled = {}
for line in log.split("\n"):
    if line.startswith("+++ b/"):
        file = line[6:]
    for name, pattern in patterns.items():
        if re.search(pattern, line) and file != "tools/audit/secrets.py":
            bad += 1
            print(f"{name} in {file}")
    # A bare 32-byte hex value could be a wallet key; each must sit beside a word saying it is a hash.
    if line.startswith("+") and re.search(r"\b(0x)?[0-9a-fA-F]{64}\b", line) and not re.search(r"(?i)hash|sha256|receipt|signal|\bW\d+\b|\bP\d+\b|\bR\d+\b|tx|integrity|fingerprint", line):
        unlabelled[file] = unlabelled.get(file, 0) + 1
names = set(subprocess.run(["git", "log", "--all", "--name-only", "--format="], capture_output=True, encoding="utf8").stdout.split())
for n in names:
    if re.search(r"(^|/)(\.env|\.dev\.vars|wallet\.json|\.claude/|node_modules/|.*\.pem$)", n):
        bad += 1
        print("file that should never be committed:", n)
print("64-hex values with no hash label:", unlabelled or "none")
print("history files:", len(names), " findings:", bad)
sys.exit(1 if bad else 0)
