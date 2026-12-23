import type { BandTurn } from './turnBanding';
import { vectorKey } from './memoryRelevance';
import { decodeVector } from './vectorBase64';
import trained from './memoryFilterWeights.json';

/**
 * The memory filter: finds the passing moments of a story, which Limit Memories leaves out before it fills its
 * places. A linear score on each memory's own vector, trained by `memory-filter-train.cli.ts` to agree with
 * a model that read whole stories and chose what to keep.
 */

/** The share of a story's memories that pass. A fixed score does not carry from one story to another. */
export const MEMORY_FILTER_SHARE = 0.7;
/** The first memories of a story always pass: there is too little to compare them with. */
export const MEMORY_FILTER_START = 8;

const weights = decodeVector(trained.weights);

/** Which memories pass, oldest first. Each is compared only with itself and the older ones, so a verdict never
 *  changes as the story grows. */
export function passesFilter(vectors: readonly Float32Array[]): boolean[] {
  const seen: number[] = []; // highest first
  return vectors.map((vector, i) => {
    let score = 0;
    for (let k = 0; k < weights.length; k++) score += weights[k] * vector[k];
    let low = 0;
    let high = seen.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (seen[mid] > score) low = mid + 1;
      else high = mid;
    }
    seen.splice(low, 0, score);
    return i < MEMORY_FILTER_START || low < Math.ceil(MEMORY_FILTER_SHARE * seen.length);
  });
}

/** The turn ids of the passing moments. Null when a memory has no vector yet: a partial story would shift every
 *  verdict after the gap. */
export function minorMemories(turns: readonly BandTurn[], vectorsByKey: ReadonlyMap<string, Float32Array>): Set<string> | null {
  const memories = turns.filter((turn) => turn.summary?.trim());
  const vectors: Float32Array[] = [];
  for (const { summary } of memories) {
    const vector = vectorsByKey.get(vectorKey(summary!.trim()));
    if (vector?.length !== weights.length) return null;
    vectors.push(vector);
  }
  const passes = passesFilter(vectors);
  return new Set(memories.flatMap(({ turnId }, i) => (passes[i] || !turnId ? [] : [turnId])));
}
