import { describe, expect, it, vi } from 'vitest';
import { createGateMemo, type GateReach } from './gateMemo';

// The memo never reads a reach, so a tagged stand-in shows which one it returned.
const reachOf = (n: number) => ({ n }) as unknown as GateReach;

describe('the gate memo', () => {
  it('computes once per key, and matches a new key array item by item', () => {
    const memo = createGateMemo();
    const slice = ['a'];
    const compute = vi.fn(() => reachOf(1));
    const first = memo.reach([slice, 'day'], compute);
    expect(memo.reach([slice, 'day'], compute)).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('computes again when one slice is a new object with equal contents', () => {
    const memo = createGateMemo();
    const compute = vi.fn(() => reachOf(1));
    memo.reach([['a'], 'day'], compute);
    memo.reach([['a'], 'day'], compute);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('holds at most its limit, dropping the one read longest ago', () => {
    const memo = createGateMemo(2);
    const keys = [['a'], ['b'], ['c']];
    memo.reach(keys[0], () => reachOf(0));
    memo.reach(keys[1], () => reachOf(1));
    memo.reach(keys[0], () => reachOf(9));
    memo.reach(keys[2], () => reachOf(2));
    expect(memo.size).toBe(2);
    const again = vi.fn(() => reachOf(1));
    memo.reach(keys[0], () => reachOf(9));
    memo.reach(keys[1], again);
    expect(again).toHaveBeenCalledTimes(1);
  });

  it('holds nothing after a clear', () => {
    const memo = createGateMemo();
    memo.reach(['a'], () => reachOf(0));
    memo.clear();
    expect(memo.size).toBe(0);
  });
});
