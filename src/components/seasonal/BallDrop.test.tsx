import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BallDrop, ballPath } from './BallDrop';
import { YearSign } from './YearSign';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The menu top bar's bottom edge on a desktop window, read from the live main menu. */
const TOP_BAR_BOTTOM = 56;
const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 812 };

/** The ball's center, read from its group's translate. */
function ballCenter(): [number, number] {
  const group = document.querySelector('[data-season-ball] > g') as SVGGElement;
  const match = /translate\(([\d.]+)px, ([\d.]+)px\)/.exec(group.style.transform);
  return [Number(match?.[1]), Number(match?.[2])];
}

describe('ballPath', () => {
  for (const [name, view] of [['desktop', DESKTOP], ['mobile', MOBILE]] as const) {
    it(`rests the ball below the top bar, above the sign, on ${name}`, () => {
      const { from, to, radius } = ballPath('2026', view);
      expect(from - radius).toBeGreaterThanOrEqual(TOP_BAR_BOTTOM);
      expect(from).toBeLessThan(to);
    });
  }
});

describe('BallDrop', () => {
  for (const [name, view] of [['desktop', DESKTOP], ['mobile', MOBILE]] as const) {
    it(`lands the ball on the top edge of the rendered sign's board on ${name}`, () => {
      vi.stubGlobal('innerWidth', view.width);
      vi.stubGlobal('innerHeight', view.height);
      render(<><YearSign text="2027" motion={false} /><BallDrop text="2027" drop={1} motion={false} /></>);
      const boardTop = Number(document.querySelector('[data-season-board]')?.getAttribute('y'));
      const sphere = document.querySelectorAll('[data-season-ball] > g > circle')[1];
      expect(ballCenter()[1] + Number(sphere.getAttribute('r'))).toBeCloseTo(boardTop, 6);
    });
  }

  it('moves the ball evenly from rest to the sign as the drop goes 0 to 1', () => {
    vi.stubGlobal('innerWidth', DESKTOP.width);
    vi.stubGlobal('innerHeight', DESKTOP.height);
    const { from, to, x } = ballPath('2026', DESKTOP);
    const { rerender } = render(<BallDrop text="2026" drop={0} motion />);
    expect(ballCenter()).toEqual([x, from]);
    rerender(<BallDrop text="30" drop={0.5} motion />);
    expect(ballCenter()[1]).toBeCloseTo((from + to) / 2, 6);
    rerender(<BallDrop text="2027" drop={1} motion />);
    expect(ballCenter()[1]).toBeCloseTo(to, 6);
  });
});
