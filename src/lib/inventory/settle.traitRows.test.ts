import { describe, expect, it } from 'vitest';
import { settleHeldItems, settleInventory, type InventorySettleWorld } from '.';
import { settleModifiers } from '@/lib/modifierSettle';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import {
  entityStatTraitsInForce, seedStatBases, switchPlayerTrait, type TraitRuntimeState, type TraitWorld,
} from '@/lib/traitRuntime';
import { resolveOwners } from '@/lib/owners';
import type { Effect, Entity, Item, ItemEffectLedger, ItemInstance, ModifierLedger, PlayerStat, Trait, TraitRow } from '@/types';

const stat = (id: string, value: number): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max: 20 } as PlayerStat);
const grants = (traitId: string): TraitRow => ({ id: `g-${traitId}`, kind: 'trait', traitId });
const applies = (effectId: string, power?: number): TraitRow => ({ id: `e-${effectId}`, kind: 'effect', effectId, ...(power !== undefined && { power }) });
const trait = (id: string, modifiers: TraitRow[] = [], more: Partial<Trait> = {}): Trait =>
  ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers, playerToggle: true, ...more });

const regeneration: Effect = {
  id: 'regen', name: 'Regeneration', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'rr', kind: 'stat', statId: 'health', facet: 'regen', amount: 2 }],
};
/** An Effect whose trait row grants back the trait that holds it. */
const echo: Effect = { id: 'echo', name: 'Echo', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'er', kind: 'trait', traitId: 'caller' }] };
const effects = [regeneration, echo];
const fang: Item = { id: 'fang', name: 'Wolf Fang', equipRequires: [], modifiers: [{ id: 'f', kind: 'trait', traitId: 'howl', when: 'owned' }] };
const items = [fang];

const wolfTraits = [
  trait('pack', [grants('howl')]),
  trait('howl', [grants('pack')]),
  trait('alpha', [grants('beta')]),
  trait('beta', [grants('gamma')]),
  trait('gamma'),
  trait('mirror', [grants('mirror')]),
  trait('troll', [applies('regen', 1.5)]),
  trait('caller', [applies('echo')]),
  trait('auto', [], { mode: 'alwaysOn' }),
  trait('lonely', [grants('auto'), grants('missing')]),
  trait('armed', [applies('regen')], { requires: [{ all: [{ kind: 'item', id: 'fang', status: 'owned' }] }] }),
];
const heroTraits = [trait('scent'), trait('warm', [applies('regen')])];
const blessed = trait('blessed', [grants('scent'), applies('regen')]);

const persona = { source: 'world', entityId: 'hero' } as const;
const traitWorld = (instances: readonly ItemInstance[] = [], wolfTree: Trait[] = wolfTraits): TraitWorld => ({
  traits: [blessed], groups: [], entities: [{ id: 'hero', name: 'Hero' }, { id: 'wolf', name: 'Wolf' }], persona,
  global: { traits: [blessed], groups: [] },
  owners: [
    { id: 'hero', name: 'Hero', traits: heroTraits, groups: [] },
    { id: 'wolf', name: 'Wolf', traits: wolfTree, groups: [] },
  ],
  items, itemInstances: instances,
});
const world = (): InventorySettleWorld => ({ items, effects, traits: traitWorld(), persona, entities: [{ id: 'hero' }, { id: 'wolf' }] });

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger | undefined; now: number; log: string[] }

const start = (): Play => ({
  instances: [], now: 0, ledger: undefined, modifiers: undefined, log: [],
  traits: {
    stats: [], traits: [], disabledTraitIds: [], appliedValues: {},
    entityStats: { hero: seedStatBases([stat('health', 10)]), wolf: seedStatBases([stat('health', 10)]) },
    ownedTraits: { hero: { chosen: [] }, wolf: { chosen: [] } },
  },
});
const settle = (play: Play, traits: TraitRuntimeState, instances = play.instances): Play => {
  const settled = settleInventory({ instances, previous: play.instances, traits, ledger: play.ledger, modifiers: play.modifiers, now: play.now }, world());
  return { ...play, instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: settled.log };
};
/** The player's switch, then the settle play runs after it. `ownerId` undefined switches a global trait. */
function flip(play: Play, traitId: string, on: boolean, ownerId?: string): Play {
  const switched = switchPlayerTrait(play.traits, traitId, on, traitWorld(play.instances), (t) => t.name, ownerId);
  if (!switched) throw new Error(`switch of ${traitId} refused`);
  return settle(play, switched.state);
}
function advance(play: Play, now: number): Play {
  const tw = traitWorld(play.instances);
  const expired = settleModifiers({ ledger: play.modifiers, entityStats: play.traits.entityStats!, now, expire: true }, { effects, items },
    (id) => entityStatTraitsInForce(play.traits.ownedTraits, tw, id));
  return settle({ ...play, now, modifiers: expired.ledger }, { ...play.traits, entityStats: expired.entityStats });
}
/** The owner's traits in force, less the Automatic one, which is on by its mode. */
const on = (play: Play, ownerId: string) => (activeOwnedTraitIds(play.traits.ownedTraits ?? {})[ownerId] ?? []).filter((id) => id !== 'auto').sort();
const regen = (play: Play, holderId: string) => play.traits.entityStats![holderId][0].regen ?? 0;

describe('a trait row on an entity trait', () => {
  it('grants its trait while the source holds, and takes it away when the source goes off', () => {
    let play = flip(start(), 'alpha', true, 'wolf');
    expect(on(play, 'wolf')).toEqual(['alpha', 'beta', 'gamma']);
    expect(play.log).toContain("Trait switched on: Wolf's Beta (by Wolf's Alpha)");
    play = flip(play, 'alpha', false, 'wolf');
    expect(on(play, 'wolf')).toEqual([]);
    expect(play.log).toEqual(["Trait switched off: Wolf's Beta (by Wolf's Alpha)", "Trait switched off: Wolf's Gamma (by Wolf's Beta)"]);
  });

  it('keeps a trait another source still grants', () => {
    let play = settle(start(), start().traits, [{ id: 'c0', item: { kind: 'item', itemId: 'fang' }, quantity: 1, where: { kind: 'entity', id: 'wolf' } } as ItemInstance]);
    play = flip(play, 'troll', true, 'wolf');
    expect(on(play, 'wolf')).toEqual(['howl', 'pack', 'troll']);
    play = settle(play, play.traits, []);
    expect(on(play, 'wolf')).toEqual(['troll']);
  });

  it('holds a ring only while a root reaches it', () => {
    let play = flip(start(), 'pack', true, 'wolf');
    expect(on(play, 'wolf')).toEqual(['howl', 'pack']);
    play = flip(play, 'pack', false, 'wolf');
    expect(on(play, 'wolf')).toEqual([]);
  });

  it('settles a trait that grants itself', () => {
    let play = flip(start(), 'mirror', true, 'wolf');
    expect(on(play, 'wolf')).toEqual(['mirror']);
    play = flip(play, 'mirror', false, 'wolf');
    expect(on(play, 'wolf')).toEqual([]);
    expect(play.log.some((line) => line.startsWith('Inventory settle stopped'))).toBe(false);
  });

  it('skips an Automatic or missing trait with a diagnostic', () => {
    const play = flip(start(), 'lonely', true, 'wolf');
    expect(on(play, 'wolf')).toEqual(['lonely']);
    expect(play.log).toEqual(expect.arrayContaining(['Trait Lonely: trait Auto is Automatic', 'Trait Lonely: owner wolf has no trait missing']));
  });
});

describe('an Apply Effect row on an entity trait', () => {
  it('holds the Effect Copy on the entity at its power while the trait holds, past any duration', () => {
    let play = flip(start(), 'troll', true, 'wolf');
    expect(regen(play, 'wolf')).toBe(3);
    expect(regen(play, 'hero')).toBe(0);
    expect(play.modifiers?.wolf).toMatchObject([{
      origin: { kind: 'effect', effectId: 'regen', held: { when: 'trait', ownerId: 'wolf', traitId: 'troll', rowId: 'e-regen' } }, power: 1.5,
    }]);
    expect(play.modifiers?.wolf[0]).not.toHaveProperty('endsAt');
    play = advance(play, 10);
    expect(regen(play, 'wolf')).toBe(3);
    play = flip(play, 'troll', false, 'wolf');
    expect(regen(play, 'wolf')).toBe(0);
    expect(play.modifiers).toEqual({});
  });

  it('survives the load that brings item-held copies in line', () => {
    const play = flip(start(), 'troll', true, 'wolf');
    const loaded = settleHeldItems(
      { instances: [], entityStats: play.traits.entityStats!, modifiers: play.modifiers, now: 0 }, { items, effects, entities: [{ id: 'wolf' }] },
      (id) => entityStatTraitsInForce(play.traits.ownedTraits, traitWorld(), id),
    );
    expect(loaded.ledger).toEqual(play.modifiers);
    expect(loaded.entityStats.wolf[0].regen).toBe(3);
  });

  it('ends in the same settle as a gate that turns its trait off', () => {
    const fangOwned = [{ id: 'c0', item: { kind: 'item', itemId: 'fang' }, quantity: 1, where: { kind: 'entity', id: 'wolf' } } as ItemInstance];
    let play = settle(start(), start().traits, fangOwned);
    play = flip(play, 'armed', true, 'wolf');
    expect(regen(play, 'wolf')).toBe(2);
    play = settle(play, play.traits, []);
    expect(on(play, 'wolf')).toEqual([]);
    expect(regen(play, 'wolf')).toBe(0);
    expect(play.modifiers).toEqual({});
  });

  it('ends with its trait when the Effect grants that trait back', () => {
    let play = flip(start(), 'caller', true, 'wolf');
    expect(play.modifiers?.wolf).toHaveLength(1);
    play = flip(play, 'caller', false, 'wolf');
    expect(on(play, 'wolf')).toEqual([]);
    expect(play.modifiers).toEqual({});
  });
});

describe('the log of a trait-row grant', () => {
  it('points each grant at its own line', () => {
    const chosen = start().traits;
    const settled = settleInventory({ instances: [], traits: { ...chosen, ownedTraits: { ...chosen.ownedTraits, wolf: { chosen: ['alpha'] } } }, ledger: undefined, modifiers: undefined, now: 0 }, world());
    expect(settled.grantLines.map(({ traitId, at }) => [traitId, settled.log[at]])).toEqual([
      ['beta', "Trait switched on: Wolf's Beta (by Wolf's Alpha)"], ['gamma', "Trait switched on: Wolf's Gamma (by Wolf's Beta)"],
    ]);
  });

  it('names no source when the granting trait is Hidden', () => {
    const shrouded = traitWorld([], [trait('shroud', [grants('veil')], { mode: 'hidden' }), trait('veil')]);
    const begun = start();
    const settled = settleInventory(
      { instances: [], traits: { ...begun.traits, ownedTraits: { wolf: { chosen: ['shroud'] } } }, ledger: undefined, modifiers: undefined, now: 0 },
      { ...world(), traits: shrouded },
    );
    expect(activeOwnedTraitIds(settled.traits.ownedTraits ?? {}).wolf).toEqual(['shroud', 'veil']);
    expect(settled.log).toEqual(["Trait switched on: Wolf's Veil"]);
  });
});

describe('a Link override of the rows', () => {
  it('grants and holds what the override names, not what the original does', () => {
    const original = trait('oath', [grants('vow')]);
    const overridden: TraitRow[] = [grants('zeal'), applies('regen')];
    const knight: Entity = {
      id: 'knight', name: 'Knight', traits: [trait('vow'), trait('zeal')],
      traitLinks: [{
        id: 'l-oath', originalId: 'oath', kind: 'trait', originalName: 'Oath', groupId: null, order: 0,
        overrides: { oath: { modifiers: { value: overridden, blueprint: original.modifiers } } },
      }],
    };
    const resolved = resolveOwners({ traits: [original], traitGroups: [], entities: [knight] }, persona);
    const tw: TraitWorld = {
      traits: [original], groups: [], entities: [{ id: 'knight', name: 'Knight' }], persona, global: { traits: [], groups: [] },
      owners: resolved.owners, items, itemInstances: [],
    };
    const settled = settleInventory({
      instances: [], ledger: undefined, modifiers: undefined, now: 0,
      traits: {
        stats: [], traits: [], disabledTraitIds: [], appliedValues: {},
        entityStats: { knight: seedStatBases([stat('health', 10)]) }, ownedTraits: { knight: { chosen: ['oath'] } },
      },
    }, { items, effects, traits: tw, persona, entities: [{ id: 'knight' }] });
    expect(activeOwnedTraitIds(settled.traits.ownedTraits ?? {}).knight).toEqual(['oath', 'zeal']);
    expect(settled.traits.entityStats!.knight[0].regen).toBe(2);
  });
});

describe('rows on a world trait', () => {
  it("grant from the played entity's tree and hold the Effect on the played persona", () => {
    let play = flip(start(), 'blessed', true);
    expect(on(play, 'hero')).toEqual(['scent']);
    expect(regen(play, 'hero')).toBe(2);
    expect(regen(play, 'wolf')).toBe(0);
    play = flip(play, 'blessed', false);
    expect(on(play, 'hero')).toEqual([]);
    expect(regen(play, 'hero')).toBe(0);
  });
});

describe("an Apply Effect row on the played entity's own trait", () => {
  it('holds the Effect on the played entity while the trait holds', () => {
    let play = flip(start(), 'warm', true, 'hero');
    expect(regen(play, 'hero')).toBe(2);
    expect(play.modifiers?.hero).toMatchObject([{ origin: { held: { when: 'trait', ownerId: 'hero', traitId: 'warm' } } }]);
    play = flip(play, 'warm', false, 'hero');
    expect(regen(play, 'hero')).toBe(0);
  });
});
