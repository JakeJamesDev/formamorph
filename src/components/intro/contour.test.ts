import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContourGrid } from './contour';

type Point = [number, number];
/** The loops drawn by the last outline, as the points their curves pass through. */
let loops: Point[][] = [];

beforeEach(() => {
  loops = [];
  vi.stubGlobal('Path2D', class {
    moveTo(x: number, y: number) { loops.push([[x, y]]); }
    quadraticCurveTo(_cx: number, _cy: number, x: number, y: number) { loops[loops.length - 1].push([x, y]); }
    closePath() {}
  });
});
afterEach(() => vi.unstubAllGlobals());

const grid = new ContourGrid([100, 60], 5);
const outline = (distance: (x: number, y: number) => number) =>
  grid.outline(Float32Array.from({ length: grid.size }, (_, i) => distance(grid.left + (i % grid.wide) * grid.step, grid.top + Math.floor(i / grid.wide) * grid.step)));
const circle = (cx: number, cy: number, r: number) => (x: number, y: number) => Math.hypot(x - cx, y - cy) - r;
/** Above 0 when the loop turns clockwise on the screen. */
const area = (loop: Point[]) => loop.reduce((sum, [x, y], i) => { const [nx, ny] = loop[(i + 1) % loop.length]; return sum + (x * ny - nx * y) / 2; }, 0);

describe('the outline of a field', () => {
  it('follows a circle far more closely than the grid is wide, and closes', () => {
    outline(circle(7, -4, 30));
    expect(loops).toHaveLength(1);
    const [loop] = loops;
    for (const [x, y] of loop) expect(Math.abs(circle(7, -4, 30)(x, y))).toBeLessThan(0.5);
    expect(loop[loop.length - 1]).toEqual(loop[0]);
  });

  it('gives each separate shape its own loop, turning the same way', () => {
    const left = circle(-50, 0, 20), right = circle(40, 10, 25);
    outline((x, y) => Math.min(left(x, y), right(x, y)));
    expect(loops).toHaveLength(2);
    expect(Math.sign(area(loops[0]))).toBe(Math.sign(area(loops[1])));
  });

  it('turns the other way around a hole, so a fill leaves it open', () => {
    const outer = circle(0, 0, 50), inner = circle(0, 0, 20);
    outline((x, y) => Math.max(outer(x, y), -inner(x, y)));
    expect(loops.map(area).map(Math.sign).toSorted()).toEqual([-1, 1]);
    expect(Math.abs(loops.map(area).reduce((a, b) => a + b))).toBeCloseTo(Math.PI * (50 ** 2 - 20 ** 2), -2);
  });

  it('keeps every loop closed where two shapes meet at a corner', () => {
    outline((x, y) => (Math.abs(x) < 40 && Math.abs(y) < 40 && x * y > 0 ? -1 : 1));
    for (const loop of loops) expect(loop[loop.length - 1]).toEqual(loop[0]);
    expect(Math.abs(loops.map(area).reduce((a, b) => a + b))).toBeGreaterThan(2000);
  });

  it('closes a shape that runs off the page, outside the page', () => {
    outline(() => -1);
    expect(loops).toHaveLength(1);
    const xs = loops[0].map(([x]) => x), ys = loops[0].map(([, y]) => y);
    expect(Math.min(...xs)).toBeLessThan(-100);
    expect(Math.max(...ys)).toBeGreaterThan(60);
  });

  it('draws nothing for an empty field, also after a full one', () => {
    outline(() => -1);
    loops = [];
    outline(() => 1);
    expect(loops).toHaveLength(0);
  });
});
