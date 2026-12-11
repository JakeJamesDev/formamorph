import { describe, expect, it } from 'vitest';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { bodyFixture } from '@/test/bodyFixture';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { EntityStatValues, Item, ItemEffectLedger, ItemInstance, ModifierLedger, PersonaRef, PlayerStat } from '@/types';

const stat = (id: string, value: number): PlayerStat => ({ id, name: id, value, min: 0, max: 20 } as PlayerStat);
const you = { kind: 'you' } as const;
const entities = [{ id: 'lib' }, { id: 'custom', customPersona: true }];
const libraryPersona: PersonaRef = { source: 'library', entityId: 'lib' };
const worldPersona: PersonaRef = { source: 'world', entityId: 'lib' };

const row = (id: string, statId: string, when: Item['modifiers'][number]['when'], amount = 3): Item['modifiers'][number] => ({ id, kind: 'stat', statId, facet: 'value', amount, when });
const items: Item[] = [
  { id: 'charm', name: 'Charm', equipRequires: [], modifiers: [row('r', 'grit', 'owned')] },
  { id: 'both', name: 'Both', equipRequires: [], modifiers: [row('r', 'luck', 'owned', 2)] },
  { id: 'twin', name: 'Twin', equipRequires: [], modifiers: [row('a', 'grit', 'owned'), row('b', 'wit', 'owned', 5)] },
  { id: 'band', name: 'Band', slotRule: { mode: 'either', slotIds: ['finger'] }, equipRequires: [], modifiers: [row('e', 'grit', 'equipped')] },
  { id: 'tonic', name: 'Tonic', equipRequires: [], modifiers: [row('u', 'grit', 'used', 4)] },
  { id: 'relic', name: 'Relic', equipRequires: [], modifiers: [row('f', 'grit', 'firstObtain', 6)] },
];

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger | undefined; log: string[] }
const start = (persona: PersonaRef, entityStats: EntityStatValues): { play: Play; world: InventorySettleWorld } => {
  const tw: TraitWorld = {
    traits: [], groups: [], entities: [{ id: 'lib', name: 'Lib' }, { id: 'custom', name: 'Custom' }], persona, global: { traits: [], groups: [] },
    owners: [], items, itemInstances: [],
  };
  return {
    world: { items, effects: [], traits: tw, persona, entities },
    play: {
      instances: [], ledger: undefined, modifiers: undefined, log: [],
      traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats, ownedTraits: {} },
    },
  };
};
const run = (world: InventorySettleWorld, play: Play, ...ops: InventoryOp[]): Play => {
  let n = play.instances.length;
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items, slots: [{ id: 'finger', name: 'Finger' }], bodies: [bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'finger' }] })] }, source: 'script', newId: () => `c${n++}`, runtimeItems: [] });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now: 0 }, world);
  return { instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: settled.log };
};
const value = (play: Play, owner: string, statId: string) => play.traits.entityStats![owner].find((s) => s.id === statId)?.value;
const stats = (entries: Record<string, PlayerStat[]>): EntityStatValues => Object.fromEntries(Object.entries(entries).map(([id, list]) => [id, seedStatBases(list)]));
const noStatReport = (play: Play) => play.log.filter((line) => /has no stat/.test(line));
const instanceOf = (play: Play, itemId: string) => play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId)!;

describe('an item row on the player under a library persona', () => {
  const both = () => start(libraryPersona, stats({ lib: [stat('luck', 5)], custom: [stat('grit', 5), stat('luck', 5)] }));

  it("moves the Custom Persona entity's stat when the library entity holds stats without it", () => {
    const { play, world } = both();
    const held = run(world, play, { kind: 'gain', itemId: 'charm', quantity: 1, to: you });
    expect(value(held, 'custom', 'grit')).toBe(8);
    expect(noStatReport(held)).toEqual([]);
  });

  it("moves the library entity's stat when both own the id", () => {
    const { play, world } = both();
    const held = run(world, play, { kind: 'gain', itemId: 'both', quantity: 1, to: you });
    expect(value(held, 'lib', 'luck')).toBe(7);
    expect(value(held, 'custom', 'luck')).toBe(5);
  });

  it('splits one item across both entities per row and reverses each when dropped', () => {
    const { play, world } = start(libraryPersona, stats({ lib: [stat('wit', 5)], custom: [stat('grit', 5)] }));
    const held = run(world, play, { kind: 'gain', itemId: 'twin', quantity: 1, to: you });
    expect([value(held, 'custom', 'grit'), value(held, 'lib', 'wit')]).toEqual([8, 10]);
    const gone = run(world, held, { kind: 'lose', instanceId: instanceOf(held, 'twin').id });
    expect([value(gone, 'custom', 'grit'), value(gone, 'lib', 'wit')]).toEqual([5, 5]);
  });

  it("moves the Custom Persona entity's stat while the item is equipped, and reverses it on unequip", () => {
    const { play, world } = both();
    const held = run(world, play, { kind: 'gain', itemId: 'band', quantity: 1, to: you });
    expect(value(held, 'custom', 'grit')).toBe(5);
    const worn = run(world, held, { kind: 'equip', instanceId: instanceOf(held, 'band').id });
    expect(value(worn, 'custom', 'grit')).toBe(8);
    expect(noStatReport(worn)).toEqual([]);
    expect(value(run(world, worn, { kind: 'unequip', instanceId: instanceOf(worn, 'band').id }), 'custom', 'grit')).toBe(5);
  });

  it("moves the Custom Persona entity's stat for an After Use row", () => {
    const { play, world } = both();
    let next = run(world, play, { kind: 'gain', itemId: 'tonic', quantity: 1, to: you });
    next = run(world, next, { kind: 'use', instanceId: instanceOf(next, 'tonic').id });
    expect(value(next, 'custom', 'grit')).toBe(9);
    expect(noStatReport(next)).toEqual([]);
  });

  it("moves the Custom Persona entity's stat for a First Obtain row", () => {
    const { play, world } = both();
    const next = run(world, play, { kind: 'gain', itemId: 'relic', quantity: 1, to: you });
    expect(value(next, 'custom', 'grit')).toBe(11);
    expect(noStatReport(next)).toEqual([]);
  });

  it('still reports a stat no played entity owns', () => {
    const { play, world } = start(libraryPersona, stats({ lib: [stat('luck', 5)], custom: [stat('luck', 5)] }));
    expect(noStatReport(run(world, play, { kind: 'gain', itemId: 'charm', quantity: 1, to: you }))).toHaveLength(1);
  });
});

describe('an item row on the player of a world persona', () => {
  it('moves the one played entity as before', () => {
    const { play, world } = start(worldPersona, stats({ lib: [stat('grit', 5)] }));
    const held = run(world, play, { kind: 'gain', itemId: 'charm', quantity: 1, to: you });
    expect(value(held, 'lib', 'grit')).toBe(8);
    expect(noStatReport(held)).toEqual([]);
  });
});
