import { describe, expect, it } from 'vitest';
import { minorMemories, passesFilter } from './memoryFilter';
import trained from './memoryFilterWeights.json';
import { EMBEDDING_MODEL_ID, vectorKey } from './memoryRelevance';
import type { BandTurn } from './turnBanding';
import { decodeVector } from './vectorBase64';

const weights = decodeVector(trained.weights);
/** A vector that scores `score`. */
const scoring = (score: number) => weights.map((w) => w * score);
const passed = (scores: number[]) => passesFilter(scores.map(scoring));

describe('passesFilter', () => {
  it('passes the first eight, whatever they score', () => {
    expect(passed([9, 8, 7, 6, 5, 4, 3, 2])).toEqual(Array(8).fill(true));
  });

  it('passes a later memory that scores in the top 70% so far', () => {
    // The ninth passes at place 7 of 9 or better.
    const first = [9, 8, 7, 6, 5, 4, 3, 2];
    expect(passed([...first, 3.5])[8]).toBe(true);
    expect(passed([...first, 2.5])[8]).toBe(false);
  });

  it('never changes a verdict as the story grows', () => {
    const scores = Array.from({ length: 120 }, (_, i) => Math.sin(i * 12.9898) * 5);
    const all = passed(scores);
    for (const count of [9, 40, 119]) expect(passed(scores.slice(0, count))).toEqual(all.slice(0, count));
    const share = all.filter(Boolean).length / all.length;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.8);
  });
});

describe('minorMemories', () => {
  const turn = (i: number, summary = `Memory ${i}.`): BandTurn => ({ index: i, turnId: `t${i}`, summary }) as BandTurn;
  const turns = Array.from({ length: 12 }, (_, i) => turn(i));
  const vectors = new Map(turns.map((t, i) => [vectorKey(t.summary!), scoring(i === 9 ? -1 : 1)]));

  it('names the turn of a passing moment, and skips turns with no summary', () => {
    expect(minorMemories([turn(90, ' '), ...turns], vectors)).toEqual(new Set(['t9']));
  });

  it('is null while a memory has no vector, or one from a model of another size', () => {
    expect(minorMemories([...turns, turn(12)], vectors)).toBeNull();
    expect(minorMemories(turns, new Map([...vectors, [vectorKey('Memory 3.'), new Float32Array(3)]]))).toBeNull();
  });

  it('has weights from the embedding model in use', () => {
    expect(trained.model).toBe(EMBEDDING_MODEL_ID);
  });
});
