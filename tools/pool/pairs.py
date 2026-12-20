"""Lists prompt pairs above the trigram-Jaccard limit inside one pool: python tools/pool/pairs.py <INTENT>"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import stats
intent = sys.argv[1]
rows = [json.loads(l) for l in open(os.path.join(stats.ROOT, "pool", intent, "rows.jsonl"), encoding="utf8")]
g = [stats.grams(r["prompt"]) for r in rows]
out = sorted(((stats.jaccard(g[i], g[j]), i, j) for i in range(len(rows)) for j in range(i + 1, len(rows)) if stats.jaccard(g[i], g[j]) > stats.LIMIT), reverse=True)
for v, i, j in out:
    print(f"{v:.2f}  {rows[i]['provenance']['case']} ({i}) ~ {rows[j]['provenance']['case']} ({j})")
    if "-v" in sys.argv:
        print("   A:", rows[i]["prompt"]); print("   B:", rows[j]["prompt"])
print(len(out), "pairs over", stats.LIMIT)
