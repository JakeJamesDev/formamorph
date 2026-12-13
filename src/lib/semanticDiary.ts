import { vectorKey, cosineSimilarity } from './memoryRelevance';

/**
 * Which of its own diary entries a character reads: the newest ones for continuity, plus the older ones closest
 * to the action ("she remembers the last time you drew a blade"). Pure selection over pre-embedded entry
 * texts; embedding production lives with the caller. An older entry without a cached vector is
 * skipped, and the newest entries never need vectors at all.
 */

/** An older entry at or above this similarity to any already-included entry (a newest one or an
 *  earlier pick) is a near-duplicate and is skipped — a brooding character's five nearly identical
 *  "I still don't trust them" lines must not crowd out the one distinct memory. */
export const DIARY_DUP_THRESHOLD = 0.75;

/** What picking the older entries reads. */
export interface RelevantDiary {
  /** The action's vector. Null when it has none: the model is loading, or the embed timed out. */
  queryVec: Float32Array | null;
  vectorsByKey: Map<string, Float32Array>;
  /** How many older entries to add. */
  count: number;
}

/** How much of its diary each character reads this turn. */
export interface DiarySelection {
  /** How many of the newest entries to keep. Infinity keeps the whole diary. */
  newest: number;
  /** Null while Semantic Memory is off: only the newest entries go in. */
  relevant: RelevantDiary | null;
}

/** The diary entries a character carries into its motivation pass: the `newest` ones, plus the `relevant`
 *  older ones closest to the action, in story order (the diary block promises "oldest first"). With nothing to
 *  rank, the newest entries fill the same total. `entries` must be chronological, as collectCharacterDiary
 *  returns them. */
export function selectDiary(entries: string[], { newest, relevant }: DiarySelection): string[] {
  const total = newest + (relevant?.count ?? 0);
  if (entries.length <= total) return entries;
  if (!relevant?.count) return entries.slice(-newest);
  const { queryVec, vectorsByKey, count } = relevant;
  const recentStart = entries.length - newest;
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
    if (picked.length >= count) break;
    if (includedVecs.some((v) => cosineSimilarity(c.vec, v) >= DIARY_DUP_THRESHOLD)) continue;
    picked.push(c);
    includedVecs.push(c.vec);
  }
  return [...picked.sort((a, b) => a.i - b.i).map((p) => p.text), ...recent];
}
