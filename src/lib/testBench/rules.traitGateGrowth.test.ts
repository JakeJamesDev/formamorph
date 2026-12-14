import { describe, it, expect } from 'vitest';
import raw from '@/defaultworlds/emberwatch.json?raw';
import { RULES, type RuleWorld } from './rules';

const base = JSON.parse(raw) as RuleWorld;
const COPIED = ['traits', 'entities', 'items'] as const;

/** Emberwatch with its traits, entities and items copied `n`× into the same groups; copies are not Personas. */
function scaled(n: number): RuleWorld {
  const ids = new Set<string>([...(base.traits ?? []), ...(base.entities ?? []), ...(base.items ?? []),
    ...(base.entities ?? []).flatMap((e) => e.traits ?? [])].map((r) => r.id));
  const world = structuredClone(base);
  for (const list of COPIED) {
    const text = JSON.stringify(base[list] ?? []);
    const rows: unknown[] = JSON.parse(text);
    for (let k = 1; k < n; k++) {
      let copy = text;
      for (const id of ids) copy = copy.split(`"${id}"`).join(`"${id}-c${k}"`);
      const copies = JSON.parse(copy) as { persona?: unknown }[];
      if (list === 'entities') for (const e of copies) delete e.persona;
      rows.push(...copies);
    }
    (world as Record<string, unknown>)[list] = rows;
  }
  return world;
}

// The first gate rule builds the whole gate report, which every gate rule reads.
const gateRule = RULES.find((r) => r.id === 'trait-group-min-unreachable')!;

/** The time of one gate report on a fresh world of `n` copies. */
function reportMs(n: number): number {
  const world = scaled(n);
  const started = performance.now();
  gateRule.check(world);
  return performance.now() - started;
}

/** Each size's fastest report. Load only adds time, and the sizes take turns so a busy spell hits both. */
function fastestMs(sizes: readonly number[], runs = 5): number[] {
  for (const n of sizes) reportMs(n);
  const best = sizes.map(() => Infinity);
  for (let run = 0; run < runs; run++) {
    for (const [at, n] of sizes.entries()) best[at] = Math.min(best[at], reportMs(n));
  }
  return best;
}

describe('trait gate report growth', () => {
  it('grows about linearly with held traits', () => {
    const [four, eight] = fastestMs([4, 8]);
    console.info(`trait gate report: 4x ${four.toFixed(1)} ms, 8x ${eight.toFixed(1)} ms, ratio ${(eight / four).toFixed(2)}`);
    // Doubling the copies quadruples held traits; a quadratic cascade order grows the report about 10×.
    expect(eight / four).toBeLessThan(6);
  }, 120_000);
});
