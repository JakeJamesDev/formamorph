import type { Connection, GameLocation } from '@/types';
import { CANVAS_NODE_HEIGHT, canvasRects, type CanvasRect } from '@/lib/locationCanvas';
import { effectiveDestinations } from '@/lib/locationGraph';
import { holderOf } from '@/lib/locationTree';

/** Local Map heights in px: tall on mobile, short elsewhere. */
export const LOCAL_MAP_HEIGHT = { desktop: 200, mobile: 340 } as const;
/** The largest zoom: a set that fits never grows past it. */
export const LOCAL_MAP_MAX_ZOOM = 0.9;
/** Clear space between the framed set and the map's edge, in px. */
const FRAME_PAD = 12;
/** A location box's drawn height at the smallest zoom, in px. */
const DESKTOP_BOX_PX = 26;
const MOBILE_BOX_PX = 40;

/** The smallest zoom the Local Map frames at: the one that draws a location box `DESKTOP_BOX_PX` tall, or
 *  `MOBILE_BOX_PX` on mobile. */
export const localMapMinZoom = (mobile: boolean): number =>
  (mobile ? MOBILE_BOX_PX : DESKTOP_BOX_PX) / CANVAS_NODE_HEIGHT;

export interface LocalMapViewport { x: number; y: number; zoom: number }

const union = (rects: CanvasRect[]): CanvasRect => {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  };
};

/** The ids the camera frames around `placeId`: the place and the far ends of its outbound Connections; with
 *  none, its parent and siblings; a top-level place with none, the other top-level places. */
export function framedLocationIds(placeId: string, locations: GameLocation[], connections: Connection[]): string[] {
  const linked = [...effectiveDestinations(placeId, locations, connections)]
    .filter(([, via]) => via.via === 'connection')
    .map(([id]) => id);
  if (linked.length) return [placeId, ...linked];
  const place = locations.find((l) => l.id === placeId);
  if (!place) return [placeId];
  const parent = holderOf(locations, place);
  const siblings = locations.filter((l) => l.id !== placeId && holderOf(locations, l) === parent).map((l) => l.id);
  return parent === null ? [placeId, ...siblings] : [parent, placeId, ...siblings];
}

/**
 * Where the Local Map's camera sits for a place, in three steps: frame the place's set (`framedLocationIds`),
 * zoom to fit it between `minZoom` and `LOCAL_MAP_MAX_ZOOM`, then center an axis that does not fit on the place,
 * kept inside the set's bounds. Null when the place or the view is unknown.
 */
export function frameLocalMap(opts: {
  placeId: string;
  locations: GameLocation[];
  connections: Connection[];
  view: { width: number; height: number };
  minZoom: number;
}): LocalMapViewport | null {
  const { placeId, locations, connections, view, minZoom } = opts;
  const rects = canvasRects(locations);
  const here = rects.get(placeId);
  if (!here || !view.width || !view.height) return null;
  const set = union(framedLocationIds(placeId, locations, connections)
    .map((id) => rects.get(id))
    .filter((r): r is CanvasRect => !!r));
  const fit = Math.min((view.width - FRAME_PAD * 2) / set.width, (view.height - FRAME_PAD * 2) / set.height);
  const zoom = Math.min(LOCAL_MAP_MAX_ZOOM, Math.max(minZoom, fit));
  const axis = (start: number, length: number, room: number, mid: number): number => {
    if (length * zoom + FRAME_PAD * 2 <= room) return room / 2 - (start + length / 2) * zoom;
    const low = room - FRAME_PAD - (start + length) * zoom;
    const high = FRAME_PAD - start * zoom;
    return Math.min(high, Math.max(low, room / 2 - mid * zoom));
  };
  return {
    x: axis(set.x, set.width, view.width, here.x + here.width / 2),
    y: axis(set.y, set.height, view.height, here.y + here.height / 2),
    zoom,
  };
}

/** The range a pan may put the viewport's `x` and `y` in. */
export interface LocalMapPanLimits { minX: number; maxX: number; minY: number; maxY: number }

/**
 * How far a pan may go: the view may reach past the box around every location by half the view on each side.
 * Null when no location has a box or the view is unmeasured.
 */
export function localMapPanLimits(opts: {
  locations: GameLocation[];
  view: { width: number; height: number };
  zoom: number;
}): LocalMapPanLimits | null {
  const { locations, view, zoom } = opts;
  const rects = [...canvasRects(locations).values()];
  if (!rects.length || !view.width || !view.height) return null;
  const box = union(rects);
  return {
    minX: view.width / 2 - (box.x + box.width) * zoom,
    maxX: view.width / 2 - box.x * zoom,
    minY: view.height / 2 - (box.y + box.height) * zoom,
    maxY: view.height / 2 - box.y * zoom,
  };
}

/** The viewport moved by a drag, held inside `limits`. */
export function panLocalMap(from: LocalMapViewport, dx: number, dy: number, limits: LocalMapPanLimits): LocalMapViewport {
  const within = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
  return {
    x: within(from.x + dx, limits.minX, limits.maxX),
    y: within(from.y + dy, limits.minY, limits.maxY),
    zoom: from.zoom,
  };
}
