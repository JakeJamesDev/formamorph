/** The Stat Term editor's test numbers: one per stat and side. Pure. */
import { statStartValue } from '@/lib/statDescriptorGeometry';
import { FLOAT_TOLERANCE, termAdds, type TermStatOf } from '@/lib/statTerms';
import type { Stat, StatTerm } from '@/types';

/** A stat on one side that the terms read. `max` = they read only its max, so the test number is the max. */
export interface TestStat {
  key: string;
  of: StatTerm['of'];
  stat: Stat;
  max: boolean;
}

export function testStats(terms: readonly StatTerm[], known: ReadonlyMap<string, Stat>): TestStat[] {
  const found = new Map<string, TestStat>();
  for (const { of, statId, part } of terms) {
    const stat = known.get(statId);
    if (!stat) continue;
    const id = `${of}:${statId}`;
    const max = part === 'max' && (found.get(id)?.max ?? true);
    // A number typed for the max is no value, so each reading keeps its own.
    found.set(id, { key: `${id}:${max ? 'max' : 'value'}`, of, stat, max });
  }
  return [...found.values()];
}

export const startNumber = ({ stat, max }: TestStat): number => (max ? stat.max : statStartValue(stat));

/** What a test number counts as: held to the stat's authored range, or its start while the box holds no number. */
export function heldNumber(test: TestStat, typed: string | undefined): number {
  const number = typed === undefined || typed.trim() === '' ? NaN : Number(typed);
  const { min, max } = test.stat;
  return Math.max(min, Math.min(test.max ? Infinity : max, Number.isFinite(number) ? number : startNumber(test)));
}

/** Reads each term's stat at `numberOf` its test stat. */
export const readAt = (tests: readonly TestStat[], numberOf: (test: TestStat) => number): TermStatOf => ({ of, statId }) => {
  const test = tests.find((each) => each.of === of && each.stat.id === statId);
  if (!test) return undefined;
  const number = numberOf(test);
  return { value: number, min: test.stat.min, max: test.max ? number : test.stat.max };
};

/** The stats whose value moves the sum, each at the end of its range that makes the sum smallest and largest. */
export function sumEnds(terms: readonly StatTerm[], tests: readonly TestStat[]): { test: TestStat; low: number; high: number }[] {
  return tests.flatMap((test) => {
    if (test.max) return [];
    const { min, max } = test.stat;
    // Every part is linear in the value, so the ends of the range give the ends of the sum.
    const sumAt = (value: number) => terms.reduce((sum, term) => sum + termAdds(term, readAt([test], () => value)), 0);
    const rise = sumAt(max) - sumAt(min);
    if (Math.abs(rise) <= FLOAT_TOLERANCE) return [];
    return [rise > 0 ? { test, low: min, high: max } : { test, low: max, high: min }];
  });
}
