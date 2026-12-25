import { lerp } from '../easing';
import { PAGE_DEPTH, PAGE_WIDTH, type Sheet } from './spreads';

export type Vec3 = [number, number, number];
/** A flat piece in the world: near and far foot, then near and far top. It faces the side its corners turn left on. */
export interface Quad { at: [Vec3, Vec3, Vec3, Vec3]; normal: Vec3 }

/** A board's faces, in the order `boardFaces` returns them. */
export const BOARD_FACES = ['top', 'bottom', 'outer', 'inner', 'front', 'back'] as const;

/** A sheet is glued just off its page, so the two never fight for the same pixel. */
const GLUE = 0.001;

const turnBy = (angle: number) => {
  const co = Math.cos(angle), si = Math.sin(angle);
  return ([x, y, z]: Vec3): Vec3 => [x * co - y * si, x * si + y * co, z];
};

/** The height of board `i`'s middle in the pile it lies on: 0 on the right, 1 on the left, and between them mid-turn. */
export function lifts(angles: readonly number[], thick: readonly number[]): number[] {
  const pile = (i: number, left: boolean) => thick.reduce((sum, t, n) => sum + ((left ? n < i : n > i) ? t : 0), thick[i] / 2);
  return angles.map((angle, i) => lerp(pile(i, false), pile(i, true), angle / Math.PI) + Math.sin(angle) * 0.004);
}

/** A page or a cover, turned `angle` about the fold. 0 lies on the right, and half a turn lies on the left. */
export function boardFaces(angle: number, lift: number, thick: number): Quad[] {
  const w = PAGE_WIDTH, d = PAGE_DEPTH / 2, h = thick / 2, turn = turnBy(angle);
  const face = (normal: Vec3, ...at: Quad['at']): Quad => ({ normal: turn(normal), at: at.map((corner) => { const [x, y, z] = turn(corner); return [x, y + lift, z]; }) as Quad['at'] });
  return [
    face([0, 1, 0], [0, h, d], [w, h, d], [0, h, -d], [w, h, -d]),
    face([0, -1, 0], [w, -h, d], [0, -h, d], [w, -h, -d], [0, -h, -d]),
    face([1, 0, 0], [w, -h, d], [w, -h, -d], [w, h, d], [w, h, -d]),
    face([-1, 0, 0], [0, -h, -d], [0, -h, d], [0, h, -d], [0, h, d]),
    face([0, 0, 1], [0, -h, d], [w, -h, d], [0, h, d], [w, h, d]),
    face([0, 0, -1], [w, -h, -d], [0, -h, -d], [w, h, -d], [0, h, -d]),
  ];
}

/** One side of an open spread: its page's angle, height and thickness. */
export interface Side { angle: number; lift: number; thick: number }

/**
 * Folds a sheet between two pages, as real paper folds. Each half is glued to its own page, so the angle between the
 * pages alone sets how far the sheet stands up. `bend` tips it a little more, for the sway after a page lands.
 *
 * Returns the left half, then the right half.
 */
export function foldSheet({ z, lean, w, h }: Pick<Sheet, 'z' | 'lean' | 'w' | 'h'>, left: Side, right: Side, bend: number): [Quad, Quad] {
  const open = (left.angle - right.angle) / 2, middle = (left.angle + right.angle) / 2 - Math.PI / 2;
  // The math runs in a frame that keeps the fold's middle upright. `flat` is how far each page rises above level there.
  const flat = Math.max(0, Math.PI / 2 - open), beta = (lean * Math.PI) / 180, across = Math.sin(beta), along = Math.cos(beta);
  const world = turnBy(middle), local = turnBy(-middle);
  const seat = ({ angle, lift, thick }: Side, side: number) => local([side * -Math.sin(angle) * (thick / 2 + GLUE), side * Math.cos(angle) * (thick / 2 + GLUE) + lift, 0]);
  const seats = [seat(left, -1), seat(right, 1)], fold: Vec3 = [(seats[0][0] + seats[1][0]) / 2, (seats[0][1] + seats[1][1]) / 2, 0];

  // The fold line itself: up and back from the page.
  const length = Math.hypot(along, across * Math.sin(flat)) || 1, up = along / length, back = -(across * Math.sin(flat)) / length;
  const rise = up * Math.cos(bend) - back * Math.sin(bend), out = back * Math.cos(bend) + up * Math.sin(bend);

  const half = (side: number, at: Vec3): Quad => {
    const foot: Vec3 = [side * across * Math.cos(flat), across * Math.sin(flat), along];
    const corner = (reach: number, height: number): Vec3 => {
      const from = reach ? at : fold;
      return world([foot[0] * reach + from[0], foot[1] * reach + rise * height + from[1], foot[2] * reach + out * height + z]);
    };
    const [near, far] = side < 0 ? [w, 0] : [0, w];
    const n: Vec3 = [side * (foot[1] * out - foot[2] * rise), side * -foot[0] * out, side * foot[0] * rise], size = Math.hypot(...n);
    return { at: [corner(near, 0), corner(far, 0), corner(near, h), corner(far, h)], normal: world([n[0] / size, n[1] / size, n[2] / size]) };
  };
  return [half(-1, seats[0]), half(1, seats[1])];
}
