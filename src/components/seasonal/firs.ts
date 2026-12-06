/** A fir silhouette: trunk foot at (`cx`, `base`), `h` tall, `w` across its widest tier. */
export interface Fir {
  cx: number;
  base: number;
  h: number;
  w: number;
}

const TIERS = 5;
/** Share of the height the branches cover; the trunk shows below them. */
const CROWN = 0.93;

/** A seeded generator in [0, 1), so a row looks the same on every visit. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The SVG path of a tiered fir: each tier's tip juts out past the notch above it. */
export function firPath(f: Fir): string {
  const step = (f.h * CROWN) / TIERS;
  const top = f.base - f.h;
  const half = f.w / 2;
  const trunk = f.w * 0.05;
  const crownFoot = top + f.h * CROWN;
  const left: [number, number][] = [];
  for (let i = 1; i <= TIERS; i++) {
    const tipY = top + step * i;
    const reach = half * (0.25 + (0.75 * i) / TIERS);
    left.push([f.cx - reach, tipY]);
    if (i < TIERS) left.push([f.cx - reach * 0.5, tipY - step * 0.12]);
  }
  const right = left.map(([x, y]): [number, number] => [2 * f.cx - x, y]).reverse();
  const points: [number, number][] = [
    [f.cx, top], ...left,
    [f.cx - trunk, crownFoot], [f.cx - trunk, f.base], [f.cx + trunk, f.base], [f.cx + trunk, crownFoot],
    ...right,
  ];
  return `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`;
}

/**
 * One row of firs standing on `base` across `width`. Height grows from `low` at the center to `high` at
 * either edge, so the middle stays open.
 */
export function firRow({ seed, width, base, spacing, low, high }: {
  seed: number; width: number; base: number; spacing: number; low: number; high: number;
}): Fir[] {
  const random = seeded(seed);
  const count = Math.max(3, Math.round(width / spacing));
  const mid = width / 2;
  return Array.from({ length: count }, (_, i) => {
    const cx = ((i + 0.2 + random() * 0.6) / count) * width;
    const edge = (Math.abs(cx - mid) / mid) ** 1.4;
    const h = (low + (high - low) * edge) * (0.8 + 0.35 * random());
    return { cx, base, h, w: h * (0.42 + 0.12 * random()) };
  });
}
