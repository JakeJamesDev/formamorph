import { describe, expect, it } from 'vitest';
import { sceneScale } from './sceneScale';
import { driftHeight } from './snowDepth';
import { snowSplit } from './snowSplit';

const view = { width: 1440, height: 900 };
const scale = sceneScale(view);

describe('snowSplit', () => {
  it('gives the whole box to the snow when the drift covers it', () => {
    const split = snowSplit({ left: 70, top: 870, width: 80, height: 16 }, view, 1)!;
    expect(split.snow.slice(0, -2).every(([, y]) => y === 0)).toBe(true);
    expect(split.page.every(([, y]) => y === 0)).toBe(true);
  });

  it('cuts both parts along the drift where its edge crosses the box', () => {
    const top = 900 - driftHeight('left', 110, 1, scale) - 8;
    const split = snowSplit({ left: 70, top, width: 80, height: 16 }, view, 1)!;
    const edge = split.snow.slice(0, -2);
    expect(edge.find(([x]) => x === 40)![1]).toBeCloseTo(8, 0);
    expect(split.page.slice(2).reverse()).toEqual(edge);
  });

  it('reads the right drift for a box in the right corner', () => {
    expect(snowSplit({ left: 1330, top: 870, width: 80, height: 16 }, view, 1)).not.toBeNull();
  });

  it('is null above the drift, between the drifts and with no snow behind the box', () => {
    expect(snowSplit({ left: 70, top: 400, width: 80, height: 16 }, view, 1)).toBeNull();
    expect(snowSplit({ left: 680, top: 870, width: 80, height: 16 }, view, 1)).toBeNull();
    expect(snowSplit({ left: 70, top: 840, width: 80, height: 16 }, view, 0)).toBeNull();
  });
});
