import { describe, expect, it } from 'vitest';
import type { AmountScale, StatTerm } from '@/types';
import { amountWithTerms, powerWithTerms, directedAmount, scaledAmount, scaledPower, signedAmount, type TermStat } from './statTerms';

const term = (multiplier: number, over: Partial<StatTerm> = {}): StatTerm => ({ id: 't', of: 'user', statId: 'might', part: 'value', multiplier, ...over });
const raise = (terms: StatTerm[], over: Partial<AmountScale> = {}): AmountScale => ({ terms, direction: 'raise', ...over });
/** Might runs from 10 to 60 and stands at 30; Grit from 0 to 4 at 1. */
const STATS: Record<string, TermStat> = { might: { value: 30, min: 10, max: 60 }, grit: { value: 1, min: 0, max: 4 } };
const statOf = ({ statId }: StatTerm) => STATS[statId];
const amount = (base: number, scale: AmountScale) => scaledAmount(base, scale, statOf);

describe('an amount that scales with stats', () => {
  it.each([['value', 30], ['max', 60], ['missing', 30], ['percent', 40]] as const)('reads the %s of a stat', (part, read) => {
    expect(amount(5, raise([term(2, { part })]))).toBe(5 + 2 * read);
  });

  it('reads a percent of 0 from a stat with no room between its min and max', () => {
    expect(scaledAmount(3, raise([term(1, { part: 'percent' })]), () => ({ value: 7, min: 7, max: 7 }))).toBe(3);
  });

  it('adds every term, a negative one taking away', () => {
    expect(amount(10, raise([term(1), term(-4, { statId: 'grit' }), term(0.5, { part: 'max' })]))).toBe(66);
  });

  it('counts a stat that is not there as 0', () => {
    expect(amount(4, raise([term(100, { statId: 'gone' }), term(1, { statId: 'grit' })]))).toBe(5);
  });

  it('starts from a base of 0 or less', () => {
    expect([amount(0, raise([term(1)])), amount(-20, raise([term(1)])), amount(-50, raise([term(1)]))]).toEqual([30, 10, 0]);
  });

  it('gives the result the direction’s sign', () => {
    expect(amount(1, raise([term(1)], { direction: 'lower' }))).toBe(-31);
  });

  it('never turns around: a sum below 0 is a plain 0 either way', () => {
    // toBe tells -0 from 0.
    for (const direction of ['raise', 'lower'] as const) expect(amount(5, raise([term(-1)], { direction }))).toBe(0);
  });

  it('rounds halves up, and keeps the fraction with rounding off', () => {
    expect(amount(0.5, raise([term(1)]))).toBe(31);
    expect(amount(0.4, raise([term(1)]))).toBe(30);
    expect(amount(0.25, raise([term(1)], { round: false }))).toBe(30.25);
  });

  it('rounds a half up when float steps leave it a hair short', () => {
    const fifty = () => ({ value: 50, min: 0, max: 100 });
    // The case is real only while the product falls short of 14.5.
    expect(0.29 * 50).toBeLessThan(14.5);
    expect(scaledAmount(0, raise([term(0.29)]), fifty)).toBe(15);
  });

  it('is 0 when float steps leave a sum of 0 a hair above', () => {
    const one = () => ({ value: 1, min: 0, max: 1 });
    const scale = raise([term(0.2), term(-0.3)], { round: false });
    expect(0.1 + 0.2 - 0.3).toBeGreaterThan(0);
    expect(scaledAmount(0.1, scale, one)).toBe(0);
  });

  it('holds the result to each limit after it rounds', () => {
    expect(amount(0.4, raise([term(1)], { atLeast: 30.2 }))).toBe(30.2);
    expect(amount(0.4, raise([term(1)], { atMost: 29.5 }))).toBe(29.5);
    expect(amount(0, raise([term(1)], { atLeast: 10, atMost: 40 }))).toBe(30);
  });

  it('raises a sum below 0 to At Least', () => {
    expect(amount(0, raise([term(-1)], { atLeast: 3, direction: 'lower' }))).toBe(-3);
  });
});

describe('a power that scales with stats', () => {
  it('stops at 0 and at its limits, and never rounds', () => {
    expect(scaledPower(1, { terms: [term(0.05)] }, statOf)).toBe(2.5);
    expect(scaledPower(1, { terms: [term(-1)] }, statOf)).toBe(0);
    expect(scaledPower(1, { terms: [term(0.05)], atMost: 1.75 }, statOf)).toBe(1.75);
    expect(scaledPower(0, { terms: [term(0.01)], atLeast: 0.5 }, statOf)).toBe(0.5);
  });
});

describe('a plain amount and its direction', () => {
  it('splits into a direction and a base, and joins back', () => {
    expect([directedAmount(-20), directedAmount(20), directedAmount(0)])
      .toEqual([{ direction: 'lower', base: 20 }, { direction: 'raise', base: 20 }, { direction: 'raise', base: 0 }]);
    for (const plain of [-20, 20, 0]) {
      const { direction, base } = directedAmount(plain);
      expect(signedAmount(direction, base)).toBe(plain);
    }
  });
});

describe('the first and the last term of a row', () => {
  const terms = [term(0.5)];

  it('gives a plain amount its direction, and keeps a scaled one as it is', () => {
    expect(amountWithTerms({ amount: -20 }, terms)).toEqual({ amount: 20, scale: { direction: 'lower', terms } });
    expect(amountWithTerms({ amount: 0 }, terms)).toEqual({ amount: 0, scale: { direction: 'raise', terms } });
    expect(amountWithTerms({ amount: -3, scale: { direction: 'lower', terms: [], atMost: 9 } }, terms))
      .toEqual({ amount: -3, scale: { direction: 'lower', terms, atMost: 9 } });
  });

  it('turns the base back into a signed amount, stopped at 0', () => {
    expect(amountWithTerms({ amount: 20, scale: { direction: 'lower', terms, atLeast: 1 } }, [])).toEqual({ amount: -20 });
    expect(amountWithTerms({ amount: -10, scale: { direction: 'lower', terms } }, [])).toEqual({ amount: 0 });
  });

  it('starts full power from 1, and gives it back for a base of 0 or less', () => {
    expect(powerWithTerms({}, terms)).toEqual({ power: 1, scale: { terms } });
    expect(powerWithTerms({ power: 2 }, terms)).toEqual({ power: 2, scale: { terms } });
    expect(powerWithTerms({ power: 0.5, scale: { terms } }, [])).toEqual({ power: 0.5 });
    expect(powerWithTerms({ power: 0, scale: { terms } }, [])).toEqual({});
    expect(powerWithTerms({ power: -2, scale: { terms } }, [])).toEqual({});
  });
});
