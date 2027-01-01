// Is this address a look-alike planted to be copied by mistake (address poisoning)? The verdict is a comparison of
// characters. A wallet's history, where it can be read, says which address is the genuine one. No language model.
import { invalidInput, unavailable } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Source } from "../../../packages/core/src/receipt.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { burnReason, typedAddress, type Typed } from "../../../packages/chain/src/address.ts";
import { COVERED, findChain, type Chain } from "../../../packages/chain/src/chains.ts";
import { compareAddresses, judgeHistory, resembles, type Match } from "./logic.ts";
import { HISTORY_CHAINS, readHistory, type History } from "./history.ts";
import { readRecent, type Recent } from "./recent.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const LIMITS = [
  "A look-alike is judged by the first and last characters, the parts a wallet shows when it shortens an address. An address made to imitate only the middle is not marked.",
  "poisoned: false does not mean the address is safe to pay. It means it was not found to imitate the intended address or a known counterparty.",
  "Full wallet history comes from Routescan, for Ethereum and Avalanche C-Chain, and only as far back as stated. When it cannot be read, only recent listed-token transfers are searched, which can show a look-alike but cannot clear an address.",
  "Only the history of the chain named is searched. Internal transfers made by contracts and NFT transfers are not read.",
  `Chains: ${COVERED}. Addresses of other chains are not judged.`,
];

/** A given address, or an error that says what is wrong with it: a guess would be worse than no answer. */
function must(name: string, text: string): Extract<Typed, { ok: true }> {
  const typed = typedAddress(text);
  if (!typed.ok) throw invalidInput(`${name} cannot be judged: ${typed.why}`);
  return typed;
}

const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const miner = createMiner<Env>({
  miner: "osuwon-lookalike",
  version: "1.0.0",
  intent: "ADDRESS_POISONING_DETECTION_GENERAL",
  path: "/poisoning",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 28_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["api.routescan.io", "publicnode.com", "api.pocket.network"], history_chains: HISTORY_CHAINS.map((c) => c.name) }),
  async answer(params, env) {
    const asked = requireText(params, "address", 200);
    // The two addresses may arrive together in the first field: "A given the intended address B".
    const both = params.intended_address?.trim() ? null : /^(\S+) given the intended address (\S+?)[.?]?$/i.exec(asked);
    const raw = both?.[1] ?? asked;
    const intendedText = both?.[2] ?? (params.intended_address ?? "").trim().slice(0, 200);
    const walletText = (params.wallet ?? "").trim().slice(0, 200);
    const chainText = (params.chain ?? "").trim().slice(0, 100);
    if (!intendedText && !walletText) {
      throw invalidInput("give intended_address (the address you meant to pay) or wallet (the wallet whose history to search); an address alone cannot be judged");
    }
    const chain: Chain | null = chainText ? findChain(chainText) : findChain("ethereum");
    if (!chain) throw invalidInput(`chain "${chainText.slice(0, 40)}" is not covered. Covered: ${COVERED}`);
    const address = must("address", raw);
    const intended = intendedText ? must("intended_address", intendedText) : null;
    const wallet = walletText ? must("wallet", walletText) : null;

    const signals: string[] = [];
    const said = chainText ? "" : " No chain was given, so Ethereum was used.";
    if (address.badChecksum) signals.push("The capital letters of the address given are not its EIP-55 checksum: it was typed or altered by hand, or made to look like another.");
    if (intended?.badChecksum) signals.push("The capital letters of intended_address are not its checksum: check where you copied it from.");
    const burnt = burnReason(address.lower);
    if (burnt) signals.push(`Money sent to the address given is lost: ${burnt}.`);

    let history: History | null = null;
    let historyFailed = "";
    let recent: Recent | null = null;
    if (wallet) {
      if (!HISTORY_CHAINS.some((c) => c.id === chain.id)) {
        historyFailed = `the wallet's full history is not searched on ${chain.name}`;
      } else {
        history = await readHistory(wallet.lower, chain, env.FETCHER);
        if (history.failed.length) historyFailed = `the wallet's ${history.failed.join(" and ")} could not be read`;
      }
      if (historyFailed) {
        const why = new Set(history?.why ? [history.why] : []);
        recent = await readRecent(wallet.lower, chain, why, env.FETCHER);
        historyFailed += recent ? `; only listed-token transfers since ${recent.since} were searched` : "; recent transfers could not be read either";
        if (why.size) historyFailed += ` (${[...why].join("; ")})`;
      }
    }

    let poisoned: boolean;
    let matched: string | null = null;
    let summary: string;
    let match: Match | null = null;
    const transfers = [...(history?.transfers ?? []), ...(recent?.transfers ?? [])];
    const whole = Boolean(history && history.whole && !history.failed.length);
    const seen = wallet && (transfers.length || whole) ? judgeHistory(address.lower, wallet.lower, transfers, chain, whole) : null;
    if (seen) signals.push(...seen.signals);

    if (intended) {
      // The verdict rests on the two addresses alone; the history only adds signals.
      match = compareAddresses(address.lower, intended.lower);
      if (address.lower === intended.lower) {
        poisoned = false;
        summary = `No: this is the intended address itself${address.badChecksum ? ", although its capital letters do not match the checksum, so check where you copied it from" : ""}.`;
      } else if (resembles(match)) {
        poisoned = true;
        matched = intended.checksummed;
        signals.push(`The first ${match.prefix} and last ${match.suffix} characters after 0x match the intended address, and ${match.differ} of 40 differ. The chance of this by accident is about 1 in ${match.odds}.`);
        summary = `Yes, this is a look-alike: ${address.checksummed} is not ${intended.checksummed}, although both start ${address.lower.slice(0, 2 + match.prefix)} and end ${address.lower.slice(42 - match.suffix)}. Do not send to it.`;
      } else {
        poisoned = false;
        if (match.prefix >= 3 || match.suffix >= 3) signals.push(`One end matches the intended address (first ${match.prefix}, last ${match.suffix} characters), the other does not.`);
        summary = `No look-alike pattern, but ${address.checksummed} is NOT the intended address ${intended.checksummed}. Do not send to it.`;
      }
      if (historyFailed) signals.push(`History not checked: ${historyFailed}.`);
    } else {
      // Only the history can say what the address imitates, so a history not read is not an answer of "no".
      if (seen?.imitates) {
        poisoned = true;
        matched = seen.imitates.address;
        match = seen.imitates.match;
        signals.push(`The first ${match.prefix} and last ${match.suffix} characters after 0x match ${matched}, ${seen.imitates.how}, and ${match.differ} of 40 differ. The chance of this by accident is about 1 in ${match.odds}.`);
        summary = `Yes, this is a look-alike: ${address.checksummed} imitates ${matched}, ${seen.imitates.how}. Do not send to it; check the full address with the person you mean to pay.`;
      } else if (seen?.planted) {
        poisoned = true;
        summary = `Yes, this address was planted: it appears in the wallet's history through zero-value transfers made in its name, which is how look-alikes are placed, and the wallet has never paid it. The address it imitates was not found in the history read. Do not send to it.`;
      } else if (!history || historyFailed) {
        throw unavailable(`no verdict: ${historyFailed}, and nothing there shows a look-alike. Give intended_address to compare the two addresses directly`);
      } else {
        poisoned = false;
        const span = `${plural(history.tokenCount, "token transfer")} and ${plural(history.txCount, "transaction")}${history.since ? ` back to ${history.since}` : ""}${history.whole ? "" : " (the newest only; older ones were not read)"}`;
        const known = seen!.paid ? "This wallet has paid this address before." : "This wallet has NOT paid this address before, so do not treat it as a known one.";
        summary = address.lower === wallet!.lower
          ? "No: this is the wallet's own address."
          : `No counterparty that it imitates was found in the wallet's ${span}. ${known} This is not proof of safety.`;
      }
    }
    if (burnt) summary += ` Money sent there is lost: ${burnt}.`;
    summary += said;

    const sources: Source[] = [
      ...(history && history.failed.length < 2 ? [{ name: `Routescan explorer API, ${chain.name}`, url: "https://routescan.io", date: history.readAt, licence: "free public API, used within its terms" }] : []),
      ...(recent ? [{ name: `${recent.provider} public RPC, ${chain.name}: token transfer logs`, date: new Date().toISOString(), licence: "public endpoint, used within its terms" }] : []),
    ];

    return {
      inputs: { address: raw, ...(intendedText && { intended_address: intendedText }), ...(walletText && { wallet: walletText }), chain: chainText || "ethereum (assumed)" },
      sources,
      method: intended
        ? "Compares the two addresses character by character, ignoring capital letters. A look-alike differs from the intended address but shares at least 3 characters at each end, or 8 in all."
        : "Reads the wallet's recent transactions and token transfers from a public explorer and compares the address with each genuine counterparty. A look-alike shares at least 3 characters at each end, or 8 in all. An address that appears only in zero-value transfers made in the wallet's name is marked too.",
      limits: LIMITS,
      result: {
        answer: summary,
        poisoned,
        matched_address: matched,
        signals,
        summary,
        address: address.checksummed,
        intended_address: intended?.checksummed ?? null,
        chain: chain.name,
        chain_id: chain.id,
        matching_start: match?.prefix ?? null,
        matching_end: match?.suffix ?? null,
        history_searched: history && history.failed.length < 2 ? { token_transfers: history.tokenCount, transactions: history.txCount, back_to: history.since, complete: history.whole && !history.failed.length } : null,
      },
    };
  },
});

export default { fetch: miner.fetch };
