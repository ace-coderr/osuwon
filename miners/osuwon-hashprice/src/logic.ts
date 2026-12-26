// Bitcoin hashprice at one block: what 1 PH/s could expect to earn in a day at that block's difficulty and reward.

/** Blocks a day when one is found every ten minutes, the rate the difficulty aims at. */
export const BLOCKS_PER_DAY = 144;

/** Hashes a second the network must do to find a block every 600 seconds at this difficulty. */
export const hashrate = (difficulty: number) => (difficulty * 2 ** 32) / 600;

/** Satoshis a day for one petahash a second, from the reward of one block in satoshis. */
export const hashprice = (rewardSats: number, difficulty: number) => (rewardSats * BLOCKS_PER_DAY) / (hashrate(difficulty) / 1e15);

/** The new coins of a block, halved every 210,000 blocks, in whole satoshis. */
export const subsidy = (height: number) => (height >= 210_000 * 33 ? 0 : Math.floor(5_000_000_000 / 2 ** Math.floor(height / 210_000)));

const NUMBER = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`;

/** A block height as given, or the one a question names: "block 880,000", "height 880000", "the 880000th block". */
export function heightFrom(text: string): number | null {
  const t = text.trim();
  if (/\bgenesis block\b|^genesis$/i.test(t)) return 0;
  const named =
    new RegExp(`^#?${NUMBER}(?:\\.0+)?$`).exec(t)?.[1] ??
    new RegExp(`\\b(?:block|height)(?:\\s*(?:height|number|no\\.?))?\\s*[#:]?\\s*${NUMBER}(?![\\d.]*\\d)`, "i").exec(t)?.[1] ??
    new RegExp(`(?:#|(?<![\\w.,-]))${NUMBER}(?:st|nd|rd|th) block\\b`, "i").exec(t)?.[1];
  // Otherwise the only number in the text, if it is too long to be a year or a count of days.
  const all = t.match(/-?\d[\d,]*(\.\d+)?/g) ?? [];
  const found = named ?? (all.length === 1 && /^(\d{5,}|\d{1,3}(,\d{3})+),?$/.test(all[0]!) ? all[0]!.replace(/,$/, "") : undefined);
  if (found === undefined) return null;
  const n = Number(found.replace(/,/g, ""));
  return n <= 100_000_000 ? n : null;
}
