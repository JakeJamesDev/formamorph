import { describe, expect, it } from 'vitest';
import { settleInstants, settleModifiers, type EffectApplication, type InstantWrite } from '@/lib/modifierSettle';
import { seedStatBases } from '@/lib/traitRuntime';
import { calloutRowKey, calloutsOf } from './modifierCallouts';
import type { Effect, Item, PlayerStat, StatModifierRow } from '@/types';

const stat = (id: string, name: string, value: number, max = 100): PlayerStat => ({ id, name, value, min: 0, max } as PlayerStat);
const row = (statId: string, amount: number, facet: StatModifierRow['facet'] = 'value'): StatModifierRow => ({ id: `${statId}:${facet}`, kind: 'stat', statId, facet, amount });
const effect = (id: string, name: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });

const tonicEffect = effect('tonic', 'Healing Tonic', { stackMode: 'stack', modifiers: [row('health', 12)] });
const vigor = effect('vigor', 'Vigor', { modifiers: [row('health', 10, 'max'), row('health', 10), row('health', 1, 'regen')] });
const curse = effect('curse', '{{Curse}}', { hidden: true, modifiers: [row('health', -4)] });
const ring: Item = {
  id: 'ring', name: 'Iron Ring', stackable: false, equipRequires: [],
  modifiers: [{ id: 'ring:hp', kind: 'stat', statId: 'health', facet: 'value', when: 'equipped', amount: 5 }],
};
const world = { effects: [tonicEffect, vigor, curse], items: [ring] };
const stats = () => ({ hero: seedStatBases([stat('health', '{{Vital}}', 40)]), ally: seedStatBases([stat('health', 'Health', 40)]) });

const resolve = (text: string) => text.replace(/\{\{(\w+)\}\}/g, '$1');
let n = 0;
const nextKey = () => `k${(n += 1)}`;
const views = (events: Parameters<typeof calloutsOf>[0]) =>
  Object.fromEntries([...calloutsOf(events, resolve, nextKey)].map(([key, view]) => [key, [view.source, view.change]]));
const apply = (...applications: EffectApplication[]) =>
  settleModifiers({ ledger: undefined, now: 0, entityStats: stats(), applications }, world, () => []);
const hero = calloutRowKey('hero', 'health');

describe('calloutsOf', () => {
  it("names an applied Effect and its change on the touched row, each holder's apart", () => {
    const applied = apply({ holderId: 'hero', effectId: 'tonic' }, { holderId: 'ally', effectId: 'vigor' });
    expect(views(applied.events)).toEqual({
      [hero]: [{ name: 'Healing Tonic' }, '+12 Vital'],
      [calloutRowKey('ally', 'health')]: [{ name: 'Vigor' }, '+10 Max Health, +10 Health, +1 Health / h'],
    });
  });

  it("reads a Regen change per the touched stat's unit", () => {
    const applied = apply({ holderId: 'hero', effectId: 'tonic' }, { holderId: 'ally', effectId: 'vigor' });
    const perMinute = calloutsOf(applied.events, resolve, nextKey, (holderId) => (holderId === 'ally' ? 'minutes' : 'hours'));
    expect(perMinute.get(calloutRowKey('ally', 'health'))?.change).toBe('+10 Max Health, +10 Health, +0.02 Health / min');
    expect(perMinute.get(hero)?.change).toBe('+12 Vital');
  });

  it('reads a Hidden Effect as an unknown source', () => {
    expect(views(apply({ holderId: 'hero', effectId: 'curse' }).events)).toEqual({ [hero]: [{ name: null, hidden: true }, '-4 Vital'] });
  });

  it('names an item a held row came from, and shows nothing when the copy ends', () => {
    const held = settleModifiers(
      { ledger: undefined, now: 0, entityStats: stats(), held: [{ holderId: 'hero', source: { itemId: 'ring', when: 'equipped', instanceId: 'i' }, sighting: {} }] },
      world, () => [],
    );
    expect(views(held.events)).toEqual({ [hero]: [{ name: 'Iron Ring' }, '+5 Vital'] });
    const removed = settleModifiers({ ledger: held.ledger, now: 0, entityStats: held.entityStats, held: [] }, world, () => []);
    expect(removed.events.some((event) => event.kind === 'change')).toBe(true);
    expect(views(removed.events)).toEqual({});
  });

  it("names a script's owner, shows a world-level script with no name, and leaves out Narration and Regen", () => {
    const write = (source: InstantWrite['source'], amount: number) => settleInstants([stat('health', 'Health', 40)], [{ source, values: { health: amount } }], 'hero').events;
    expect(views(write({ kind: 'script', name: 'Lucky Coin' }, 5))).toEqual({ [hero]: [{ name: 'Lucky Coin' }, '+5 Health'] });
    expect(views(write({ kind: 'script' }, -3))).toEqual({ [hero]: [{ name: null }, '-3 Health'] });
    expect(views([...write({ kind: 'ai' }, -5), ...write({ kind: 'regen' }, 2)])).toEqual({});
  });

  it('shows the cause applied last when two land on one row in one commit, each summed', () => {
    const applied = apply({ holderId: 'hero', effectId: 'tonic' }, { holderId: 'hero', effectId: 'curse' }, { holderId: 'hero', effectId: 'tonic' });
    expect(views(applied.events)).toEqual({ [hero]: [{ name: 'Healing Tonic' }, '+24 Vital'] });
  });

  it('shows nothing for a refused weaker dose', () => {
    expect(calloutsOf([{ kind: 'tooWeak', effectName: 'Vigor', holderId: 'hero' }], (text) => text, () => 'k').size).toBe(0);
  });

  it('gives every callout a fresh key, so the same change shown again starts over', () => {
    const events = apply({ holderId: 'hero', effectId: 'tonic' }).events;
    const first = calloutsOf(events, resolve, nextKey).get(hero)?.key;
    expect(calloutsOf(events, resolve, nextKey).get(hero)?.key).not.toBe(first);
  });
});
