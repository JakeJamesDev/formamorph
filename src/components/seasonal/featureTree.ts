import { TIERS, tierTip, type Fir } from './firs';

/** One point of a light string, in the SVG's pixels. */
export type Point = [x: number, y: number];

/** The window the scene draws at full size; it shrinks with a shorter or narrower one. */
const FULL_SIZE_WINDOW = { height: 900, width: 1100 };
/** The feature tree at full size: trunk center from the left edge, height and width. */
const FULL_SIZE_TREE = { cx: 165, h: 300, w: 190 };
/** The star's tip radius and its gap above the treetop, at full size. */
const FULL_SIZE_STAR = { radius: 15, gap: 4 };

/** The scene's size against its full-size window, at most 1.2. */
export function sceneScale(view: { width: number; height: number }): number {
  return Math.min(1.2, view.height / FULL_SIZE_WINDOW.height, view.width / FULL_SIZE_WINDOW.width);
}

/** The decorated fir in the bottom-left corner, standing on the window's bottom edge. */
export function featureTree(view: { width: number; height: number }): Fir {
  const scale = sceneScale(view);
  return {
    cx: FULL_SIZE_TREE.cx * scale,
    base: view.height,
    h: FULL_SIZE_TREE.h * scale,
    w: FULL_SIZE_TREE.w * scale,
  };
}

/** The star on top of `f`: its center and tip radius. */
export function featureStar(f: Fir, scale: number): { x: number; y: number; radius: number } {
  return { x: f.cx, y: f.base - f.h - FULL_SIZE_STAR.gap * scale, radius: FULL_SIZE_STAR.radius * scale };
}

/** A curve from `a` to `b` that hangs `sag` pixels below their midpoint. */
function swag(a: Point, b: Point, sag: number, steps = 12): Point[] {
  const control: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 2 * sag];
  return Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps;
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * control[0] + t * t * b[0], u * u * a[1] + 2 * u * t * control[1] + t * t * b[1]];
  });
}

/** One string through `stops`, hanging `sag(dx)` between each pair. */
function strand(stops: Point[], sag: (dx: number) => number): Point[] {
  return stops.slice(1).flatMap((b, i) => swag(stops[i], b, sag(Math.abs(b[0] - stops[i][0]))).slice(i ? 1 : 0));
}

/** The string wound down `f` from the top, side to side, one tier at a time. */
export function woundString(f: Fir): Point[] {
  const stops: Point[] = [[f.cx, f.base - f.h * 0.94]];
  for (let tier = 1; tier <= TIERS; tier++) stops.push(tierTip(f, tier, tier % 2 ? -1 : 1, 0.8));
  return strand(stops, (dx) => dx * 0.08);
}

/** The garland across the top edge: one span about every 190 px, each drooping `droop` px. */
export function garlandString(width: number, droop: number): Point[] {
  const spans = Math.max(2, Math.ceil(width / 190));
  const stops = Array.from({ length: spans + 1 }, (_, k): Point => [(width * k) / spans, 0]);
  return strand(stops, () => droop);
}

/** Points every `spacing` px along `line`, starting half a spacing in. */
export function bulbsAlong(line: Point[], spacing: number): Point[] {
  const out: Point[] = [];
  let carry = spacing / 2;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const length = Math.hypot(bx - ax, by - ay);
    for (; carry <= length; carry += spacing) out.push([ax + ((bx - ax) * carry) / length, ay + ((by - ay) * carry) / length]);
    carry -= length;
  }
  return out;
}

/** A five-point star's polygon points around (`cx`, `cy`), `radius` to each tip. */
export function starPoints(cx: number, cy: number, radius: number): string {
  return Array.from({ length: 10 }, (_, k) => {
    const angle = (Math.PI * k) / 5 - Math.PI / 2;
    const r = k % 2 ? radius * 0.42 : radius;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}
