"""Length balance and near-duplicate report for every pool/<INTENT>/rows.jsonl.

Trigram Jaccard on normalised prompts (lower-case, whitespace collapsed, character trigrams) against our own rows in the
same Intent and across all Intents; reports the highest pair and how many pairs exceed 0.33. Length balance: share of rows
where chosen is longer than rejected, and the same for the truth, with the median character counts.
"""
import glob, json, os, re, statistics as st, sys, unicodedata

sys.path.insert(0, os.path.dirname(__file__))
import paths

ROOT = paths.PRIVATE
LIMIT = 0.33


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFC", s)).strip().lower()


def grams(s):
    s = norm(s)
    return {s[i:i + 3] for i in range(len(s) - 2)}


def jaccard(a, b):
    return len(a & b) / len(a | b) if a and b else 0.0


def load():
    pools = {}
    for f in sorted(glob.glob(os.path.join(ROOT, "pool", "*", "rows.jsonl"))):
        pools[os.path.basename(os.path.dirname(f))] = [json.loads(l) for l in open(f, encoding="utf8")]
    return pools


def main():
    pools = load()
    allrows = [(k, i, r) for k, v in pools.items() for i, r in enumerate(v)]
    gram = {(k, i): grams(r["prompt"]) for k, i, r in allrows}
    total = 0
    for k, rows in pools.items():
        n = len(rows)
        worst, over = (0.0, None), 0
        for i in range(n):
            for j in range(i + 1, n):
                v = jaccard(gram[(k, i)], gram[(k, j)])
                if v > LIMIT:
                    over += 1
                if v > worst[0]:
                    worst = (v, (i, j))
        cross = max((jaccard(gram[(k, i)], gram[(k2, j)]) for i in range(n) for k2, v2 in pools.items() if k2 != k for j in range(len(v2))), default=0)
        longer = sum(len(r["chosen"]) > len(r["rejected"]) for r in rows)
        tl = sum(len(r["truth"]) > len(r["chosen"]) for r in rows)
        dup = len({norm(r["prompt"]) for r in rows}) != n
        print(f"{k}: {n} rows | max trigram-Jaccard in pool {worst[0]:.2f} {worst[1]} (pairs over {LIMIT}: {over}) | across pools {cross:.2f} | "
              f"chosen longer in {longer}/{n} ({100*longer//n}%) | truth longer than chosen {tl}/{n} | median chars chosen {st.median(len(r['chosen']) for r in rows):.0f} rejected {st.median(len(r['rejected']) for r in rows):.0f} | exact duplicate prompts: {dup}")
        total += n
    print("total rows", total)


if __name__ == "__main__":
    main()
