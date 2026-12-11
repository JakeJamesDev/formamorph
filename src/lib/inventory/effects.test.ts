import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { applyInventoryOps, settleHeldItems, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { effectLog, settleModifiers } from '@/lib/modifierSettle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Body, EntityStatValues, Item, ItemInstance, ItemEffectLedger, ItemModifierRow, ItemTiming, ModifierLedger, PlayerStat, Slot, StatModifierRow } from '@/types';

const stat = (id: string, value: number, max = 10, min = 0): PlayerStat =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), value, min, max } as PlayerStat);
let r = 0;
const row = (statId: string, amount: number, when: ItemTiming, facet: StatModifierRow['facet'] = 'value', hours?: number): ItemModifierRow =>
  ({ id: `r${r++}`, kind: 'stat', statId, facet, when, amount, ...(hours !== undefined && { duration: { kind: 'time', hours } }) });
const item = (id: string, over: Partial<Item> = {}): Item =>
  ({ id, name: id === 'sword' ? 'Iron Sword' : id, modifiers: [], equipRequires: [], ...over });

const hand: Slot = { id: 'hand', name: 'Hand' };
const ring: Slot = { id: 'ring', name: 'Ring' };
const humanoid: Body = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }, { slotId: 'ring', capacity: 2 }] });
const sword = item('sword', { stackable: false, slotRule: { mode: 'either', slotIds: ['hand'] }, modifiers: [row('strength', 2, 'equipped')] });
const amulet = item('amulet', { modifiers: [row('health', 5, 'owned', 'max')] });
const coin = item('coin', { modifiers: [row('luck', 1, 'owned')] });
const charm = item('charm', { stackable: false, modifiers: [row('luck', 1, 'owned')] });
const relic = item('relic', { modifiers: [row('health', 5, 'firstObtain', 'max'), row('luck', 1, 'firstObtain')] });
const band = item('band', { stackable: false, slotRule: { mode: 'either', slotIds: ['ring'] }, modifiers: [row('luck', 1, 'equipped')] });
const potion = item('potion', { modifiers: [row('health', 3, 'used'), row('health', 4, 'used', 'max')] });
const might = item('might', { modifiers: [row('strength', 5, 'used', 'value', 8), row('health', 2, 'used', 'max', 8)] });
const items = [sword, amulet, coin, charm, relic, band, potion, might];

const hero = { kind: 'entity', id: 'hero' } as const;
const persona = { source: 'world', entityId: 'hero' } as const;
const traitWorld: TraitWorld = {
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], persona, global: { traits: [], groups: [] },
  owners: [{ id: 'hero', name: 'Hero', traits: [], groups: [] }], items,
};
const world: InventorySettleWorld = { items, traits: traitWorld, persona, entities: [{ id: 'hero' }] };
const noTraits = () => [];

/** One owner's stats, seeded as a new game seeds them. */
const statsOf = (...stats: PlayerStat[]): EntityStatValues => ({ hero: seedStatBases(stats) });

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger | undefined; lines: string[] }

/** Applies `ops` through the validator, then the inventory settle at `now`, as every writer does. A `use` op's uses start
 *  their After Use rows. */
function act(play: Play, now: number, ...ops: InventoryOp[]): Play {
  let n = play.instances.length;
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items, slots: [hand, ring], bodies: [humanoid] }, source: 'script', newId: () => `c${n++}`, runtimeItems: [] });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now }, world);
  return { instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, lines: settled.log };
}
const start = (entityStats: EntityStatValues): Play => ({
  instances: [], traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats, ownedTraits: {} },
  ledger: undefined, modifiers: undefined, lines: [],
});
const heroStat = (play: Play, id: string) => play.traits.entityStats!.hero.find((s) => s.id === id)!;
const instanceOf = (play: Play, itemId: string) => play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId)!;
/** Moves a stat's value as the stat pass would. */
const withValue = (play: Play, id: string, value: number): Play => ({
  ...play, traits: { ...play.traits, entityStats: { hero: play.traits.entityStats!.hero.map((s) => (s.id === id ? { ...s, value } : s)) } },
});

describe('item rows on the Modifier settle', () => {
  it('raises Strength by 2 while the sword is equipped, and unequipping returns it', () => {
    let play = act(start(statsOf(stat('strength', 5))), 0, { kind: 'gain', itemId: 'sword', quantity: 1, to: hero });
    expect(heroStat(play, 'strength').value).toBe(5);
    play = act(play, 0, { kind: 'equip', instanceId: instanceOf(play, 'sword').id });
    expect(heroStat(play, 'strength').value).toBe(7);
    expect(play.lines).toEqual(['Iron Sword: Strength +2']);
    play = act(play, 0, { kind: 'unequip', instanceId: instanceOf(play, 'sword').id });
    expect(heroStat(play, 'strength').value).toBe(5);
    expect(play.lines).toEqual(['Iron Sword: Strength -2']);
    expect(play.modifiers).toEqual({});
  });

  it('returns exactly what a clamped gain moved', () => {
    let play = act(start(statsOf(stat('strength', 9))), 0, { kind: 'gain', itemId: 'sword', quantity: 1, to: hero });
    play = act(play, 0, { kind: 'equip', instanceId: instanceOf(play, 'sword').id });
    expect(heroStat(play, 'strength').value).toBe(10);
    play = act(play, 0, { kind: 'unequip', instanceId: instanceOf(play, 'sword').id });
    expect(heroStat(play, 'strength').value).toBe(9);
  });

  it('raises the derived maximum for a While Owned max row and records no value movement', () => {
    let play = act(start(statsOf(stat('health', 6))), 0, { kind: 'gain', itemId: 'amulet', quantity: 1, to: hero });
    expect(heroStat(play, 'health')).toMatchObject({ value: 6, max: 15 });
    expect(play.modifiers?.hero.map((copy) => [copy.origin, copy.values])).toEqual([[{ kind: 'held', itemId: 'amulet', when: 'owned' }, {}]]);
    expect(play.lines).toEqual(['amulet: Max Health +5']);
    play = act(play, 0, { kind: 'lose', instanceId: instanceOf(play, 'amulet').id });
    expect(heroStat(play, 'health')).toMatchObject({ value: 6, max: 10 });
  });

  it('carries a value resting at its cap up with the max, and the carry reverses through the record (Q110)', () => {
    let play = act(start(statsOf(stat('health', 10))), 0, { kind: 'gain', itemId: 'amulet', quantity: 1, to: hero });
    expect(heroStat(play, 'health')).toMatchObject({ value: 15, max: 15 });
    // Spent below the old cap: the record still gives back only the carry.
    play = act(withValue(play, 'health', 12), 0, { kind: 'lose', instanceId: instanceOf(play, 'amulet').id });
    expect(heroStat(play, 'health')).toMatchObject({ value: 7, max: 10 });
  });

  it('applies a While Owned row once however many Item Instances the owner has', () => {
    let play = act(start(statsOf(stat('luck', 0))), 0,
      { kind: 'gain', itemId: 'coin', quantity: 3, to: hero }, { kind: 'gain', itemId: 'charm', quantity: 3, to: hero });
    expect(play.instances).toHaveLength(4);
    expect(heroStat(play, 'luck').value).toBe(2);
    // Losing one of three charms keeps its change.
    play = act(play, 0, { kind: 'lose', instanceId: instanceOf(play, 'charm').id });
    expect(heroStat(play, 'luck').value).toBe(2);
  });

  it('applies While Equipped once per equipped Item Instance (Q109)', () => {
    let play = act(start(statsOf(stat('luck', 0))), 0, { kind: 'gain', itemId: 'band', quantity: 2, to: hero });
    play = act(play, 0, ...play.instances.map((c): InventoryOp => ({ kind: 'equip', instanceId: c.id })));
    expect(heroStat(play, 'luck').value).toBe(2);
  });

  it('applies On First Obtain once per owner, and not again after the item is lost and regained', () => {
    let play = act(start(statsOf(stat('health', 6), stat('luck', 0))), 0, { kind: 'gain', itemId: 'relic', quantity: 1, to: hero });
    expect(heroStat(play, 'health')).toMatchObject({ max: 15, baseMax: 15 });
    expect(heroStat(play, 'luck').value).toBe(1);
    play = act(play, 0, { kind: 'lose', instanceId: instanceOf(play, 'relic').id });
    expect(heroStat(play, 'health').max).toBe(15);
    play = act(play, 0, { kind: 'gain', itemId: 'relic', quantity: 1, to: hero });
    expect(heroStat(play, 'health').max).toBe(15);
    expect(heroStat(play, 'luck').value).toBe(1);
    expect(play.ledger?.firstObtained).toEqual({ hero: ['relic'] });
    expect(play.modifiers).toEqual({});
  });

  it('keeps On First Obtain for a you owner until a played entity with stats holds it', () => {
    const gained = act(start({}), 0, { kind: 'gain', itemId: 'relic', quantity: 1, to: { kind: 'you' } });
    expect(gained.ledger?.firstObtained).toBeUndefined();
    const withStats = act({ ...gained, traits: { ...gained.traits, entityStats: statsOf(stat('luck', 0)) } }, 0);
    expect(heroStat(withStats, 'luck').value).toBe(1);
  });

  it('acts on an After Use row once and for good: an Instant bound row writes into the base', () => {
    let play = act(start(statsOf(stat('health', 5))), 0, { kind: 'gain', itemId: 'potion', quantity: 2, to: hero });
    play = act(play, 0, { kind: 'use', instanceId: instanceOf(play, 'potion').id });
    expect(heroStat(play, 'health')).toMatchObject({ value: 8, max: 14, baseMax: 14 });
    expect(play.modifiers).toEqual({});
  });

  it('stacks a timed After Use row with no cap, and each copy reverses alone at its own end', () => {
    let play = act(start(statsOf(stat('strength', 1, 20), stat('health', 5))), 0, { kind: 'gain', itemId: 'might', quantity: 2, to: hero });
    play = act(play, 0, { kind: 'use', instanceId: instanceOf(play, 'might').id });
    play = act(play, 2, { kind: 'use', instanceId: instanceOf(play, 'might').id });
    expect(heroStat(play, 'strength').value).toBe(11);
    expect(heroStat(play, 'health').max).toBe(14);
    expect(play.modifiers?.hero.map((copy) => copy.endsAt)).toEqual([8, 8, 10, 10]);
    // The first use's copies end at 8; the second's still hold.
    const first = settleModifiers({ ledger: play.modifiers, entityStats: play.traits.entityStats!, now: 8, expire: true }, { items }, noTraits);
    expect(first.entityStats.hero.find((s) => s.id === 'strength')!.value).toBe(6);
    expect(first.entityStats.hero.find((s) => s.id === 'health')!.max).toBe(12);
    expect(effectLog(first)).toEqual(['might: Strength -5', 'might: Max Health -2']);
    const second = settleModifiers({ ledger: first.ledger, entityStats: first.entityStats, now: 10, expire: true }, { items }, noTraits);
    expect(second.entityStats.hero.map((s) => [s.id, s.value, s.max])).toEqual([['strength', 1, 20], ['health', 5, 10]]);
    expect(second.ledger).toEqual({});
  });

  it('skips a row whose stat the owner lacks, with one diagnostic', () => {
    let play = act(start(statsOf(stat('health', 5))), 0, { kind: 'gain', itemId: 'coin', quantity: 1, to: hero });
    expect(play.lines).toEqual(['Item coin: owner hero has no stat luck']);
    expect(play.traits.entityStats!.hero).toEqual(statsOf(stat('health', 5)).hero);
    play = act(play, 0, { kind: 'gain', itemId: 'coin', quantity: 1, to: hero });
    expect(play.lines).toEqual([]);
  });

  it('resolves a you Item Instance to the played entity, with no Global fallback (Q107)', () => {
    let play = act(start(statsOf(stat('luck', 0))), 0, { kind: 'gain', itemId: 'coin', quantity: 1, to: { kind: 'you' } });
    expect(heroStat(play, 'luck').value).toBe(1);
    const lone = settleHeldItems({ instances: play.instances, entityStats: {}, modifiers: undefined, now: 0 }, { items }, noTraits);
    expect(lone.diagnostics).toEqual(['Item coin: owner you has no stat luck']);
    play = act(play, 0, { kind: 'lose', instanceId: instanceOf(play, 'coin').id });
    expect(heroStat(play, 'luck').value).toBe(0);
  });

  it('names no item for a hidden Item Instance (Q106)', () => {
    const instances: ItemInstance[] = [{ id: 'h', item: { kind: 'item', itemId: 'coin' }, where: hero, quantity: 1, visibility: 'hidden' }];
    const result = settleHeldItems({ instances, entityStats: statsOf(stat('luck', 0)), modifiers: undefined, now: 0 }, world, noTraits);
    expect(effectLog(result)).toEqual(['An item: Luck +1']);
    expect(result.entityStats.hero[0].value).toBe(1);
  });

  it('reverses the rows of an Item Instance that disappears, even when its item no longer exists', () => {
    let play = act(start(statsOf(stat('strength', 5), stat('health', 6))), 0,
      { kind: 'gain', itemId: 'sword', quantity: 1, to: hero }, { kind: 'gain', itemId: 'amulet', quantity: 1, to: hero });
    play = act(play, 0, { kind: 'equip', instanceId: instanceOf(play, 'sword').id });
    const dropped = settleHeldItems({ instances: [], entityStats: play.traits.entityStats!, modifiers: play.modifiers, now: 0 }, { ...world, items: [] }, noTraits);
    expect(dropped.entityStats.hero.map((s) => [s.id, s.value, s.max])).toEqual([['strength', 5, 10], ['health', 6, 10]]);
    expect(dropped.ledger).toEqual({});
  });

  it('changes nothing when nothing changed', () => {
    const play = act(start(statsOf(stat('luck', 0))), 0, { kind: 'gain', itemId: 'coin', quantity: 1, to: hero });
    const again = settleHeldItems({ instances: play.instances, entityStats: play.traits.entityStats!, modifiers: play.modifiers, now: 0 }, world, noTraits);
    expect(again.entityStats).toBe(play.traits.entityStats);
    expect(again.events).toEqual([]);
  });
});
