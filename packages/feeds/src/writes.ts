/*
 * What the scheduled job writes, kept to what has changed. The free plan allows 1,000 KV writes a day for the whole account.
 * The Tor exit list changes by the hour and is only context in an answer, so it is replaced at most every three hours. The
 * record of when each list was fetched changes on every run, so it is rewritten only when a list was, or after six hours.
 */
import type { FeedId, Meta } from "./lists.ts";

export const TOR_EVERY_MS = 3 * 3_600_000;
export const META_EVERY_MS = 6 * 3_600_000;

const age = (meta: Meta, id: FeedId, now: number) => (meta[id] ? now - Date.parse(meta[id]!.fetched_at) : Infinity);

/** True when a changed list of this feed should wait for a later run. */
export const holdBack = (id: FeedId, stored: Meta, now = Date.now()) => id === "tor" && age(stored, id, now) < TOR_EVERY_MS;

/**
 * The record to keep and whether a namespace holding `holds` needs it written. A feed that was held back, or that failed,
 * keeps its stored entry, so the record always describes the list that is stored.
 */
export function nextMeta(stored: Meta, fetched: Meta, written: Set<FeedId>, held: Set<FeedId>, holds: FeedId[], now = Date.now()): { meta: Meta; write: boolean } {
  const meta: Meta = { ...stored };
  for (const id of Object.keys(fetched) as FeedId[]) if (!held.has(id)) meta[id] = fetched[id];
  const due = holds.some((id) => written.has(id) || (!held.has(id) && meta[id] !== stored[id] && age(stored, id, now) >= META_EVERY_MS));
  return { meta, write: due };
}
