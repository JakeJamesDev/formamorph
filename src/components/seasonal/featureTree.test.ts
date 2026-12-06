import { describe, expect, it } from 'vitest';
import { bulbsAlong, featureTree, garlandString, woundString } from './featureTree';

describe('featureTree', () => {
  it('stands on the bottom edge near the left side, and shrinks with a smaller window', () => {
    const full = featureTree({ width: 1440, height: 900 });
    const phone = featureTree({ width: 375, height: 812 });
    expect(full.base).toBe(900);
    expect(phone.base).toBe(812);
    expect(full.cx - full.w / 2).toBeGreaterThan(0);
    expect(full.cx).toBeLessThan(1440 / 4);
    expect(phone.h).toBeLessThan(full.h);
    expect(phone.cx - phone.w / 2).toBeGreaterThan(0);
  });
});

describe('woundString', () => {
  it('winds down the tree from its top, crossing from side to side', () => {
    const fir = featureTree({ width: 1440, height: 900 });
    const line = woundString(fir);
    const ys = line.map(([, y]) => y);
    expect(ys[0]).toBeLessThan(ys[ys.length - 1]);
    expect(ys[0]).toBeGreaterThanOrEqual(fir.base - fir.h);
    const sides = line.map(([x]) => Math.sign(x - fir.cx)).filter(Boolean);
    const crossings = sides.filter((side, i) => i > 0 && side !== sides[i - 1]).length;
    expect(crossings).toBeGreaterThanOrEqual(4);
  });
});

describe('garlandString', () => {
  it('spans the width and droops no more than its droop below the top edge', () => {
    const line = garlandString(1440, 5);
    expect(line[0]).toEqual([0, 0]);
    expect(line[line.length - 1][0]).toBeCloseTo(1440);
    for (const [, y] of line) {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(5);
    }
  });
});

describe('bulbsAlong', () => {
  it('places bulbs one spacing apart along a straight line, starting half a spacing in', () => {
    expect(bulbsAlong([[0, 0], [50, 0], [100, 0]], 20)).toEqual([[10, 0], [30, 0], [50, 0], [70, 0], [90, 0]]);
  });
});
