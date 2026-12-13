import type { BandTurn } from './turnBanding';
import { contentHash } from './contentHash';
import modelPin from './embeddingModelPin.json';

/**
 * Pure scoring core of semantic memory: ranks digest-band memories by relevance to the current action
 * so budget trimming can drop the least relevant instead of the oldest. Kept free of worker/IndexedDB
 * imports so the math is unit-testable; embedder.ts makes the vectors and embeddingCache keeps them.
 */

/** The embedding model every cached vector must come from: our copy of LEAF (`MongoDB/mdbr-leaf-mt`). It is
 *  part of each cache key, so another model's vectors never match. Changed files need a new id. Another model
 *  also needs RELEVANCE_BASE and every similarity cutoff (the `_THRESHOLD` and `_FLOOR` constants) measured again. */
export const EMBEDDING_MODEL_ID = modelPin.repo;

/** Part of every similarity the model gives, also between unrelated texts. Only what is over it counts as a match, so
 *  the age discount cannot outweigh one. It belongs to the model: measure it again when the id above changes
 *  (from the score ranges of the 264 actions in semantic-oblique-cases.json). */
export const RELEVANCE_BASE = 0.39;

/** The bound a caller that must not hang passes to `embedTexts`; normal inference takes milliseconds. */
export const EMBED_BOUND_MS = 2000;

/** The bound for a backfill batch, which embeds several texts and may run on a slow device. */
export const EMBED_BATCH_BOUND_MS = 10_000;

/** The bound for a character rewrite's whole use of the model: the open, the missing memories and the query. */
export const REWRITE_EMBED_BOUND_MS = 10_000;

/** Turns of age at which a memory's relevance halves. Deliberately a constant: half-life tuning needs
 *  probe evidence, not a player knob. */
export const RELEVANCE_HALF_LIFE_TURNS = 40;

/** Cache key for one digest's vector under the current model. */
export function vectorKey(digestText: string): string {
  return `${EMBEDDING_MODEL_ID}:${contentHash(digestText)}`;
}

/** Dot product of two same-length vectors. Embeddings arrive L2-normalized from the worker, so this IS
 *  cosine similarity; mismatched lengths (a model swap that dodged the key check) score 0. */
export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

/** Similarity above the base, discounted by age: halves every RELEVANCE_HALF_LIFE_TURNS so an old near-match
 *  can still outrank a recent non-match, but ties break toward recent. Never negative, because age, importance
 *  and the sticky bonus multiply the score, and a negative one would turn each of them around. */
export function relevanceScore(cos: number, ageTurns: number): number {
  return Math.max(0, cos - RELEVANCE_BASE) * Math.pow(0.5, Math.max(0, ageTurns) / RELEVANCE_HALF_LIFE_TURNS);
}

/** Score every digest-carrying turn against the current-action vector, keyed by turnId. Age is the
 *  turn's distance (in digest-carrying turns) from the newest one. Returns null when any digest lacks
 *  a cached vector or a turnId — all-or-nothing, so every consuming stage either ranks the identical
 *  set or falls back to oldest-first together. */
export function buildRelevanceScores(
  turns: BandTurn[],
  queryVec: Float32Array,
  vectorsByKey: Map<string, Float32Array>,
): Map<string, number> | null {
  const withDigest = turns.filter((t) => t.summary && t.summary.trim());
  const scores = new Map<string, number>();
  for (let i = 0; i < withDigest.length; i++) {
    const t = withDigest[i];
    if (!t.turnId) return null;
    const vec = vectorsByKey.get(vectorKey(t.summary!.trim()));
    if (!vec) return null;
    const age = withDigest.length - 1 - i;
    scores.set(t.turnId, relevanceScore(cosineSimilarity(queryVec, vec), age));
  }
  return scores;
}
