export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
/** How far `t` is from `a` to `b`, held at 0 and 1 outside them. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const smooth = (u: number) => u * u * (3 - 2 * u);
export const easeIn = (u: number) => u ** 3;
export const easeOut = (u: number) => 1 - (1 - u) ** 3;

/** Reads a line drawn through `points`, held flat past both ends. */
export function along(t: number, points: readonly (readonly [number, number])[]): number {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    if (t <= x1) return lerp(y0, y1, (t - x0) / (x1 - x0));
  }
  return points[points.length - 1][1];
}
