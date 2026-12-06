import { describe, expect, it } from 'vitest';
import { featureTree } from './featureTree';
import { presentSeats } from './presentSeats';
import { sceneScale } from './sceneScale';
import { SETTLE_MS, driftHeight, driftSize, settledDepth } from './snowDepth';

const VIEWS = [{ width: 1440, height: 900 }, { width: 375, height: 812 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }];
/** The snow on the ground on December 25 as a session with motion starts, and once settled. */
const DEPTHS = { '55%': settledDepth(1, 0, true), '100%': settledDepth(1, SETTLE_MS, true) };

describe('presentSeats', () => {
  it('stands one box left of the trunk and two right of it, each its own size', () => {
    const view = VIEWS[0];
    const { cx } = featureTree(view);
    const boxes = presentSeats(view, 1);
    expect(boxes.filter((b) => b.right < cx)).toHaveLength(1);
    expect(boxes.filter((b) => b.left > cx)).toHaveLength(2);
    const sizes = new Set(boxes.map((b) => `${b.right - b.left}x${b.height}`));
    expect(sizes.size).toBe(3);
  });

  for (const view of VIEWS) {
    for (const [label, depth] of Object.entries(DEPTHS)) {
      it(`seats each box's base below the drift at both its edges, at ${label} settled on ${view.width}×${view.height}`, () => {
        const scale = sceneScale(view);
        const surface = (x: number) => view.height - driftHeight('left', x, depth, scale);
        for (const box of presentSeats(view, depth)) {
          const lowest = Math.max(surface(box.left), surface(box.right));
          // The whole box stands inside the drift, so there is snow to sit in.
          expect(box.right).toBeLessThan(driftSize('left', depth).width * scale);
          // The foot is never below the window's bottom edge, where no snow could cover it.
          expect(box.base).toBeLessThanOrEqual(view.height);
          expect(box.base).toBeGreaterThan(surface(box.left));
          expect(box.base).toBeGreaterThan(surface(box.right));
          // A few pixels, so the box stands in the snow rather than sinking out of sight.
          expect(box.base - lowest).toBeLessThanOrEqual(8);
        }
      });
    }
  }

  it('follows the drift up as the snow settles', () => {
    const view = VIEWS[0];
    const early = presentSeats(view, DEPTHS['55%']);
    const settled = presentSeats(view, DEPTHS['100%']);
    early.forEach((box, i) => expect(settled[i].base).toBeLessThan(box.base));
  });
});
