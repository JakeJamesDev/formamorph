import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clampShare, highestRelevant, memoryKeepOrder, splitLimit, type EntryKind } from './entrySplit';

const counts = (kind: EntryKind, limit: number, share: number) => {
  const { newest, relevant } = splitLimit(kind, limit, share);
  return [newest, relevant];
};

describe('the split of a diary limit', () => {
  it('keeps its balance through other limits and comes back', () => {
    const share = 2 / highestRelevant('diaryEntries', 5);
    expect([5, 10, 5].map((limit) => counts('diaryEntries', limit, share))).toEqual([[3, 2], [6, 4], [3, 2]]);
  });

  it.each([2, 5, 10, 37])('has each end at a limit of %i, with the newest entry always in', (limit) => {
    expect(counts('diaryEntries', limit, 0)).toEqual([limit, 0]);
    expect(counts('diaryEntries', limit, 1)).toEqual([1, limit - 1]);
  });

  it('gives a limit of 1 to the newest entry', () => {
    expect(highestRelevant('diaryEntries', 1)).toBe(0);
    expect(counts('diaryEntries', 1, 1)).toEqual([1, 0]);
  });
});

describe('the split of a memory limit', () => {
  it('leaves the opening memory out of the newest count, and always sends the newest two', () => {
    expect(counts('memories', 12, 0)).toEqual([11, 0]);
    expect(counts('memories', 12, 1)).toEqual([2, 9]);
  });

  it('gives a limit of 3 to the opening and the newest two', () => {
    expect(highestRelevant('memories', 3)).toBe(0);
    expect(counts('memories', 3, 1)).toEqual([2, 0]);
  });
});

it('gives an exact half to the newest, also where the share is not an exact number', () => {
  expect(splitLimit('diaryEntries', 10, 0.5).relevant).toBe(4); // 4.5
  expect(splitLimit('diaryEntries', 22, 9 / 14).relevant).toBe(13); // 13.5, or 13.500000000000002 as a number
});

it('gives each step of the slider its own count, at every limit', () => {
  for (const kind of ['memories', 'diaryEntries'] as const) {
    for (let limit = 4; limit <= 60; limit++) {
      const highest = highestRelevant(kind, limit);
      for (let step = 0; step <= highest; step++) {
        expect(splitLimit(kind, limit, step / highest).relevant, `${kind} ${limit}`).toBe(step);
      }
    }
  }
});

it('puts a stored share outside its range at the nearest end', () => {
  expect([7, -1, 0.5].map(clampShare)).toEqual([1, 0, 0.5]);
});

describe('the order in which memories are kept', () => {
  const stories = fc.record({
    // Few distinct scores, so ties are common.
    scores: fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 30 }),
    share: fc.oneof(fc.constantFrom(0, 0.5, 1), fc.double({ min: 0, max: 1, noNaN: true })),
  });

  it('gives each total its own split of the newest and the most relevant, inside the next larger total', () => {
    fc.assert(fc.property(stories, ({ scores, share }) => {
      const count = scores.length;
      const order = memoryKeepOrder(count, share, (i) => scores[i]);
      expect([...order].sort((a, b) => a - b)).toEqual(scores.map((_, i) => i));
      for (let total = 3; total <= count; total++) {
        const { newest, relevant } = splitLimit('memories', total, share);
        const kept = new Set(order.slice(0, total));
        expect(kept).toContain(0);
        for (let i = count - newest; i < count; i++) expect(kept).toContain(i);
        const older = scores.map((_, i) => i).slice(1, count - newest);
        const chosen = older.filter((i) => kept.has(i));
        expect(chosen).toHaveLength(relevant);
        // Nothing left out beats a chosen one. The newer of two equal scores goes in.
        for (const i of chosen) {
          for (const j of older.filter((other) => !kept.has(other))) expect(scores[i] > scores[j] || (scores[i] === scores[j] && i > j)).toBe(true);
        }
      }
    }));
  });

  it('drops the oldest first below three', () => {
    expect([0, 1, 2, 3].map((count) => memoryKeepOrder(count, 1, () => 0))).toEqual([[], [0], [1, 0], [2, 1, 0]]);
  });

  it('gives every place to the newest without scores', () => {
    expect(memoryKeepOrder(6, 1, null)).toEqual([5, 4, 0, 3, 2, 1]);
  });
});
