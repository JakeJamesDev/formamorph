import { describe, expect, it } from 'vitest';
import { boardFaces, foldSheet, lifts, type Quad, type Vec3 } from './fold';
import { SPREADS } from './spreads';

const THICK = [0.022, 0.0015, 0.0015, 0.022];
const away = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far a point is above a flat piece. */
const above = ({ at: [corner], normal }: Quad, p: Vec3) => normal.reduce((sum, n, i) => sum + n * (p[i] - corner[i]), 0);

/** The sea between its two pages, with the left one and the right one turned this far. */
const openSea = (left: number, right: number) => {
  const angles = [Math.PI, left, right, 0], lift = lifts(angles, THICK), side = (i: number) => ({ angle: angles[i], lift: lift[i], thick: THICK[i] });
  const [, leftPage] = boardFaces(left, lift[1], THICK[1]), [rightPage] = boardFaces(right, lift[2], THICK[2]);
  return { leftPage, rightPage, halves: SPREADS.sea.map((sheet) => ({ sheet, pair: foldSheet(sheet, side(1), side(2), 0) })) };
};
const OPENINGS = [[Math.PI, 0], [Math.PI, 1], [Math.PI, 2.6], [2, 0], [0.4, 0]] as const;

describe('a pop-up sheet', () => {
  it.each(OPENINGS)('stays glued to both pages, turned to %f and %f', (left, right) => {
    const { leftPage, rightPage, halves } = openSea(left, right);
    for (const { pair } of halves) {
      // The outer foot of each half lies on its page.
      expect(above(leftPage, pair[0].at[0])).toBeCloseTo(0.001, 4);
      expect(above(rightPage, pair[1].at[1])).toBeCloseTo(0.001, 4);
    }
  });

  it.each(OPENINGS)('keeps its size and does not tear at the fold, turned to %f and %f', (left, right) => {
    for (const { sheet, pair: [a, b] } of openSea(left, right).halves) {
      expect(away(a.at[1], b.at[0])).toBeLessThan(1e-9);
      expect(away(a.at[3], b.at[2])).toBeLessThan(1e-9);
      for (const { at } of [a, b]) {
        // The pages' thickness moves a foot by a few thousandths.
        expect(Math.abs(away(at[0], at[1]) - sheet.w)).toBeLessThan(0.02);
        expect(away(at[0], at[2])).toBeCloseTo(sheet.h, 6);
      }
    }
  });

  it('stands up when the pages are open, and lies flat when they close', () => {
    const heights = (left: number, right: number) => {
      const { rightPage, halves } = openSea(left, right);
      return halves.map(({ sheet, pair }) => above(rightPage, pair[1].at[3]) / sheet.h);
    };
    for (const height of heights(Math.PI, 0)) expect(height).toBeGreaterThan(0.95);
    for (const height of heights(0.03, 0)) expect(height).toBeLessThan(0.05);
  });
});
