import { describe, expect, it } from 'vitest';
import { seedStatBases } from '@/lib/traitRuntime';
import { effectLog, effectsById, heldEffectRows, settleModifiers, type ModifierSettleState, type EffectWrite, effectIdOf } from './modifierSettle';
import type { Effect, EntityStatValues, PlayerStat, StatModifierRow } from '@/types';

const stat = (id: string, value: number): PlayerStat =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max: 20 } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number): StatModifierRow => ({ id: `r${r++}`, kind: 'stat', statId, facet: 'value', amount });
const effect = (id: string, over: Partial<Effect> = {}): Effect =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), description: '', duration: { kind: 'time', hours: 2 }, modifiers: [], ...over });

const poison = effect('poison', { tags: ['Poison'], modifiers: [row('health', -3)] });
const venom = effect('venom', { tags: ['poison', 'spider'], modifiers: [row('health', -2)] });
const blessed = effect('blessed', { tags: ['holy'], modifiers: [row('strength', 2)] });
const world = { effects: [poison, venom, blessed] };
const health = (holder: string, stats: EntityStatValues) => stats[holder].find((s) => s.id === 'health')!.value;
const stats: EntityStatValues = {
  hero: seedStatBases([stat('health', 10), stat('strength', 5)]),
  guard: seedStatBases([stat('health', 10), stat('strength', 5)]),
};

const settle = (state: Partial<ModifierSettleState>) => settleModifiers({ ledger: undefined, entityStats: stats, now: 0, ...state }, world, () => []);
const applyAll = (holderId: string) => settle({ writes: [poison, venom, blessed].map((e): EffectWrite => ({ kind: 'apply', holderId, effectId: e.id })) });

describe('settleModifiers script writes', () => {
  it.each(['hero', 'guard'])('applies each Effect a write names on %s', (holder) => {
    const done = applyAll(holder);
    expect(done.ledger[holder].map((copy) => effectIdOf(copy))).toEqual(['poison', 'venom', 'blessed']);
    expect(health(holder, done.entityStats)).toBe(5);
  });

  it.each(['hero', 'guard'])('removes one Effect by its id on %s, reversing only its value', (holder) => {
    const held = applyAll(holder);
    const done = settle({ ledger: held.ledger, entityStats: held.entityStats, writes: [{ kind: 'remove', holderId: holder, effectId: 'poison' }] });
    expect(done.ledger[holder].map((copy) => effectIdOf(copy))).toEqual(['venom', 'blessed']);
    expect(health(holder, done.entityStats)).toBe(8);
    expect(effectLog(done)).toEqual(['Poison ended', 'Poison: Health +3']);
  });

  it.each(['hero', 'guard'])('removes every Effect with a tag on %s, in any letter case, and no other', (holder) => {
    const held = applyAll(holder);
    const done = settle({ ledger: held.ledger, entityStats: held.entityStats, writes: [{ kind: 'removeTag', holderId: holder, tag: ' POISON ' }] });
    expect(done.ledger[holder].map((copy) => effectIdOf(copy))).toEqual(['blessed']);
    expect(health(holder, done.entityStats)).toBe(10);
    expect(done.ended.map((end) => end.effectId)).toEqual(['poison', 'venom']);
  });

  it('removes a tag only from the holder the write names', () => {
    const both = settle({ writes: [{ kind: 'apply', holderId: 'hero', effectId: 'poison' }, { kind: 'apply', holderId: 'guard', effectId: 'poison' }] });
    const done = settle({ ledger: both.ledger, entityStats: both.entityStats, writes: [{ kind: 'removeTag', holderId: 'guard', tag: 'poison' }] });
    expect(Object.keys(done.ledger)).toEqual(['hero']);
    expect([health('hero', done.entityStats), health('guard', done.entityStats)]).toEqual([7, 10]);
  });

  it('lands writes in call order: a remove after an apply ends what the apply started', () => {
    const done = settle({ writes: [{ kind: 'apply', holderId: 'hero', effectId: 'blessed' }, { kind: 'remove', holderId: 'hero', effectId: 'blessed' }] });
    expect(done.ledger).toEqual({});
    expect(effectLog(done)).toEqual(['Blessed started', 'Blessed: Strength +2', 'Blessed ended', 'Blessed: Strength -2']);
  });

  it('follows the stack mode and expires a script-applied copy as an item-applied one', () => {
    const first = settle({ writes: [{ kind: 'apply', holderId: 'hero', effectId: 'poison', duration: { kind: 'time', hours: 1 } }] });
    const again = settle({ ledger: first.ledger, entityStats: first.entityStats, now: 0.5, writes: [{ kind: 'apply', holderId: 'hero', effectId: 'poison' }] });
    expect(again.ledger.hero).toEqual([expect.objectContaining({ origin: { kind: 'effect', effectId: 'poison' }, endsAt: 2.5 })]);
    expect(health('hero', again.entityStats)).toBe(7);
    const ended = settle({ ledger: again.ledger, entityStats: again.entityStats, now: 2.5, expire: true });
    expect(ended.ledger).toEqual({});
    expect(health('hero', ended.entityStats)).toBe(10);
  });

  it('lists a holder’s copies grouped by Effect, soonest end first, with tags', () => {
    const held = settle({
      writes: [
        { kind: 'apply', holderId: 'hero', effectId: 'blessed', duration: { kind: 'permanent' } },
        { kind: 'apply', holderId: 'hero', effectId: 'venom', duration: { kind: 'time', hours: 3 } },
        { kind: 'apply', holderId: 'hero', effectId: 'poison', duration: { kind: 'time', hours: 1 } },
      ],
    });
    expect(heldEffectRows(held.ledger.hero, effectsById(world.effects), 0.25)).toEqual([
      { name: 'Poison', tags: ['Poison'], hoursLeft: 0.75, copies: 1 },
      { name: 'Venom', tags: ['poison', 'spider'], hoursLeft: 2.75, copies: 1 },
      { name: 'Blessed', tags: ['holy'], hoursLeft: null, copies: 1 },
    ]);
  });
});
