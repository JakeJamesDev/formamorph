// One-sided bounds for the long-story simulation: a hierarchical bootstrap over script, then checkpoint, then item
// (probe plan section 9). Pure and seeded.
export interface Item { script: string; cluster: string; id: string; value: number }

/** Items of two arms matched by script and id; the difference `a - b`. An item an arm lacks takes no part. */
export function paired(a: Item[], b: Item[]): Item[] {
  const other = new Map(b.map((i) => [`${i.script}|${i.id}`, i]));
  return a.flatMap((i) => { const j = other.get(`${i.script}|${i.id}`); return j ? [{ ...i, value: i.value - j.value }] : []; });
}

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(xs: T[], next: () => number) => xs[Math.floor(next() * xs.length)];

export interface Interval { mean: number; low: number; high: number; n: number }
/** The mean of `items` and its bootstrap quantiles; `tail` is the share left in each tail (0.05 one-sided bounds, 0.025 an interval). */
export function bootstrap(items: Item[], tail = 0.05, resamples = 10_000, seed = 1): Interval {
  const mean = items.length ? items.reduce((n, i) => n + i.value, 0) / items.length : NaN;
  if (!items.length) return { mean, low: NaN, high: NaN, n: 0 };
  const tree = new Map<string, Map<string, number[]>>();
  for (const i of items) {
    const clusters = tree.get(i.script) ?? new Map<string, number[]>();
    clusters.set(i.cluster, [...(clusters.get(i.cluster) ?? []), i.value]);
    tree.set(i.script, clusters);
  }
  const scripts = [...tree.values()].map((c) => [...c.values()]);
  const next = rng(seed);
  const means = Array.from({ length: resamples }, () => {
    let sum = 0;
    let n = 0;
    for (let s = 0; s < scripts.length; s++) {
      const clusters = pick(scripts, next);
      for (let c = 0; c < clusters.length; c++) {
        const values = pick(clusters, next);
        for (let k = 0; k < values.length; k++) { sum += pick(values, next); n++; }
      }
    }
    return sum / n;
  }).sort((a, b) => a - b);
  return { mean, low: means[Math.floor(tail * resamples)], high: means[Math.min(resamples - 1, Math.floor((1 - tail) * resamples))], n: items.length };
}
