// A miner's rank from the node's list of all miners, and which of two readings to keep.

/** The latest rank the list holds for this miner and Intent, with the best score of the same epoch; null if it holds none. */
export function rankFrom(list, intent, slug, read_at) {
  if (!Array.isArray(list)) return null;
  const all = list.flatMap((r) => (r.scores ?? []).filter((s) => s.intent_id === intent).map((s) => ({ ...s, slug: r.slug })));
  const own = all.find((s) => s.slug === slug);
  if (!own) return null;
  return { rank: own.rank, score: own.score, epoch: own.epoch_id, leader: Math.max(...all.filter((s) => s.epoch_id === own.epoch_id).map((s) => s.score)), read_at };
}

/** The later of two readings. A reading that could not be made never removes an earlier one. */
export const later = (a, b) => (!a ? (b ?? null) : !b || a.read_at >= b.read_at ? a : b);
