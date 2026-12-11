import { describe, expect, it } from 'vitest';
import { bodyFixture } from '@/test/bodyFixture';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { settleModifiers } from '@/lib/modifierSettle';
import { heldEffects } from '@/test/heldEffects';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import { entityStatTraitsInForce, seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Body, Effect, Item, ItemInstance, ItemEffectLedger, ModifierLedger, PlayerStat, Slot, Trait } from '@/types';

const stat = (id: string, value: number, max = 20): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max } as PlayerStat);
const regeneration: Effect = {
  id: 'regen', name: 'Regeneration', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'rr', kind: 'stat', statId: 'health', facet: 'regen', amount: 2 }],
};
const ring: Item = {
  id: 'ring', name: 'Troll Ring', stackable: false, slotRule: { mode: 'either', slotIds: ['finger'] }, equipRequires: [],
  modifiers: [{ id: 'apply', kind: 'effect', effectId: 'regen', when: 'equipped', duration: { kind: 'time', hours: 1 } }],
};
const salve: Item = { id: 'salve', name: 'Salve', equipRequires: [], modifiers: [{ id: 'use', kind: 'effect', effectId: 'regen', when: 'used' }] };
const warded: Trait = { id: 'warded', name: 'Warded', modifiers: [], playerToggle: true };
const charm: Item = {
  id: 'charm', name: 'Ward Charm', equipRequires: [], modifiers: [{ id: 'ward', kind: 'trait', traitId: 'warded', when: 'used', duration: { kind: 'time', hours: 3 } }],
};
const items = [ring, salve, charm];
const effects = [regeneration];

const finger: Slot = { id: 'finger', name: 'Finger' };
const humanoid: Body = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'finger' }] });
const hero = { kind: 'entity', id: 'hero' } as const;
const persona = { source: 'world', entityId: 'hero' } as const;
const traitWorld = (instances: readonly ItemInstance[] = []): TraitWorld => ({
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], persona, global: { traits: [], groups: [] },
  owners: [{ id: 'hero', name: 'Hero', traits: [warded], groups: [] }], items, itemInstances: instances,
});
const world: InventorySettleWorld = { items, effects, traits: traitWorld(), persona, entities: [{ id: 'hero' }] };

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger | undefined; now: number }

const start = (): Play => ({
  instances: [], now: 0, ledger: undefined, modifiers: undefined,
  traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: { hero: seedStatBases([stat('health', 10)]) }, ownedTraits: { hero: { chosen: [] } } },
});
function act(play: Play, ...ops: InventoryOp[]): Play {
  let n = play.instances.length;
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items, slots: [finger], bodies: [humanoid] }, source: 'script', newId: () => `c${n++}`, runtimeItems: [] });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now: play.now }, world);
  return { ...play, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers };
}
/** The clock reaches `now` and the Turn Landing's expiry runs, then the inventory settle. */
function advance(play: Play, now: number): Play {
  const tw = traitWorld(play.instances);
  const expired = settleModifiers({ ledger: play.modifiers, entityStats: play.traits.entityStats!, now, expire: true }, { effects, items },
    (id) => entityStatTraitsInForce(play.traits.ownedTraits, tw, id));
  return act({ ...play, now, modifiers: expired.ledger, traits: { ...play.traits, entityStats: expired.entityStats } });
}
const regen = (play: Play) => play.traits.entityStats!.hero[0].regen ?? 0;
const instanceOf = (play: Play, itemId: string) => play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId)!;

describe('an Apply Effect row held while its item is equipped', () => {
  it('holds Regeneration while the ring is worn, past any duration, and ends it on unequip', () => {
    let play = act(start(), { kind: 'gain', itemId: 'ring', quantity: 1, to: hero });
    expect(regen(play)).toBe(0);
    play = act(play, { kind: 'equip', instanceId: instanceOf(play, 'ring').id });
    expect(regen(play)).toBe(2);
    expect(play.modifiers?.hero).toMatchObject([{ origin: { kind: 'effect', effectId: 'regen', held: { itemId: 'ring', when: 'equipped', rowId: 'apply' } }, from: 'hero' }]);
    expect(play.modifiers?.hero[0]).not.toHaveProperty('endsAt');
    play = advance(play, 10);
    expect(regen(play)).toBe(2);
    play = act(play, { kind: 'unequip', instanceId: instanceOf(play, 'ring').id });
    expect(regen(play)).toBe(0);
    expect(play.modifiers).toEqual({});
  });

  it('stands apart from an After Use application of the same Effect', () => {
    let play = act(start(), { kind: 'gain', itemId: 'ring', quantity: 1, to: hero }, { kind: 'gain', itemId: 'salve', quantity: 1, to: hero });
    play = act(play, { kind: 'equip', instanceId: instanceOf(play, 'ring').id });
    play = act(play, { kind: 'use', instanceId: instanceOf(play, 'salve').id });
    expect(regen(play)).toBe(4);
    play = advance(play, 2);
    expect(regen(play)).toBe(2);
    play = act(play, { kind: 'unequip', instanceId: instanceOf(play, 'ring').id });
    expect(regen(play)).toBe(0);
  });
});

describe('a timed trait row', () => {
  it('grants the trait while its copy runs and switches it off at the end', () => {
    let play = act(start(), { kind: 'gain', itemId: 'charm', quantity: 1, to: hero });
    play = act(play, { kind: 'use', instanceId: instanceOf(play, 'charm').id });
    expect(activeOwnedTraitIds(play.traits.ownedTraits ?? {}).hero).toEqual(['warded']);
    expect((play.modifiers?.hero ?? []).map((copy) => [copy.origin.kind, copy.endsAt])).toEqual([['row', 3]]);
    // A plain row is no named Effect, so the Effects tab leaves it out.
    expect(heldEffects(play.modifiers, effects, ['hero'], 0, items)).toEqual([]);
    play = advance(play, 3);
    expect(activeOwnedTraitIds(play.traits.ownedTraits ?? {}).hero ?? []).toEqual([]);
    expect(play.ledger?.firstObtainTraits).toBeUndefined();
  });
});
