import type { Vec3 } from './fold';

/** Column by column, as WebGL takes it. */
export type Matrix = Float32Array;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (v: Vec3): Vec3 => { const size = Math.hypot(...v); return [v[0] / size, v[1] / size, v[2] / size]; };

/** Each world axis as the eye sees it: right, up and toward the eye. */
function axes(eye: Vec3, target: Vec3) {
  const back = unit(minus(eye, target)), right = unit(cross([0, 1, 0], back)), up = cross(back, right);
  return [right, up, back].map((axis) => [...axis, -dot(axis, eye)]);
}

const HALF_VIEW = Math.PI / 12, NEAR = 0.1, FAR = 40;
/** How much of the world the view shows from one unit away, from the middle to the top. */
export const VIEW_SLOPE = Math.tan(HALF_VIEW);

/** A camera at `eye` that looks at `target`. */
export function viewFrom(eye: Vec3, target: Vec3, aspect: number): Matrix {
  const [right, up, back] = axes(eye, target), sx = 1 / (VIEW_SLOPE * aspect), sy = 1 / VIEW_SLOPE;
  const sz = -(FAR + NEAR) / (FAR - NEAR), tz = (-2 * FAR * NEAR) / (FAR - NEAR);
  return new Float32Array([0, 1, 2, 3].flatMap((i) => [right[i] * sx, up[i] * sy, back[i] * sz + (i === 3 ? tz : 0), -back[i]]));
}

/** A light at `eye` whose parallel beams cover `reach` to each side of `target`. */
export function beamFrom(eye: Vec3, target: Vec3, reach: number, near: number, far: number): Matrix {
  const [right, up, back] = axes(eye, target);
  return new Float32Array([0, 1, 2, 3].flatMap((i) => [right[i] / reach, up[i] / reach, (back[i] * -2) / (far - near) - (i === 3 ? (far + near) / (far - near) : 0), i === 3 ? 1 : 0]));
}

/** Where a point lands on the screen: -1 to 1 from left to right and from bottom to top. */
export function project(view: Matrix, [x, y, z]: Vec3): [number, number] {
  const row = (i: number) => view[i] * x + view[i + 4] * y + view[i + 8] * z + view[i + 12];
  return [row(0) / row(3), row(1) / row(3)];
}
