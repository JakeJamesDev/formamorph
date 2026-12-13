import { describe, it, expect } from 'vitest';
import { selectDiary } from './semanticDiary';
import { vectorKey } from './memoryRelevance';

const vec = (...vals: number[]) => new Float32Array(vals);
const vectors = (entries: Array<[string, Float32Array]>) =>
  new Map(entries.map(([text, v]) => [vectorKey(text), v] as const));
const query = vec(1, 0, 0, 0);
const NONE = new Map<string, Float32Array>();
const select = (entries: string[], vectorsByKey: Map<string, Float32Array>, count = 2, queryVec: Float32Array | null = query, newest = 3) =>
  selectDiary(entries, { newest, relevant: { queryVec, vectorsByKey, count } });

describe('selectDiary', () => {
  it.each([1, 2, 5])('returns a diary of three plus %i entries whole', (older) => {
    const entries = Array.from({ length: 3 + older }, (_, i) => `entry ${i}`);
    // A vector on one entry would otherwise drop the rest.
    expect(select(entries, vectors([['entry 0', vec(1, 0, 0, 0)]]), older)).toEqual(entries);
  });

  it('keeps the newest three and adds the closest older entries in story order', () => {
    const entries = ['second', 'far', 'closest', 'r1', 'r2', 'r3'];
    const v = vectors([
      ['second', vec(0.6, 0.8, 0, 0)],
      ['far', vec(0.1, 0, 0, 0.99)],
      ['closest', vec(0.7, 0, 0.71, 0)],
    ]);
    expect(select(entries, v)).toEqual(['second', 'closest', 'r1', 'r2', 'r3']);
  });

  it('adds as many older entries as it is asked for', () => {
    const entries = ['a', 'b', 'c', 'd', 'r1', 'r2', 'r3'];
    const v = vectors([
      ['a', vec(0.4, 0.92, 0, 0)], ['b', vec(0.3, 0, 0.95, 0)], ['c', vec(0.2, 0, 0, 0.98)], ['d', vec(0.1, -0.99, 0, 0)],
    ]);
    expect(select(entries, v, 1)).toEqual(['a', 'r1', 'r2', 'r3']);
    expect(select(entries, v, 3)).toEqual(['a', 'b', 'c', 'r1', 'r2', 'r3']);
  });

  it('adds an older entry however low it scores', () => {
    const entries = ['opposite', 'unrelated', 'pad', 'r1', 'r2', 'r3'];
    const v = vectors([['opposite', vec(-0.5, 0.87, 0, 0)], ['unrelated', vec(0, 0, 1, 0)]]);
    expect(select(entries, v)).toEqual(['opposite', 'unrelated', 'r1', 'r2', 'r3']);
  });

  it('skips a near-duplicate of a recent entry, and the next closest takes its place', () => {
    const entries = ['distrust-old', 'distinct', 'next', 'distrust-recent', 'r2', 'r3'];
    const v = vectors([
      ['distrust-old', vec(0.9, 0.43, 0, 0)],
      ['distinct', vec(0.6, -0.8, 0, 0)],
      ['next', vec(0.1, 0, 0, 0.99)],
      ['distrust-recent', vec(0.9, 0.44, 0, 0)],
    ]);
    expect(select(entries, v)).toEqual(['distinct', 'next', 'distrust-recent', 'r2', 'r3']);
  });

  it('keeps an entry that shares its subject with a recent one but is no near-duplicate', () => {
    const entries = ['same-subject', 'far', 'x', 'recent', 'r2', 'r3'];
    const v = vectors([['same-subject', vec(0.9, 0.436, 0, 0)], ['far', vec(0.1, 0, 0, 0.99)], ['recent', vec(0.9, -0.1, 0.424, 0)]]); // ~0.77 alike
    expect(select(entries, v, 1)).toEqual(['same-subject', 'recent', 'r2', 'r3']);
  });

  it('skips a near-duplicate of an entry it already added, and the next closest takes its place', () => {
    const entries = ['twin-a', 'twin-b', 'next', 'r1', 'r2', 'r3'];
    const v = vectors([
      ['twin-a', vec(0.9, 0.43, 0, 0)], ['twin-b', vec(0.89, 0.45, 0, 0)], ['next', vec(0.1, 0, 0.99, 0)],
    ]);
    expect(select(entries, v)).toEqual(['twin-a', 'next', 'r1', 'r2', 'r3']);
  });

  it('passes over an older entry with no vector', () => {
    const entries = ['unembedded', 'ready', 'x', 'r1', 'r2', 'r3'];
    const v = vectors([['ready', vec(0.9, 0, 0.44, 0)], ['x', vec(0, 1, 0, 0)]]);
    expect(select(entries, v)).toEqual(['ready', 'x', 'r1', 'r2', 'r3']);
  });

  it('fills the same total with the newest entries when nothing can be ranked', () => {
    const entries = ['a', 'b', 'c', 'd', 'e', 'r1', 'r2', 'r3'];
    const newest = ['c', 'd', 'e', 'r1', 'r2', 'r3'];
    expect(select(entries, NONE, 3)).toEqual(newest);
    expect(select(entries, vectors([['r1', vec(1, 0, 0, 0)]]), 3)).toEqual(newest);
    expect(select(entries, vectors([['a', vec(1, 0, 0, 0)]]), 3, null)).toEqual(newest);
  });

  it('keeps as many of the newest entries as it is asked for, whatever the relevant count', () => {
    const entries = ['a', 'b', 'c', 'd', 'e'];
    const v = vectors([['a', vec(0.9, 0.43, 0, 0)], ['b', vec(0.1, 0, 0.99, 0)], ['c', vec(0.2, 0, 0, 0.98)]]);
    expect(select(entries, v, 1, query, 1)).toEqual(['a', 'e']);
    expect(select(entries, v, 1, query, 2)).toEqual(['a', 'd', 'e']);
    expect(select(entries, v, 2, query, 2)).toEqual(['a', 'c', 'd', 'e']);
  });

  it('adds no older entry at a count of 0, or with Semantic Memory off', () => {
    const entries = ['close', 'x', 'r1', 'r2', 'r3'];
    expect(select(entries, vectors([['close', vec(1, 0, 0, 0)]]), 0)).toEqual(['r1', 'r2', 'r3']);
    expect(selectDiary(entries, { newest: 3, relevant: null })).toEqual(['r1', 'r2', 'r3']);
  });

  it('returns the whole diary with no limit on the newest entries', () => {
    const entries = Array.from({ length: 40 }, (_, i) => `entry ${i}`);
    expect(selectDiary(entries, { newest: Infinity, relevant: null })).toEqual(entries);
    expect(select(entries, vectors([['entry 0', vec(1, 0, 0, 0)]]), 2, query, Infinity)).toEqual(entries);
  });
});
