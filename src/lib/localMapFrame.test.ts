import { describe, expect, it } from 'vitest';
import type { Connection, GameLocation } from '@/types';
import { CANVAS_NODE_HEIGHT, canvasRects } from '@/lib/locationCanvas';
import { frameLocalMap, localMapMinZoom, type LocalMapViewport } from '@/lib/localMapFrame';

const at = (id: string, x: number, y: number, parentId?: string): GameLocation => ({
  id, name: id, canvasPosition: { x, y }, ...(parentId ? { parentId } : {}),
});
const link = (a: string, b: string): Connection => ({ id: `${a}-${b}`, a, b, aToB: {}, bToA: {} });

const VIEW = { width: 400, height: 200 };
const DESKTOP = localMapMinZoom(false);

/** Where a location's box lands on screen under a viewport. */
function onScreen(locations: GameLocation[], id: string, v: LocalMapViewport) {
  const r = canvasRects(locations).get(id)!;
  return { left: r.x * v.zoom + v.x, top: r.y * v.zoom + v.y, right: (r.x + r.width) * v.zoom + v.x, bottom: (r.y + r.height) * v.zoom + v.y };
}
const fullyShown = (locations: GameLocation[], id: string, v: LocalMapViewport) => {
  const s = onScreen(locations, id, v);
  return s.left >= 0 && s.top >= 0 && s.right <= VIEW.width && s.bottom <= VIEW.height;
};
const frame = (locations: GameLocation[], connections: Connection[], placeId: string, minZoom = DESKTOP) => {
  const v = frameLocalMap({ placeId, locations, connections, view: VIEW, minZoom });
  if (!v) throw new Error('no viewport');
  return v;
};

describe('frameLocalMap', () => {
  it('frames the place and its Connections, and not a place no Connection reaches', () => {
    const locations = [at('a', 0, 0), at('b', 200, 0), at('far', 0, 3000)];
    const v = frame(locations, [link('a', 'b')], 'a');
    expect(fullyShown(locations, 'a', v)).toBe(true);
    expect(fullyShown(locations, 'b', v)).toBe(true);
    expect(v.zoom).toBe(0.9); // the far place did not stretch the frame
  });

  it('frames the parent and siblings of a place with no Connections', () => {
    const locations = [at('hall', 0, 0), at('x', 20, 36, 'hall'), at('y', 240, 36, 'hall'), at('elsewhere', 0, 3000)];
    const v = frame(locations, [], 'x');
    expect(fullyShown(locations, 'hall', v)).toBe(true);
    expect(fullyShown(locations, 'y', v)).toBe(true);
    expect(fullyShown(locations, 'elsewhere', v)).toBe(false);
  });

  it('frames the other top-level places for a top-level place with no Connections', () => {
    const locations = [at('t1', 0, 0), at('t2', 220, 0), at('t3', 440, 0), at('inside', 20, 36, 't3')];
    const v = frame(locations, [], 't1');
    for (const id of ['t1', 't2', 't3']) expect(fullyShown(locations, id, v)).toBe(true);
  });

  it('centers a set that fits, at the largest zoom', () => {
    const locations = [at('a', 0, 0), at('b', 200, 100)];
    const v = frame(locations, [link('a', 'b')], 'a');
    expect(v.zoom).toBe(0.9);
    const a = onScreen(locations, 'a', v);
    const b = onScreen(locations, 'b', v);
    expect(a.left).toBeCloseTo(VIEW.width - b.right, 5);
    expect(a.top).toBeCloseTo(VIEW.height - b.bottom, 5);
  });

  it('centers on the place when far Connections on both sides do not fit, at the smallest zoom', () => {
    const locations = [at('a', 3000, 0), at('b', 0, 0), at('c', 6000, 0)];
    const v = frame(locations, [link('a', 'b'), link('a', 'c')], 'a');
    expect(v.zoom).toBe(DESKTOP);
    const a = onScreen(locations, 'a', v);
    expect((a.left + a.right) / 2).toBeCloseTo(VIEW.width / 2, 5);
    expect(fullyShown(locations, 'b', v)).toBe(false);
    expect(fullyShown(locations, 'c', v)).toBe(false);
  });

  it('clamps the x axis alone at the set\'s edge, leaving y centered', () => {
    const locations = [at('a', 0, 0), at('b', 6000, 0)];
    const v = frame(locations, [link('a', 'b')], 'a');
    const a = onScreen(locations, 'a', v);
    expect(a.left).toBeCloseTo(12, 5); // not centered: nothing lies left of the set
    expect((a.top + a.bottom) / 2).toBeCloseTo(VIEW.height / 2, 5);
  });

  it('clamps the y axis alone at the set\'s edge, leaving x centered', () => {
    const locations = [at('a', 0, 0), at('b', 0, 6000)];
    const v = frame(locations, [link('a', 'b')], 'a');
    const a = onScreen(locations, 'a', v);
    expect(a.top).toBeCloseTo(12, 5);
    expect((a.left + a.right) / 2).toBeCloseTo(VIEW.width / 2, 5);
  });

  it('draws a box 26 px tall at the smallest desktop zoom and 40 px on mobile', () => {
    const locations = [at('a', 0, 0), at('b', 6000, 0)];
    const desktop = frame(locations, [link('a', 'b')], 'a', localMapMinZoom(false));
    const mobile = frame(locations, [link('a', 'b')], 'a', localMapMinZoom(true));
    expect(CANVAS_NODE_HEIGHT * desktop.zoom).toBeCloseTo(26, 5);
    expect(CANVAS_NODE_HEIGHT * mobile.zoom).toBeCloseTo(40, 5);
  });

  it('returns nothing for an unknown place or an unmeasured view', () => {
    const locations = [at('a', 0, 0)];
    expect(frameLocalMap({ placeId: 'nope', locations, connections: [], view: VIEW, minZoom: DESKTOP })).toBeNull();
    expect(frameLocalMap({ placeId: 'a', locations, connections: [], view: { width: 0, height: 0 }, minZoom: DESKTOP })).toBeNull();
  });
});
