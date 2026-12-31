/** Stat Terms: an amount or a power that starts from a base and grows with stats. Pure. */
import type { AmountScale, PowerScale, SkillEffectRow, SkillStatRow, StatTerm } from '@/types';

/* eslint-disable no-restricted-syntax -- term field ids */
export const STAT_TERM_SIDES = ['user', 'target'] as const satisfies readonly StatTerm['of'][];
export const STAT_TERM_PARTS = ['value', 'max', 'missing', 'percent'] as const satisfies readonly StatTerm['part'][];
export const STAT_TERM_DIRECTIONS = ['raise', 'lower'] as const satisfies readonly AmountScale['direction'][];
/* eslint-enable no-restricted-syntax */

/** The stat a term reads. */
export interface TermStat {
  value: number;
  min: number;
  max: number;
}

/** Finds a term's stat. Undefined for one that isn't there, which counts as 0. */
export type TermStatOf = (term: StatTerm) => TermStat | undefined;

/** What float steps can add to or take from a sum that should come out exact. */
export const FLOAT_TOLERANCE = 1e-9;

function partOf(part: StatTerm['part'], { value, min, max }: TermStat): number {
  switch (part) {
    case 'value': return value;
    case 'max': return max;
    case 'missing': return max - value;
    case 'percent': return max === min ? 0 : ((value - min) / (max - min)) * 100;
  }
}

/** What one term adds to the base. */
export function termAdds(term: StatTerm, statOf: TermStatOf): number {
  const stat = statOf(term);
  return stat ? term.multiplier * partOf(term.part, stat) : 0;
}

/** A worked-out strength, and which rule set it in place of the sum. */
export interface Strength {
  strength: number;
  held?: 'zero' | 'atLeast' | 'atMost';
}

/** The base plus every term, stopped at 0, then rounded, then held to the author's limits. */
export function strengthOf(base: number, { terms, atLeast = 0, atMost = Infinity }: PowerScale, rounds: boolean, statOf: TermStatOf): Strength {
  const sum = terms.reduce((total, term) => total + termAdds(term, statOf), base);
  const stopped = sum > FLOAT_TOLERANCE ? sum : 0;
  const reached = rounds ? Math.floor(stopped + 0.5 + FLOAT_TOLERANCE) : stopped;
  if (reached > atMost) return { strength: atMost, held: 'atMost' };
  if (reached < atLeast) return { strength: atLeast, held: 'atLeast' };
  return { strength: reached, ...(sum < -FLOAT_TOLERANCE && { held: 'zero' }) };
}

/** `strength` with the sign `direction` gives it. */
export const signedAmount = (direction: AmountScale['direction'], strength: number): number =>
  // A plain 0, never -0.
  (direction === 'lower' && strength !== 0 ? -strength : strength);

/** A plain signed amount as the direction and base a scale starts from. */
export const directedAmount = (amount: number): { direction: AmountScale['direction']; base: number } =>
  (amount < 0 ? { direction: 'lower', base: -amount } : { direction: 'raise', base: amount });

/** A stat row's amount and scale once it holds `terms`. The first term gives the amount a direction; with none left, the
 *  base is a plain amount again, stopped at 0. */
export function amountWithTerms({ amount, scale }: Pick<SkillStatRow, 'amount' | 'scale'>, terms: StatTerm[]): Pick<SkillStatRow, 'amount' | 'scale'> {
  if (!terms.length) return { amount: scale ? signedAmount(scale.direction, Math.max(0, amount)) : amount };
  if (scale) return { amount, scale: { ...scale, terms } };
  const { direction, base } = directedAmount(amount);
  return { amount: base, scale: { terms, direction } };
}

/** An Apply Effect row's power and scale once it holds `terms`. Full power starts from a base of 1; with none left, a base
 *  of 0 or less is full power. */
export function powerWithTerms({ power, scale }: Pick<SkillEffectRow, 'power' | 'scale'>, terms: StatTerm[]): Pick<SkillEffectRow, 'power' | 'scale'> {
  if (terms.length) return { power: power ?? 1, scale: { ...scale, terms } };
  return power !== undefined && power > 0 ? { power } : {};
}

/** The signed amount `scale` gives from `base`. */
export const scaledAmount = (base: number, scale: AmountScale, statOf: TermStatOf): number =>
  signedAmount(scale.direction, strengthOf(base, scale, scale.round !== false, statOf).strength);

/** The power `scale` gives from `base`. It never rounds. */
export const scaledPower = (base: number, scale: PowerScale, statOf: TermStatOf): number => strengthOf(base, scale, false, statOf).strength;
