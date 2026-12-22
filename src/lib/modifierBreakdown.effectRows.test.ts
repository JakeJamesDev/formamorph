import { describe, expect, it } from 'vitest';
import { lookupOf, settleModifiers, type EffectApplication } from '@/lib/modifierSettle';
import { seedStatBases } from '@/lib/traitRuntime';
import { effectRows, type EffectRowNames } from './modifierBreakdown';
import type { Effect, Item, PlayerStat, StatModifierRow } from '@/types';

const stat = (id: string, value: number): PlayerStat => ({ id, name: id, value, min: 0, max: 100 } as PlayerStat);
const row = (statId: string, amount: number, facet: StatModifierRow['facet'] = 'value'): StatModifierRow => ({ id: `${statId}:${facet}`, kind: 'stat', statId, facet, amount });
const effect = (id: string, name: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'time', hours: 4 }, modifiers: [], ...over });

const poison = effect('poison', 'Poison', { description: 'Venom in {{the}} blood.', stackMode: 'stack', modifiers: [row('health', -1, 'regen'), row('strength', -2)] });
const warded = effect('warded', 'Warded', { duration: { kind: 'permanent' }, modifiers: [{ id: 't', kind: 'trait', traitId: 'ward' }, { id: 't2', kind: 'trait', traitId: 'ward' }] });
const curse = effect('curse', 'Moon Curse', { hidden: true, modifiers: [row('strength', -5)] });
const wolfish = effect('wolfish', 'Wolfish', { duration: { kind: 'time', hours: 1 }, modifiers: [{ id: 'b', kind: 'body', pick: { kind: 'body', id: 'wolf' } }] });
const tonicRow: StatModifierRow & { when: 'used' } = {
  id: 'tonic:str', kind: 'stat', statId: 'strength', facet: 'value', when: 'used', amount: 3, duration: { kind: 'time', hours: 2 },
};
const tonic: Item = { id: 'tonic', name: 'Tonic', stackable: true, equipRequires: [], modifiers: [tonicRow] };
const effects = [poison, warded, curse, wolfish];
const lookup = lookupOf({ effects, items: [tonic] });

const names: EffectRowNames = {
  stat: (_holder, statId) => (statId === 'secret' ? undefined : statId[0].toUpperCase() + statId.slice(1)),
  trait: (_holder, traitId) => `Trait ${traitId}`,
  body: (bodyId) => `Body ${bodyId}`,
  skill: (skillId) => (skillId === 'gone' ? undefined : `Skill ${skillId}`),
  text: (text) => text.replace('{{the}}', 'the'),
};

/** The hero after two Poisons (one at power 2), Warded, a Hidden curse, Wolfish and a timed Tonic row. */
function held() {
  const applications: EffectApplication[] = [
    { holderId: 'hero', effectId: 'poison', power: 2 }, { holderId: 'hero', effectId: 'poison', duration: { kind: 'time', hours: 1.5 } },
    { holderId: 'hero', effectId: 'warded' }, { holderId: 'hero', effectId: 'curse' }, { holderId: 'hero', effectId: 'wolfish' },
  ];
  return settleModifiers({
    ledger: undefined, now: 0, entityStats: { hero: seedStatBases([stat('health', 50), stat('strength', 50)]) }, applications,
    rowApplications: [{ holderId: 'hero', itemId: 'tonic', rows: [tonicRow], sighting: {} }],
  }, { effects, items: [tonic] }, () => []).ledger;
}

describe('effectRows', () => {
  it('lists named Effects only, soonest end first and Permanent last, leaving out Hidden Effects and plain rows', () => {
    const ledger = held();
    expect(ledger.hero.filter((copy) => copy.origin.kind === 'row')).toHaveLength(1);
    const rows = effectRows(ledger, ['hero'], lookup, 0.5, names);
    expect(rows.map((one) => [one.name, one.time])).toEqual([
      ['Wolfish', { kind: 'timed', hoursLeft: 0.5 }], ['Poison', { kind: 'timed', hoursLeft: 1 }], ['Warded', { kind: 'permanent' }],
    ]);
  });

  it('sums stat amounts over copies at their power, and counts the copies', () => {
    const poisoned = effectRows(held(), ['hero'], lookup, 0, names).find((one) => one.name === 'Poison')!;
    expect(poisoned.copies).toBe(2);
    expect(poisoned.changes).toEqual([
      { key: 'stat:health:regen', kind: 'stat', statName: 'Health', facet: 'regen', amount: -3 },
      { key: 'stat:strength:value', kind: 'stat', statName: 'Strength', facet: 'value', amount: -6 },
    ]);
    expect(poisoned.description).toBe('Venom in the blood.');
  });

  it('lists a trait granted once and the Body set, and an Effect that touches nothing still shows', () => {
    const rows = effectRows(held(), ['hero'], lookup, 0, names);
    expect(rows.find((one) => one.name === 'Warded')?.changes).toEqual([{ key: 'trait:ward', kind: 'trait', traitName: 'Trait ward' }]);
    expect(rows.find((one) => one.name === 'Wolfish')?.changes).toEqual([{ key: 'body:b', kind: 'body', bodyName: 'Body wolf' }]);
    const bare = effect('omen', 'Omen');
    const ledger = settleModifiers({ ledger: undefined, now: 0, entityStats: { hero: [] }, applications: [{ holderId: 'hero', effectId: 'omen' }] }, { effects: [bare] }, () => []).ledger;
    expect(effectRows(ledger, ['hero'], lookupOf({ effects: [bare] }), 0, names).map((one) => [one.name, one.changes])).toEqual([['Omen', []]]);
  });

  it("names a Regen change's stat unit, and none on another facet or an hourly stat", () => {
    const perMinute: EffectRowNames = { ...names, regenUnit: (_holder, statId) => (statId === 'health' ? 'minutes' : 'hours') };
    const poisoned = effectRows(held(), ['hero'], lookup, 0, perMinute).find((one) => one.name === 'Poison')!;
    expect(poisoned.changes).toEqual([
      { key: 'stat:health:regen', kind: 'stat', statName: 'Health', facet: 'regen', amount: -3, per: 'minutes' },
      { key: 'stat:strength:value', kind: 'stat', statName: 'Strength', facet: 'value', amount: -6 },
    ]);
  });

  it('leaves out a change on a stat the player cannot see, and a holder not asked for', () => {
    const secretive = effect('secretive', 'Secretive', { modifiers: [row('secret', 4)] });
    const ledger = settleModifiers({
      ledger: undefined, now: 0, entityStats: { hero: seedStatBases([stat('secret', 1)]), ally: [] },
      applications: [{ holderId: 'hero', effectId: 'secretive' }, { holderId: 'ally', effectId: 'secretive' }],
    }, { effects: [secretive] }, () => []).ledger;
    const rows = effectRows(ledger, ['hero'], lookupOf({ effects: [secretive] }), 0, names);
    expect(rows.map((one) => [one.name, one.changes])).toEqual([['Secretive', []]]);
  });

  it('lists each Skill an Effect grants once, leaves out one the world lacks, and shows none from a Hidden Effect', () => {
    const grant = (id: string, skillId: string) => ({ id, kind: 'skill' as const, skillId });
    const granting = [
      effect('blessed', 'Blessed', { modifiers: [grant('a', 'smite'), grant('b', 'smite'), grant('c', 'gone')] }), effect('hexed', 'Hexed', { hidden: true, modifiers: [grant('d', 'hex')] }),
    ];
    const { ledger } = settleModifiers({
      ledger: undefined, now: 0, entityStats: { hero: [] }, applications: [{ holderId: 'hero', effectId: 'blessed' }, { holderId: 'hero', effectId: 'hexed' }],
    }, { effects: granting, items: [] }, () => []);
    expect(effectRows(ledger, ['hero'], lookupOf({ effects: granting, items: [] }), 0, names).map((one) => [one.name, one.changes])).toEqual([
      ['Blessed', [{ key: 'skill:smite', kind: 'skill', skillName: 'Skill smite' }]],
    ]);
  });
});
