import { describe, expect, it } from 'vitest';
import { bundledWorldText } from '@/test/bundledWorldFiles';
import { migrateWorld } from './version';
import { applyInventoryOps, settleInventory, type InventoryOp } from './inventory';
import { settleModifiers } from './modifierSettle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from './traitRuntime';
import type { ItemEffectLedger, ItemInstance, ModifierLedger, PlayerStat, World } from '@/types';

// Emberwatch's item rows through a fixed sequence of gains, uses, losses and turns. The expected numbers are the ones the
// item rows gave before they became Modifier rows: While Owned bounds with the cap carry (Q110), First Obtain once, After
// Use Instant, and the Ember Ash Tea Effect for 8 hours.
const world: World = migrateWorld(JSON.parse(bundledWorldText('emberwatch')));
const items = world.items ?? [];
const effects = world.effects ?? [];
const itemId = (name: string) => items.find((item) => item.name === name)!.id;
const hero = { kind: 'entity', id: 'hero' } as const;
const traitWorld: TraitWorld = {
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], global: { traits: [], groups: [] },
  owners: [{ id: 'hero', name: 'Hero', traits: [], groups: [] }], items,
};
const settleWorld = { items, effects, traits: traitWorld, entities: [{ id: 'hero' }] };

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger | undefined; now: number }

function act(play: Play, ...ops: InventoryOp[]): Play {
  let n = play.instances.length;
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items }, source: 'script', newId: () => `c${n++}`, runtimeItems: [] });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now: play.now }, settleWorld);
  return { ...play, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers };
}
/** The turns pass to `now`: the Turn Landing's expiry, then the settle. */
function turnsTo(play: Play, now: number): Play {
  const expired = settleModifiers({ ledger: play.modifiers, entityStats: play.traits.entityStats!, now, expire: true }, { effects, items }, () => []);
  return act({ ...play, now, modifiers: expired.ledger, traits: { ...play.traits, entityStats: expired.entityStats } });
}
const instanceOf = (play: Play, name: string) => play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId(name))!;
const gain = (name: string): InventoryOp => ({ kind: 'gain', itemId: itemId(name), quantity: 1, to: hero });
const read = (play: Play, id: string) => {
  const found = play.traits.entityStats!.hero.find((s) => s.id === id)!;
  return { value: found.value, max: found.max, regen: found.regen ?? 0 };
};
const hurt = (play: Play, id: string, value: number): Play => ({
  ...play, traits: { ...play.traits, entityStats: { hero: play.traits.entityStats!.hero.map((s) => (s.id === id ? { ...s, value } : s)) } },
});

describe('the emberwatch items through a fixed play sequence', () => {
  it('moves Health and Faith as its rows always have', () => {
    let play: Play = {
      instances: [], ledger: undefined, modifiers: undefined, now: 0,
      traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: { hero: seedStatBases(world.stats as PlayerStat[]) }, ownedTraits: {} },
    };
    expect([read(play, 'health'), read(play, 'faith')]).toEqual([{ value: 100, max: 100, regen: 2 }, { value: 50, max: 100, regen: 3 }]);

    // While Owned: Max Health +10 carries Health resting at its cap; Max Faith -10.
    play = act(play, gain('Oath Ring of the King\'s Guard'));
    expect([read(play, 'health'), read(play, 'faith')]).toEqual([{ value: 110, max: 110, regen: 2 }, { value: 50, max: 90, regen: 3 }]);
    // On First Obtain: Faith -5, once.
    play = act(play, gain('Old King\'s Coin'));
    expect(read(play, 'faith').value).toBe(45);
    // After Use, Instant: Health +30.
    play = act(hurt(play, 'health', 40), gain('Healing Draught'));
    play = act(play, { kind: 'use', instanceId: instanceOf(play, 'Healing Draught').id });
    expect(read(play, 'health').value).toBe(70);
    // The tea's Effect raises Faith Regen by 3 for 8 hours.
    play = act(play, gain('Ember Ash Tea'));
    play = act(play, { kind: 'use', instanceId: instanceOf(play, 'Ember Ash Tea').id });
    expect(read(play, 'faith').regen).toBe(6);
    play = turnsTo(play, 7.5);
    expect(read(play, 'faith').regen).toBe(6);
    play = turnsTo(play, 8);
    expect(read(play, 'faith').regen).toBe(3);
    // Losing the ring gives back its bounds and the carry it recorded.
    play = act(play, { kind: 'lose', instanceId: instanceOf(play, 'Oath Ring of the King\'s Guard').id });
    expect([read(play, 'health'), read(play, 'faith')]).toEqual([{ value: 60, max: 100, regen: 2 }, { value: 45, max: 100, regen: 3 }]);
    // A second coin is no first obtain.
    play = act(play, { kind: 'lose', instanceId: instanceOf(play, 'Old King\'s Coin').id });
    play = act(play, gain('Old King\'s Coin'));
    expect(read(play, 'faith').value).toBe(45);
    expect(play.modifiers).toEqual({});
  });
});
