// What one provider's two answers about a transaction amount to, and which provider's account to give.

export type Status = "confirmed" | "reverted" | "pending" | "not_found";

export interface Seen {
  /** Null when the provider knows the block but does not serve the receipt, so success cannot be told. */
  status: Status | null;
  from: string | null;
  to: string | null;
  block: number | null;
  /** Value sent, in wei. */
  value: bigint | null;
  /** True for a receipt from before 2017's Byzantium change, which carries no success flag. */
  noFlag: boolean;
}

export function seen(tx: any, receipt: any): Seen {
  if (!tx) return { status: "not_found", from: null, to: null, block: null, value: null, noFlag: false };
  const block = tx.blockNumber ? Number(BigInt(tx.blockNumber)) : null;
  const flag = receipt?.status;
  const noFlag = block !== null && !!receipt && flag === undefined;
  const status = block === null ? "pending" : !receipt ? null : flag === "0x0" ? "reverted" : "confirmed";
  return { status, from: tx.from ?? null, to: tx.to ?? null, block, value: BigInt(tx.value ?? 0), noFlag };
}

/** The account that tells most: a result over none, and any sight of the transaction over none. */
export const RANK: Record<string, number> = { confirmed: 4, reverted: 4, null: 3, pending: 2, not_found: 1 };
export const best = (all: Seen[]) => [...all].sort((a, b) => RANK[String(b.status)]! - RANK[String(a.status)]!)[0]!;

/** The one transaction hash in the words given, with or without its 0x; null when there is none, or more than one. */
export function hashFrom(text: string): string | null {
  const found = new Set((text.match(/(?<![0-9a-zA-Z])(?:0x)?[0-9a-fA-F]{64}(?![0-9a-zA-Z])/g) ?? []).map((h) => "0x" + h.slice(-64).toLowerCase()));
  return found.size === 1 ? [...found][0]! : null;
}
