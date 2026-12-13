import { vectorKey, cosineSimilarity } from './memoryRelevance';

/**
 * Diary retrieval: a character carries a short recent tail for continuity plus the older entries closest
 * to the action — "she remembers the last time you drew a blade." Pure selection over pre-embedded entry
 * texts; embedding production lives with the caller. An older entry without a cached vector is
 * skipped, and the recent tail never needs vectors at all.
 */

/** Newest entries always kept, vectors or not — the character's ongoing mood is continuity, not
 *  retrieval. With the default Older Entries this totals the 5 entries the pure-recency path feeds. */
export const DIARY_RECENT_KEEP = 3;

/** An older entry at or above this similarity to any already-included entry (recent tail or an
 *  earlier pick) is a near-duplicate and is skipped — a brooding character's five nearly identical
 *  "I still don't trust them" lines must not crowd out the one distinct memory. */
export const DIARY_DUP_THRESHOLD = 0.75;

/** What one turn's diary retrieval reads. */
export interface DiaryRetrieval {
  /** The action's vector. Null when it has none: the model is loading, or the embed timed out. */
  queryVec: Float32Array | null;
  vectorsByKey: Map<string, Float32Array>;
  /** How many older entries to add: the player's Older Entries. */
  olderEntries: number;
}

/** Select the diary entries a character carries into their motivation pass: the newest
 *  DIARY_RECENT_KEEP verbatim, plus the `olderEntries` older ones closest to the action, merged back into
 *  chronological order (the diary block promises "oldest first"). With nothing to rank, the newest entries
 *  fill the same total. `entries` must be chronological, as collectCharacterDiary returns them. */
export function selectRelevantDiary(
  entries: string[],
  { queryVec, vectorsByKey, olderEntries }: DiaryRetrieval,
): string[] {
  const total = DIARY_RECENT_KEEP + olderEntries;
  if (entries.length <= total) return entries;
  const recentStart = entries.length - DIARY_RECENT_KEEP;
  const recent = entries.slice(recentStart);

  const older = queryVec
    ? entries
      .slice(0, recentStart)
      .map((text, i) => ({ text, i, vec: vectorsByKey.get(vectorKey(text)) }))
      .filter((c): c is { text: string; i: number; vec: Float32Array } => !!c.vec)
      .map((c) => ({ ...c, sim: cosineSimilarity(queryVec, c.vec) }))
      .sort((a, b) => b.sim - a.sim)
    : [];
  if (older.length === 0) return entries.slice(-total);

  const includedVecs = recent
    .map((e) => vectorsByKey.get(vectorKey(e)))
    .filter((v): v is Float32Array => !!v);
  const picked: typeof older = [];
  for (const c of older) {
    if (picked.length >= olderEntries) break;
    if (includedVecs.some((v) => cosineSimilarity(c.vec, v) >= DIARY_DUP_THRESHOLD)) continue;
    picked.push(c);
    includedVecs.push(c.vec);
  }
  return [...picked.sort((a, b) => a.i - b.i).map((p) => p.text), ...recent];
}
