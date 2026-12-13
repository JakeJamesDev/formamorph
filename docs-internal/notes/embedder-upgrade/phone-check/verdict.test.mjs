// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { LIMITS, rankOfRight, summarize } from './verdict.js';

const passing = { name: 'LEAF', loadMs: 10, firstActionMs: 5, actionMs: [5, 4], batchMs: [9], ranks: [1, 12], batchRanks: [1, 13], heapMB: 1 };

describe('rankOfRight', () => {
  it('ranks the best of several right memories', () => {
    expect(rankOfRight([0.9, 0.2, 0.5, 0.7], [1, 2])).toBe(3);
  });

  it('puts every wrong memory with an equal score first', () => {
    expect(rankOfRight([0.5, 0.5, 0.5, 0.5], [0])).toBe(4);
  });

  it('refuses scores that are not numbers', () => {
    expect(() => rankOfRight([NaN, NaN], [0])).toThrow('not made of numbers');
  });
});

describe('summarize', () => {
  it('passes a run on its limits and ignores the call-of-eight share', () => {
    const edge = { ...passing, firstActionMs: LIMITS.actionMs, actionMs: [LIMITS.actionMs], batchMs: [LIMITS.batchMs] };
    expect(summarize(edge)).toMatchObject({ pass: true, top12: 100, top12CallsOfEight: 50 });
  });

  it.each([
    ['first action', { firstActionMs: LIMITS.actionMs + 1 }],
    ['slowest action', { actionMs: [1, LIMITS.actionMs + 1] }],
    ['slowest call of eight', { batchMs: [1, LIMITS.batchMs + 1] }],
    ['top 12 share', { ranks: [1, 13] }],
  ])('fails on the %s alone', (_, change) => {
    const summary = summarize({ ...passing, ...change });
    expect(summary.pass).toBe(false);
    expect(summary.checks.filter((check) => !check.pass)).toHaveLength(1);
  });

  it('fails a model that did not load and keeps its error', () => {
    expect(summarize({ name: 'LEAF', error: 'no file' })).toMatchObject({ pass: false, error: 'no file' });
  });
});
