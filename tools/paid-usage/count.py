"""Counts every paid call to Osuwon's miners from the node's own block records.

    python tools/paid-usage/count.py                     every published block since our first registration
    python tools/paid-usage/count.py --to 290            the figures in evidence/paid-usage.md
    python tools/paid-usage/count.py --to 290 --details  also, from each call's own record: how many different requests,
                                                        and whether the caller named the miner or the node chose it

Each block (/v1/blocks/<epoch>) lists its paid deliveries: payer, miner_id, usdc, class and receipt_hash. A wallet is
given a name only where its owner handed us the hash of one of their own calls; the node's record of that call shows the
wallet. Every other outside wallet is "unknown". No key, account or payment is needed, and only Python's own library.
"""
import argparse, collections, json, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

NODE = "https://devnode.telegraphprotocol.com"
FIRST_EPOCH = 237  # our first registration, 20 December 2026 19:58 UTC, falls in this epoch
OURS = {
    "0xcf2c5ecc": "our paying wallet",
    "0x29d3ccf7": "our second wallet",  # 0x29d3ccf7926e49b5ba97a7ddfbaf1d8954884287: pays for Telegraph Cascade's calls with our Anjoman key
    "0x935b7f61": "our owner wallet",
}
NAMED = {  # one call each, as its owner gave it to us (MCP_EVIDENCE.md section 15)
    "AdversarialEval": "0x344d628a427cd54d993cfdcde4767844490f678fb93f493f2b21a0c060be8e3b",
    "Truvian": "0xab4df53305f67110af55b5482be5f15f4ca68880c2e3aff46f3f52bd877abe3d",
    "Knock-on": "0xf81aa69ac2eb6c159c32996b07460895b4f847a9d95f1497efb6649da6f6a1a8",
    "Faultline": "0xca0f1ec1a604bb645cbb1077dbad021638bc6ccd4ec5f19c29809b4e7ff0d71e",
    "Countersign": "0xa2643762bab20d0cb46f7d4d29a2c54f11d2ef92866ad3092ff764451266d484",
}
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")


def get(path):
    """The node's answer, or None where it has no such record. Tried five times."""
    for attempt in range(5):
        try:
            request = urllib.request.Request(NODE + path, headers={"user-agent": "osuwon-check/1.0 github.com/ace-coderr/osuwon"})
            with urllib.request.urlopen(request, timeout=90) as reply:
                return json.load(reply)
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            failure = error
        except Exception as error:  # a dropped connection or a name that did not resolve
            failure = error
        time.sleep(5)
    raise SystemExit(f"could not read {path}: {failure}")


def find(record, key):
    if isinstance(record, dict):
        if key in record:
            return record[key]
        for value in record.values():
            found = find(value, key)
            if found is not None:
                return found
    return None


def main():
    args = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    args.add_argument("--from", dest="first", type=int, default=FIRST_EPOCH)
    args.add_argument("--to", dest="last", type=int)
    args.add_argument("--details", action="store_true")
    args = args.parse_args()

    with open(os.path.join(ROOT, "site", "data", "status.json"), encoding="utf8") as f:
        miners = {key: value["slug"].removeprefix("osuwon-") for key, value in json.load(f)["miners"].items()}

    blocks, epoch = [], args.first
    while args.last is None or epoch <= args.last:
        block = get(f"/v1/blocks/{epoch}")
        if block is None:
            if args.last is not None:
                raise SystemExit(f"block {epoch} is not published")
            break
        blocks.append(block["body"])
        epoch += 1
    calls = [dict(d, epoch=b["epoch_id"], miner=miners[str(d["miner_id"])])
             for b in blocks for d in b.get("deliveries") or [] if str(d["miner_id"]) in miners]

    wallets = {}
    for name, signal in NAMED.items():
        wallets[find(get(f"/engine/v1/signal/{signal}"), "wallet_address").lower()] = name
    unknown = 0
    for call in calls:
        payer = call["payer"].lower()
        if payer not in wallets:
            ours = OURS.get(payer[:10])
            if not ours:
                unknown += 1
            wallets[payer] = ours or f"unknown {unknown}"
        call["who"] = wallets[payer]
    ours = set(OURS.values())
    outside = [c for c in calls if c["who"] not in ours]

    print(f"Blocks {blocks[0]['epoch_id']} to {blocks[-1]['epoch_id']}: {blocks[0]['window_from']} to {blocks[-1]['window_to']}.")
    print(f"Paid calls to our miners: {len(calls)} (first in epoch {min(c['epoch'] for c in calls)}), {len(calls) - len(outside)} from our own wallets, "
          f"{len(outside)} from {len({c['who'] for c in outside})} outside wallets. Classes: {dict(collections.Counter(c['class'] for c in calls))}. "
          f"Test USDC: {sum(int(c['usdc']) for c in calls) / 1e6:.2f}, of it outside {sum(int(c['usdc']) for c in outside) / 1e6:.2f}.")

    print("\n| Miner | Paid calls | Ours | Outside | Outside wallets | Outside calls by payer |\n|---|---|---|---|---|---|")
    by_miner = collections.defaultdict(list)
    for call in calls:
        by_miner[call["miner"]].append(call)
    for miner, group in sorted(by_miner.items(), key=lambda kv: (-sum(c["who"] not in ours for c in kv[1]), -len(kv[1]), kv[0])):
        split = collections.Counter(c["who"] for c in group if c["who"] not in ours)
        print(f"| {miner} | {len(group)} | {len(group) - sum(split.values())} | {sum(split.values())} | {len(split)} | "
              f"{', '.join(f'{who} {n}' for who, n in split.most_common()) or '-'} |")

    asked, chosen = {}, collections.Counter()
    if args.details:
        def record_of(call):
            record = get(f"/engine/v1/signal/{call['receipt_hash']}")
            # Named: a direct call, or a routed one whose reason says the caller gave the miner.
            named = find(record, "routing_mode") == "direct" or str(find(record, "reasoning")).startswith("Intent: miner ")
            return (call["who"], call["miner"]), find(record, "request"), named
        with ThreadPoolExecutor(4) as pool:
            for key, text, named in pool.map(record_of, outside):
                asked.setdefault(key, set()).add(text)
                chosen[key] += not named

    windows = {b["epoch_id"]: (b["window_from"][:10], b["window_to"][:10]) for b in blocks}
    by_payer = collections.defaultdict(list)
    for call in calls:
        by_payer[call["who"]].append(call)
    for title, keep in (("Outside payers", lambda who: who not in ours), ("Our own wallets", lambda who: who in ours)):
        extra = " Different requests | Miner chosen by the node |" if args.details and title == "Outside payers" else ""
        print(f"\n{title}\n\n| Payer | Paid calls | Miners | Epochs | Blocks dated |{extra}\n|---|---|---|---|---|" + ("---|---|" if extra else ""))
        for who, group in sorted(by_payer.items(), key=lambda kv: (-len(kv[1]), kv[0])):
            if not keep(who):
                continue
            count = collections.Counter(c["miner"] for c in group)
            first, last = min(c["epoch"] for c in group), max(c["epoch"] for c in group)
            names = f"{len(count)} miners" if len(count) > 6 else ", ".join(f"{m} {n}" for m, n in count.most_common())
            row = f"| {who} | {len(group)} | {names} | {first} to {last} | {windows[first][0]} to {windows[last][1]} |"
            if extra:
                row += f" {', '.join(f'{m} {len(asked[(who, m)])}' for m, _ in count.most_common())} |"
                row += f" {', '.join(f'{m} {chosen[(who, m)]}' for m, _ in count.most_common() if chosen[(who, m)]) or '-'} |"
            print(row)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
