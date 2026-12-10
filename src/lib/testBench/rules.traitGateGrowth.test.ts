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

/** The median time of `runs` gate reports, each on a fresh world, after one warm-up. */
function medianMs(n: number, runs: number): number {
  gateRule.check(scaled(n));
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const world = scaled(n);
    const started = performance.now();
    gateRule.check(world);
    times.push(performance.now() - started);
  }
  return times.sort((a, b) => a - b)[Math.floor(runs / 2)];
}

describe('trait gate report growth', () => {
  it('grows about linearly with held traits', () => {
    const four = medianMs(4, 3);
    const eight = medianMs(8, 3);
    // Doubling the copies quadruples held traits; a quadratic cascade order grows the report about 10×.
    expect(eight / four).toBeLessThan(6);
  }, 120_000);
});
