import { describe, expect, it } from 'vitest';
import { seedStatBases } from '@/lib/traitRuntime';
import { retimeCopies, settleModifiers, effectIdOf } from './modifierSettle';
import type { Effect, ModifierLedger, EntityStatValues, PlayerStat } from '@/types';

const strength = { id: 'strength', name: 'Strength', value: 5, min: 0, max: 50 } as PlayerStat;
const effect = (id: string, over: Partial<Effect> = {}): Effect => ({
  id, name: id, description: '', duration: { kind: 'time', hours: 3 }, traitRows: [],
  statRows: [{ id: `${id}-row`, statId: 'strength', facet: 'value', amount: 1 }], ...over,
});
const effects = [effect('refresh'), effect('extend', { stackMode: 'extend' }), effect('stack', { stackMode: 'stack' }), effect('other')];
const entityStats = (): EntityStatValues => ({ hero: seedStatBases([strength]) });
// The provisional end, then the final one an After the AI script set.
const provisional = 2;
const final = 5;
const held: ModifierLedger = {
  hero: ['refresh', 'extend', 'other'].map((id) => ({ copyId: `old-${id}`, origin: { kind: 'effect' as const, effectId: id }, startedAt: 0, endsAt: 20, values: {} })),
};
const applyAt = (now: number, effectId: string) => settleModifiers(
  { ledger: held, entityStats: entityStats(), now, applications: [{ holderId: 'hero', effectId }] }, { effects }, () => [],
).ledger;
// Copy ids carry the clock and may differ between the two runs (R31).
const timesOf = (ledger: ModifierLedger) => ledger.hero.map((copy) => ({ effectId: effectIdOf(copy), startedAt: copy.startedAt, endsAt: copy.endsAt, values: copy.values }));

describe('retimeCopies', () => {
  it.each(['refresh', 'extend', 'stack'])('matches an application of a %s Effect made at the final end', (effectId) => {
    const retimed = retimeCopies(applyAt(provisional, effectId), held, provisional, final, effects);
    expect(timesOf(retimed)).toEqual(timesOf(applyAt(final, effectId)));
  });

  it('moves a new copy\'s start and end by the shift, and leaves copies the window did not touch', () => {
    const retimed = retimeCopies(applyAt(provisional, 'stack'), held, provisional, final, effects);
    expect(timesOf(retimed).map(({ effectId, startedAt, endsAt }) => [effectId, startedAt, endsAt])).toEqual([
      ['refresh', 0, 20], ['extend', 0, 20], ['other', 0, 20], ['stack', 5, 8],
    ]);
  });

  it('hands back the same ledger when the end time did not move', () => {
    const ledger = applyAt(provisional, 'stack');
    expect(retimeCopies(ledger, held, provisional, provisional, effects)).toBe(ledger);
  });
});
