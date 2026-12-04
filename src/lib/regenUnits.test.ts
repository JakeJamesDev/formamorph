import { describe, it, expect } from 'vitest';
import { REGEN_UNITS, regenPer, regenPerHour, regenUnitOf, rowAmountShown, rowPerText, rowShowing } from './regenUnits';
import type { RegenUnit } from '@/types';

describe('regen units', () => {
  it('reads an absent or unknown unit as hours', () => {
    expect(regenUnitOf({})).toBe('hours');
    expect(regenUnitOf({ regenUnit: 'fortnights' as RegenUnit })).toBe('hours');
    expect(regenUnitOf({ regenUnit: 'days' })).toBe('days');
  });

  it('stores per hour and reads back the amount typed, in every unit', () => {
    expect(regenPerHour(1, 'days')).toBeCloseTo(1 / 24, 12);
    expect(regenPerHour(3, 'minutes')).toBe(180);
    for (const unit of REGEN_UNITS) {
      for (const amount of [1, 1.5, -2, 0.1, 7]) expect(regenPer(regenPerHour(amount, unit), unit)).toBe(amount);
    }
  });

  it('shows a per-hour regen in a larger unit as the sum over that span', () => {
    expect(regenPer(2, 'days')).toBe(48);
    expect(regenPer(2, 'weeks')).toBe(336);
  });
});

describe('a stat row on its own Regen unit', () => {
  const row = (facet: 'value' | 'max' | 'regen', amount: number, regenUnit?: RegenUnit) => ({ id: 'r', facet, amount, ...(regenUnit && { regenUnit }) });

  it('shows a Regen amount per its unit and any other amount as stored', () => {
    expect(rowAmountShown(row('regen', -300, 'minutes'))).toBe(-5);
    expect(rowAmountShown(row('regen', -50))).toBe(-50);
    expect(rowAmountShown(row('max', 10))).toBe(10);
    expect(rowPerText(row('regen', -300, 'minutes'))).toBe(' per minute');
    expect(rowPerText(row('regen', -50))).toBe(' per hour');
    expect(rowPerText(row('max', 10))).toBe('');
  });

  it('stores a typed Regen amount per hour and keeps the unit', () => {
    expect(rowShowing(row('regen', -300, 'minutes'), -2)).toEqual(row('regen', -120, 'minutes'));
    expect(rowShowing(row('regen', 1), 3)).toEqual(row('regen', 3));
  });

  it('keeps the number shown when the unit changes, and stores no unit on hours', () => {
    expect(rowShowing(row('regen', -300, 'minutes'), -5, 'regen', 'days')).toEqual(row('regen', -5 / 24, 'days'));
    expect(rowShowing(row('regen', -300, 'minutes'), -5, 'regen', 'hours')).toEqual(row('regen', -5));
  });

  it('keeps the number shown across a facet change, and a row off Regen stores no unit', () => {
    expect(rowShowing(row('max', 5), 5, 'regen', 'minutes')).toEqual(row('regen', 300, 'minutes'));
    expect(rowShowing(row('regen', 300, 'minutes'), 5, 'max')).toEqual(row('max', 5));
  });
});
