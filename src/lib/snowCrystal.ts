/** A six-armed snow crystal's shape: `branch` places its side branches along each arm, `twig` sets their length, both as shares of `r`. */
export interface CrystalShape { r: number; angle: number; branch: number; twig: number }

/** A falling crystal's shape and its turn rate in radians a second. */
export interface SpinningCrystal extends CrystalShape { spin: number }

/** A random crystal shape, from `rand` in [0, 1). */
export function randomCrystal(rand: () => number): SpinningCrystal {
  return { r: 4.5 + rand() * 3, spin: (rand() - 0.5) * 0.8, angle: rand() * Math.PI, branch: 0.4 + rand() * 0.15, twig: 0.25 + rand() * 0.15 };
}

/** Adds one crystal's arms and side branches, centered on `x, y`, to the current path. */
export function crystalPath(ctx: CanvasRenderingContext2D, x: number, y: number, c: CrystalShape) {
  for (let arm = 0; arm < 6; arm++) {
    const a = c.angle + (arm * Math.PI) / 3;
    const ax = Math.cos(a);
    const ay = Math.sin(a);
    ctx.moveTo(x, y);
    ctx.lineTo(x + ax * c.r, y + ay * c.r);
    for (const [at, len] of [[c.branch, c.twig], [c.branch + 0.28, c.twig * 0.6]] as const) {
      const bx = x + ax * c.r * at;
      const by = y + ay * c.r * at;
      for (const side of [-1, 1]) {
        const b = a + side * 0.9;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(b) * c.r * len, by + Math.sin(b) * c.r * len);
      }
    }
  }
}
