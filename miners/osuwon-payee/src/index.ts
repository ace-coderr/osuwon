// Is this the right destination for this recipient, on this chain, for this asset? Everything the verdict rests on is read
// from two providers; what cannot be read twice is never answered "verified". No language model.
import { invalidInput, upstreamError } from "../../../packages/core/src/errors.ts";
import { requireText } from "../../../packages/core/src/input.ts";
import type { Fetcher } from "../../../packages/core/src/safefetch.ts";
import { createMiner, type CoreEnv } from "../../../packages/core/src/worker.ts";
import { checksum } from "../../../packages/chain/src/abi.ts";
import { burnReason, typedAddress } from "../../../packages/chain/src/address.ts";
import { CHAINS, COVERED, findChain, type Chain } from "../../../packages/chain/src/chains.ts";
import { ensName, resolveFor, type Resolved } from "../../../packages/chain/src/ens.ts";
import { backupSources, reverted, twice } from "../../../packages/chain/src/quorum.ts";
import { commonBlock, compare, sources } from "../../../packages/chain/src/rpc.ts";
import { listedByAddress } from "../../../packages/chain/src/tokens.ts";
import { assetNamed, codeKind, recipientPhrase, tokenNamed } from "./logic.ts";

export interface Env extends CoreEnv {
  FETCHER?: Fetcher;
}

const GRACE_MS = 2_000;
const LIMITS = [
  "verified: true means the destination is the address the recipient was matched to, not that the recipient is honest or expecting the payment.",
  "Only ENS names, addresses and the tokens on our short list can be matched to a recipient. A person's or company's name cannot be confirmed.",
  "ENS names: plain ASCII only, resolved on chain. Names that need an off-chain lookup are not covered.",
  "For a contract destination it is not proven that the contract can receive or return the asset.",
  `Chains: ${COVERED}. Test networks are not read.`,
];

type Code = { kind: "none" | "contract" | "delegated" | null; delegate: string | null; sure: boolean; note: string };

async function codeAt(chain: Chain, address: string, block: string, fetcher?: Fetcher, used?: Set<string>): Promise<Code> {
  const seen = compare(await twice(chain, "eth_getCode", [address, block], fetcher, used), (a, b) => a.toLowerCase() === b.toLowerCase(), (v) => (v === "0x" ? "no code" : "code"));
  if (seen.value === null) return { kind: null, delegate: null, sure: false, note: seen.note };
  const { kind, delegate } = codeKind(seen.value);
  return { kind, delegate, sure: seen.agree === true, note: seen.note };
}

/** Whether a contract answers decimals() as a token does. Null when no provider answered and none reverted. */
async function tokenLike(chain: Chain, address: string, block: string, fetcher?: Fetcher, used?: Set<string>): Promise<{ token: boolean; sure: boolean } | null> {
  const readings = await twice(chain, "eth_call", [{ to: address, data: "0x313ce567" }, block], fetcher, used);
  const answers = readings.flatMap((r) => {
    if (r.value !== null) return [/^0x[0-9a-fA-F]{64}$/.test(r.value) && BigInt(r.value) <= 36n];
    return reverted(r) ? [false] : [];
  });
  if (!answers.length) return null;
  return { token: answers.some(Boolean), sure: answers.length === 2 && answers[0] === answers[1] };
}

/** What a name gave, as words for the caller. */
function nameTrouble(name: string, found: Resolved): string | null {
  if (found.state === "agreed") return null;
  if (found.state === "none") return `${name} gives no address on chain: it may not exist, or need an off-chain lookup, which is not covered`;
  if (found.state === "apart") return `the two providers give different addresses for ${name}`;
  return `only one provider answered about ${name}, so it is not cross-checked`;
}

export const miner = createMiner<Env>({
  miner: "osuwon-payee",
  version: "1.0.0",
  intent: "PAYMENT_DESTINATION_VERIFY_GENERAL",
  path: "/verify",
  maxBodyBytes: 2_000,
  perMinute: 40,
  deadlineMs: 28_000,
  browser: true,
  flat: true,
  health: () => ({ upstreams: ["publicnode.com", "api.pocket.network"] }),
  async answer(params, env) {
    const fetcher = env.FETCHER;
    const raw = requireText(params, "address", 256);
    const recipient = requireText(params, "recipient", 256);
    const chainText = (params.chain ?? "").trim().slice(0, 100);
    const assetText = (params.asset ?? "").trim().slice(0, 100);
    const chain = chainText ? findChain(chainText) : findChain("ethereum");
    if (!chain) throw invalidInput(`chain "${chainText.slice(0, 40)}" is not covered. Covered: ${COVERED}`);
    const mainnet = CHAINS.find((c) => c.key === "ethereum")!;

    /** Why it is not verified. Empty at the end means verified. */
    const reasons: string[] = [];
    /** Backups that stood in for a provider, for the list of sources. */
    const used = new Set<string>();
    const warnings: string[] = [];
    /** Set when the only trouble is that nothing on record could confirm or deny the recipient. */
    let unconfirmed = false;

    const destTyped = typedAddress(raw);
    const destName = destTyped.ok || destTyped.shortened ? null : ensName(raw);
    if (!destTyped.ok && !destName) throw invalidInput(`address cannot be judged: ${destTyped.why}`);

    const phrase = recipientPhrase(recipient);
    const who = phrase?.subject ?? recipient;
    if (phrase?.chainNamed && findChain(phrase.chainNamed)?.key !== chain.key) {
      reasons.push(`the recipient text names the chain "${phrase.chainNamed}", but the payment is checked on ${chain.name}${chainText ? "" : " (no chain was given)"}`);
    }
    const toTyped = typedAddress(who);
    if (!toTyped.ok && (toTyped.shortened || /^0x/i.test(who.trim()))) {
      throw invalidInput(`recipient cannot be judged: ${toTyped.why}`);
    }
    const toToken = toTyped.ok || phrase ? null : tokenNamed(who, chain.key);
    const toName = toTyped.ok || toToken ? null : ensName(who);

    let mainBlock: Promise<number | null> | null = null;
    const nameAt = async (name: string) => {
      const block = await (mainBlock ??= commonBlock(mainnet, fetcher, GRACE_MS));
      if (block === null) throw upstreamError("neither provider answered, so no name could be resolved. Nothing is concluded");
      const found = await resolveFor(name, chain, block, fetcher, used);
      if (found.state === "down") throw upstreamError(`neither provider answered about ${name}. Nothing is concluded`);
      return { ...found, block };
    };

    // The destination first: the address itself, or what the name given for it resolves to.
    let destination: string | null = null;
    let nameBlock: number | null = null;
    if (destTyped.ok) {
      destination = destTyped.checksummed;
      if (destTyped.badChecksum) reasons.push("the capital letters of the destination are not its EIP-55 checksum, so a character may be mistyped or altered");
    } else if ("refused" in destName!) {
      reasons.push(`the destination name is not read: ${destName.refused}`);
    } else {
      const found = await nameAt(destName!.name);
      nameBlock = found.block;
      const trouble = nameTrouble(destName!.name, found);
      if (trouble) reasons.push(trouble);
      destination = found.address;
    }

    // Then who it should belong to.
    let expected: string | null = null;
    let matchedAs = "";
    let ethereumOnly: string | null = null;
    if (toTyped.ok) {
      expected = toTyped.checksummed;
      matchedAs = "the recipient address given";
      if (toTyped.badChecksum) reasons.push("the capital letters of the recipient address are not its checksum, so check where you copied it from");
    } else if (toToken) {
      if (toToken.token) {
        expected = toToken.token.address;
        matchedAs = `the ${toToken.symbol} contract on ${chain.name} (${toToken.token.what})`;
      } else {
        reasons.push(`${toToken.symbol} is not on our token list for ${chain.name}`);
        unconfirmed = true;
      }
    } else if (toName && "refused" in toName) {
      reasons.push(`the recipient name is not read: ${toName.refused}`);
    } else if (toName) {
      const found = await nameAt(toName.name);
      nameBlock = found.block;
      const trouble = nameTrouble(toName.name, found);
      if (trouble) {
        reasons.push(trouble);
        unconfirmed = found.state === "none";
      }
      expected = found.address;
      if (chain.key === "ethereum") matchedAs = `the address ${toName.name} resolves to on Ethereum`;
      else if (found.from === "chain") matchedAs = `the ${chain.name} address ${toName.name} sets`;
      else if (found.from === "default") matchedAs = `the address ${toName.name} sets for every EVM chain without its own`;
      else {
        matchedAs = `the Ethereum address of ${toName.name}`;
        if (expected) {
          ethereumOnly = toName.name;
          warnings.push(`${toName.name} sets no ${chain.name} address: only its Ethereum address is known.`);
        }
      }
    } else {
      reasons.push(`"${recipient.slice(0, 80)}" is not an ENS name, an address or a listed token, and no on-chain record ties a person's or company's name to an address`);
      unconfirmed = true;
    }

    const differs = Boolean(destination && expected && destination.toLowerCase() !== expected.toLowerCase());
    if (differs) {
      reasons.unshift(`the destination ${destination} is not ${matchedAs}, which is ${expected}`);
      unconfirmed = false;
    }

    // The payment chain: what sits at the destination, and whether the asset can go there.
    const burnt = destination ? burnReason(destination) : null;
    if (burnt) {
      reasons.unshift(`money sent to the destination is lost: ${burnt}`);
      unconfirmed = false;
    }

    const asset = assetNamed(assetText, chain);
    let assetContract: string | null = null;
    if (asset.kind === "unlisted") {
      reasons.push(`the asset "${assetText.slice(0, 40)}" is not on our list for ${chain.name}, so it could not be confirmed to exist there; give its contract address`);
    } else if (asset.kind === "token") {
      assetContract = asset.address;
    }

    let code: Code | null = null;
    let block: number | null = null;
    if (destination) {
      block = await commonBlock(chain, fetcher, GRACE_MS);
      if (block === null) throw upstreamError(`neither provider of ${chain.name} answered, so the destination could not be read. Nothing is concluded`);
      const at = "0x" + block.toString(16);
      code = await codeAt(chain, destination, at, fetcher, used);
      if (code.kind === null) throw upstreamError(`neither provider of ${chain.name} could read the destination's code. Nothing is concluded`);
      if (!code.sure) reasons.push(`the destination's code could not be cross-checked. ${code.note.replace(/\.$/, "")}`);

      if (asset.kind === "token") {
        // A listed token needs no check of its own; any other contract given as the asset does.
        if (!listedByAddress(chain.key, asset.address)) {
          const real = await tokenLike(chain, asset.address, at, fetcher, used);
          if (!real) reasons.push(`the asset contract could not be read on ${chain.name}`);
          else if (!real.token) reasons.push(`there is no token contract at ${asset.address} on ${chain.name}`);
          else if (!real.sure) reasons.push("the asset contract could not be cross-checked");
        }
        if (destination.toLowerCase() === asset.address.toLowerCase()) {
          reasons.unshift("this sends a token to its own contract, where it is lost");
          unconfirmed = false;
        } else if (listedByAddress(chain.key, destination)) {
          reasons.unshift("the destination is a token contract, where tokens sent to it are lost");
          unconfirmed = false;
        } else if (code.kind === "contract") {
          const itself = await tokenLike(chain, destination, at, fetcher, used);
          if (itself?.token) reasons.unshift("the destination answers as a token contract, and tokens sent to a token contract are usually lost");
          else if (!itself) reasons.push("it could not be read whether the destination is itself a token contract");
          if (itself?.token) unconfirmed = false;
        }
      } else if (listedByAddress(chain.key, destination)) {
        warnings.push("The destination is a token contract: coins and tokens sent to one are usually lost.");
      }

      if (code.kind === "contract") {
        warnings.push(asset.kind === "token"
          ? "The destination is a contract: we cannot prove it can handle this token."
          : "The destination is a contract: we cannot prove it can receive or return this payment.");
      }
      if (code.kind === "delegated") warnings.push(`The destination is a wallet delegated to the code at ${code.delegate} (EIP-7702): that code can act on what it receives.`);

      // A contract on Ethereum says nothing about who controls the same address elsewhere.
      if (ethereumOnly && !differs) {
        const home = await codeAt(mainnet, destination, "0x" + nameBlock!.toString(16), fetcher, used);
        if (home.kind === null || !home.sure) reasons.push("it could not be cross-checked whether the Ethereum address is a wallet or a contract");
        else if (home.kind === "contract") reasons.push(`the Ethereum address of ${ethereumOnly} is a contract there, and the same address on ${chain.name} need not be under the same control`);
      }
    }

    const verified = reasons.length === 0 && destination !== null && expected !== null;
    const isContract = code ? code.kind === "contract" : null;
    const parts = verified
      ? [`Yes: ${destination} is ${matchedAs}${toTyped.ok ? "" : ", read from two providers"}.`, isContract ? "" : "It is not a contract."]
      : [
        `Not verified: ${reasons.slice(0, 2).map((r) => r.replace(/\.+$/, "")).join("; also ")}.`,
        unconfirmed ? "It could not be confirmed, which does not mean it is wrong." : "Do not send until this is resolved.",
      ];
    const summary = [...parts, ...warnings, chainText ? "" : "No chain was given, so Ethereum was used."].filter(Boolean).join(" ");

    return {
      inputs: { address: raw, recipient, chain: chainText || "ethereum (assumed)", ...(assetText && { asset: assetText }) },
      sources: (chain.key !== "ethereum" && nameBlock !== null ? [chain, mainnet] : [chain]).flatMap((c) => [...sources(c, new Date().toISOString()), ...backupSources(c, used, new Date().toISOString())]),
      method: "Resolves an ENS name through the ENS Universal Resolver on Ethereum and reads the destination's code on the payment chain, each from two independent public RPC providers at one block (PublicNode and Pocket Network, with a named backup when one does not answer). No language model.",
      limits: LIMITS,
      result: {
        answer: summary,
        verified,
        is_contract: isContract,
        resolved_address: expected ? checksum(expected) : null,
        summary,
        destination_address: destination,
        recipient,
        chain: chain.name,
        chain_id: chain.id,
        asset: assetText || null,
        asset_contract: assetContract,
        reasons,
        warnings,
        block_number: block,
        name_block_number: nameBlock,
      },
    };
  },
});

export default { fetch: miner.fetch };
