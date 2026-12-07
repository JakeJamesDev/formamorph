import { describe, expect, it } from 'vitest';
import { SETTLE_MS, driftHeight, crystalCount, driftSize, flakeCount, settledDepth, type DriftSide } from './snowDepth';

const SIDES: DriftSide[] = ['left', 'right'];
const DEPTHS = [0, 1 / 25, 0.5, 18 / 25, 1];

describe('driftHeight', () => {
  it.each(SIDES)('the %s drift is zero at and past its width', (side) => {
    for (const depth of DEPTHS) {
      const { width } = driftSize(side, depth);
      expect(driftHeight(side, width, depth)).toBe(0);
      expect(driftHeight(side, width + 1, depth)).toBe(0);
      expect(driftHeight(side, width * 3, depth)).toBe(0);
    }
  });

  it.each(SIDES)('the %s drift is highest at the screen edge and never rises with distance', (side) => {
    for (const depth of DEPTHS) {
      const { width, height } = driftSize(side, depth);
      expect(driftHeight(side, 0, depth)).toBe(height);
      let previous = Infinity;
      for (let d = 0; d <= width + 4; d += 0.5) {
        const h = driftHeight(side, d, depth);
        expect(h).toBeLessThanOrEqual(previous);
        expect(h).toBeLessThanOrEqual(height);
        previous = h;
      }
    }
  });

  it('is deeper on December 25 than on December 5 at every distance inside the drift', () => {
    for (const side of SIDES) {
      const early = driftSize(side, 5 / 25);
      for (let d = 0; d < early.width; d += 10) expect(driftHeight(side, d, 1)).toBeGreaterThan(driftHeight(side, d, 5 / 25));
    }
  });

  it('shrinks with the window scale', () => {
    const { width } = driftSize('left', 1);
    expect(driftHeight('left', 0, 1, 0.5)).toBe(driftSize('left', 1).height / 2);
    expect(driftHeight('left', width / 2, 1, 0.5)).toBe(0);
  });
});

describe('settledDepth', () => {
  it('starts a session with motion at 55% of the day and reaches it after a minute', () => {
    expect(settledDepth(0.8, 0, true)).toBeCloseTo(0.44);
    expect(settledDepth(0.8, SETTLE_MS / 2, true)).toBeCloseTo(0.8 * 0.775);
    expect(settledDepth(0.8, SETTLE_MS, true)).toBe(0.8);
    expect(settledDepth(0.8, SETTLE_MS * 10, true)).toBe(0.8);
  });

  it('gives the still scene the full depth at once', () => {
    expect(settledDepth(0.8, 0, false)).toBe(0.8);
  });
});

describe('flakeCount', () => {
  it('gives 90 flakes on desktop and fewer on a narrow screen', () => {
    expect(flakeCount(1440)).toBe(90);
    expect(flakeCount(375)).toBeLessThan(40);
    expect(flakeCount(375)).toBeGreaterThan(0);
  });
});

describe('crystalCount', () => {
  it('gives 5 crystals at the full flake count, fewer on a narrow screen, and never fewer than 2', () => {
    expect(crystalCount(1440)).toBe(5);
    expect(crystalCount(900)).toBeLessThan(5);
    expect(crystalCount(900)).toBeGreaterThanOrEqual(2);
    expect(crystalCount(375)).toBe(2);
    expect(crystalCount(0)).toBe(2);
  });
});
