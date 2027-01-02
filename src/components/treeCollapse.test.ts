import { describe, expect, it } from 'vitest';
import { drawsSame, forgetReveal, type TreeKeyState } from './treeCollapse';

const manual: TreeKeyState = { mode: 'manual', collapsed: new Set(['g']), revealed: 'a' };
const fitted: TreeKeyState = { mode: 'auto', closed: new Set(['g']), held: new Set<string>(), stamp: null, revealed: 'a' };

describe('drawsSame', () => {
  it.each<[string, TreeKeyState]>([
    ['the author folded', manual],
    ['the fit folds', fitted],
  ])('passes over a newly recorded reveal where %s', (_, held) => {
    expect(drawsSame(held, { ...held, revealed: 'b' })).toBe(true);
  });

  // A navigation forgets the reveal, so the tree can open the folded group again.
  it('sends a forgotten reveal to the tree', () => {
    expect(drawsSame(manual, forgetReveal(manual))).toBe(false);
  });

  it('sends a changed fold to the tree', () => {
    expect(drawsSame(manual, { ...manual, collapsed: new Set() })).toBe(false);
  });
});
