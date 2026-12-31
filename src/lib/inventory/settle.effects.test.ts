import { describe, expect, it } from 'vitest';
import { scriptCalls } from '@/lib/inventory/scriptCalls';
import { effectTraitOwnerOf, wantedGrants } from './grants';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import { settleModifiers } from '@/lib/modifierSettle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Effect, ModifierLedger, Item, ItemInstance, ItemEffectLedger, PlayerStat, Trait } from '@/types';

const stat = (id: string, value: number, max = 10): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max } as PlayerStat);
const trait = (id: string, over: Partial<Trait> = {}): Trait => ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers: [], playerToggle: true, ...over });

const might: Effect = {
  id: 'might', name: 'Might', description: '', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'm1', kind: 'stat', statId: 'strength', facet: 'value', amount: 2 }, { id: 'm2', kind: 'trait', traitId: 'emboldened' }],
};
const omen: Effect = { id: 'omen', name: 'Omen', description: '', duration: { kind: 'permanent' }, modifiers: [{ id: 'o1', kind: 'trait', traitId: 'fated' }] };
const tonic: Item = { id: 'tonic', name: 'Tonic', modifiers: [{ id: 'a', kind: 'effect', effectId: 'might', when: 'used' }], equipRequires: [] };
const draught: Item = {
  id: 'draught', name: 'Draught', modifiers: [{ id: 'b', kind: 'effect', effectId: 'might', duration: { kind: 'time', hours: 6 }, when: 'used' }], equipRequires: [],
};
const charm: Item = { id: 'charm', name: 'Charm', modifiers: [{ id: 'c', kind: 'effect', effectId: 'omen', when: 'used' }], equipRequires: [] };
const items = [tonic, draught, charm];

// Automatic, and off while its gate fails, so only a grant could turn it on.
const fated = trait('fated', { mode: 'alwaysOn', requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 99, unit: 'raw' }] }] });
const owners = [{ id: 'hero', name: 'Hero', traits: [trait('emboldened'), fated], groups: [] }];
const traitWorld: TraitWorld = {
  traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], persona: { source: 'world', entityId: 'hero' },
  global: { traits: [], groups: [] }, owners, items, itemInstances: [],
};
const world: InventorySettleWorld = { items, effects: [might, omen], traits: traitWorld };

interface Play { instances: readonly ItemInstance[]; traits: TraitRuntimeState; ledger: ItemEffectLedger | undefined; modifiers: ModifierLedger; log: string[] }

const start = (): Play => ({
  instances: [],
  traits: { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: { hero: seedStatBases([stat('strength', 5)]) }, ownedTraits: { hero: { chosen: [] } } },
  ledger: undefined, modifiers: {}, log: [],
});

/** The validator, then the inventory settle at story hour `now`, as a panel use does. */
function act(play: Play, ops: InventoryOp[], now = 0): Play {
  let n = play.instances.length;
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items }, source: 'script', newId: () => `c${n++}`, runtimeItems: [] });
  const settled = settleInventory({ instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, itemUses, now }, world);
  return { instances: settled.instances, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, log: settled.log };
}
const gain = (itemId: string): InventoryOp => ({ kind: 'gain', itemId, quantity: 1, to: { kind: 'entity', id: 'hero' } });
const use = (play: Play, itemId: string): InventoryOp =>
  ({ kind: 'use', instanceId: play.instances.find((c) => c.item.kind === 'item' && c.item.itemId === itemId)!.id });
const strength = (play: Play) => play.traits.entityStats!.hero.find((s) => s.id === 'strength')!.value;
const on = (play: Play) => activeOwnedTraitIds(play.traits.ownedTraits ?? {}).hero ?? [];

describe('an item use that applies an Effect', () => {
  it('puts an Effect Copy on the owner, moves its stat, holds its trait and logs the start', () => {
    let play = act(start(), [gain('tonic'), gain('tonic')]);
    play = act(play, [use(play, 'tonic')], 3);
    expect(play.modifiers.hero).toEqual([{ copyId: 'hero:might:3', origin: { kind: 'effect', effectId: 'might' }, startedAt: 3, endsAt: 5, from: 'hero', values: { strength: 2 }, itemId: 'tonic' }]);
    expect(strength(play)).toBe(7);
    expect(on(play)).toEqual(['emboldened']);
    expect(play.log.slice(0, 2)).toEqual(['Might started', 'Might: Strength +2']);
  });

  it('puts a use from `you` on the played entity that holds the stats', () => {
    let play = act(start(), [{ kind: 'gain', itemId: 'tonic', quantity: 1, to: { kind: 'you' } }]);
    play = act(play, [use(play, 'tonic')]);
    expect(Object.keys(play.modifiers)).toEqual(['hero']);
    expect(strength(play)).toBe(7);
  });

  it('refreshes the timer on a second use, without a second +2', () => {
    let play = act(start(), [gain('tonic'), gain('tonic')]);
    play = act(play, [use(play, 'tonic')], 0);
    play = act(play, [use(play, 'tonic')], 1);
    expect(play.modifiers.hero).toHaveLength(1);
    expect(play.modifiers.hero[0].endsAt).toBe(3);
    expect(strength(play)).toBe(7);
  });

  describe('with a stronger dose already held', () => {
    const strong = (play: Play): Play => {
      const settled = settleInventory({
        instances: play.instances, previous: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, now: 0,
        calls: scriptCalls([], [{ kind: 'apply', effectId: 'might', holder: { kind: 'you' }, power: 2 }]),
      }, world);
      return { ...play, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers };
    };

    it('logs that an item\'s weaker dose was too weak', () => {
      const play = strong(act(start(), [gain('tonic')]));
      expect(act(play, [use(play, 'tonic')], 1).log).toEqual(['Might was too weak to apply']);
    });

    it('logs that a script\'s weaker dose was too weak', () => {
      const play = strong(start());
      const settled = settleInventory({
        instances: [], traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, now: 1,
        calls: scriptCalls([], [{ kind: 'apply', effectId: 'might', holder: { kind: 'you' } }]),
      }, world);
      expect(settled.log).toEqual(['Might was too weak to apply']);
    });

    it.each([
      ['an unidentified', { state: { unidentified: true as const } }, 'Murky Vial was too weak to apply'],
      ['a hidden', { visibility: 'hidden' as const }, 'An item was too weak to apply'],
    ])('keeps %s item\'s cover name', (_label, face, line) => {
      const covered = { ...tonic, unidentifiedName: 'Murky Vial' };
      const play = strong(act(start(), [gain('tonic')]));
      const instances = play.instances.map((one) => ({ ...one, ...face }));
      const settled = settleInventory({
        instances, previous: instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers, now: 1,
        itemUses: applyInventoryOps(instances, [use(play, 'tonic')], { world: { items }, source: 'script', newId: () => 'n', runtimeItems: [] }).itemUses,
      }, { ...world, items: [covered, draught, charm] });
      expect(settled.log).toEqual([line]);
    });
  });

  it('takes the row\'s duration override', () => {
    let play = act(start(), [gain('draught')]);
    play = act(play, [use(play, 'draught')], 1);
    expect(play.modifiers.hero[0].endsAt).toBe(7);
  });

  it('keeps holding the trait through a later settle with no use', () => {
    let play = act(start(), [gain('tonic')]);
    play = act(play, [use(play, 'tonic')]);
    const again = settleInventory({ instances: play.instances, traits: play.traits, ledger: play.ledger, modifiers: play.modifiers }, world);
    expect(activeOwnedTraitIds(again.traits.ownedTraits ?? {}).hero).toEqual(['emboldened']);
    expect(again.modifiers).toEqual(play.modifiers);
  });

  it('lands a script write on `you` on the played entity, its trait held as an item use holds it', () => {
    const play = start();
    const settled = settleInventory({
      instances: [], traits: play.traits, ledger: undefined, modifiers: {}, now: 4,
      calls: scriptCalls([], [{ kind: 'apply', effectId: 'might', holder: { kind: 'you' }, duration: { kind: 'time', hours: 1 } }]),
    }, world);
    expect(settled.modifiers.hero).toEqual([{ copyId: 'hero:might:4', origin: { kind: 'effect', effectId: 'might' }, startedAt: 4, endsAt: 5, values: { strength: 2 } }]);
    expect(activeOwnedTraitIds(settled.traits.ownedTraits ?? {}).hero).toEqual(['emboldened']);
    expect(settled.log.slice(0, 2)).toEqual(['Might started', 'Might: Strength +2']);
    const removed = settleInventory({
      instances: [], traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, now: 4.5,
      calls: scriptCalls([], [{ kind: 'remove', effectId: 'might', holder: { kind: 'entity', id: 'hero' } }]),
    }, world);
    expect(removed.modifiers).toEqual({});
    expect(removed.traits.entityStats!.hero.find((s) => s.id === 'strength')!.value).toBe(5);
    expect(activeOwnedTraitIds(removed.traits.ownedTraits ?? {}).hero ?? []).toEqual([]);
  });

  it('applies at the row\'s power, from the item\'s user', () => {
    const elixir: Item = { ...tonic, id: 'elixir', name: 'Elixir', modifiers: [{ id: 'e', kind: 'effect', effectId: 'might', power: 2, when: 'used' }] };
    const strong = { ...world, items: [...items, elixir] };
    const [held] = applyInventoryOps([], [gain('elixir')], { world: { items: strong.items }, source: 'script', newId: () => 'c0', runtimeItems: [] }).instances;
    const { instances, itemUses } = applyInventoryOps([held], [{ kind: 'use', instanceId: 'c0' }], { world: { items: strong.items }, source: 'script', newId: () => 'c1', runtimeItems: [] });
    const settled = settleInventory({ instances, previous: [held], traits: start().traits, ledger: undefined, modifiers: {}, itemUses, now: 0 }, strong);
    expect(settled.modifiers.hero[0]).toMatchObject({ power: 2, from: 'hero', values: { strength: 4 } });
  });

  it('lands a script apply\'s power and source, the source on its stat owner', () => {
    const settled = settleInventory({
      instances: [], traits: start().traits, ledger: undefined, modifiers: {}, now: 0,
      calls: scriptCalls([], [{ kind: 'apply', effectId: 'might', holder: { kind: 'entity', id: 'hero' }, power: 1.5, from: { kind: 'you' } }]),
    }, world);
    expect(settled.modifiers.hero[0]).toMatchObject({ power: 1.5, from: 'hero', values: { strength: 3 } });
  });

  it('grants an Instant Effect\'s trait for good, kept through later settles', () => {
    const settled = settleInventory({
      instances: [], traits: start().traits, ledger: undefined, modifiers: {}, now: 0,
      calls: scriptCalls([], [{ kind: 'apply', effectId: 'might', holder: { kind: 'entity', id: 'hero' }, duration: { kind: 'instant' } }]),
    }, world);
    expect(settled.modifiers).toEqual({});
    expect(settled.ledger?.firstObtainTraits).toEqual({ hero: ['emboldened'] });
    expect(activeOwnedTraitIds(settled.traits.ownedTraits ?? {}).hero).toEqual(['emboldened']);
    expect(settled.traits.entityStats!.hero.find((s) => s.id === 'strength')!.value).toBe(7);
    const later = settleInventory({ instances: [], traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, now: 50 }, world);
    expect(activeOwnedTraitIds(later.traits.ownedTraits ?? {}).hero).toEqual(['emboldened']);
  });

  it('refuses an Instant Effect\'s Automatic trait row with a diagnostic', () => {
    const settled = settleInventory({
      instances: [], traits: start().traits, ledger: undefined, modifiers: {}, now: 0,
      calls: scriptCalls([], [{ kind: 'apply', effectId: 'omen', holder: { kind: 'entity', id: 'hero' }, duration: { kind: 'instant' } }]),
    }, world);
    expect(settled.ledger?.firstObtainTraits).toBeUndefined();
    expect(settled.log).toContain('Effect Omen: trait Fated is Automatic');
  });

  it('writes a held row\'s diagnostic once for a run with calls in several groups', () => {
    const holder = { kind: 'entity', id: 'hero' } as const;
    const omened = act(act(start(), [gain('charm')]), [{ kind: 'use', instanceId: 'c0' }]);
    const settled = settleInventory({
      instances: [], traits: omened.traits, ledger: omened.ledger, modifiers: omened.modifiers, now: 0,
      calls: scriptCalls([{ kind: 'unequip', instanceId: 'c0' }], [
        { kind: 'apply', effectId: 'might', holder, itemCallsBefore: 0 }, { kind: 'remove', effectId: 'might', holder, itemCallsBefore: 1 },
      ]),
    }, world);
    const line = 'Effect Omen: trait Fated is Automatic';
    expect(settled.log.filter((each) => each === line)).toHaveLength(1);
    expect(settled.notes.filter((each) => each === line)).toHaveLength(1);
  });

  it('switches on a trait whose gate the same Effect opens, and logs it as that grant', () => {
    const sturdy = trait('sturdy', { requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 7, unit: 'raw' }] }] });
    const brawn: Effect = { ...might, id: 'brawn', name: 'Brawn', modifiers: [might.modifiers[0], { id: 'b2', kind: 'trait', traitId: 'sturdy' }] };
    const settled = settleInventory({
      instances: [], traits: start().traits, ledger: undefined, modifiers: {}, now: 0,
      calls: scriptCalls([], [{ kind: 'apply', effectId: 'brawn', holder: { kind: 'entity', id: 'hero' } }]),
    }, { ...world, effects: [brawn], traits: { ...traitWorld, owners: [{ ...owners[0], traits: [sturdy] }] } });
    expect(settled.log).toEqual(['Brawn started', 'Brawn: Strength +2', 'Trait switched on: Sturdy']);
    expect(settled.grantLines).toEqual([{ ownerId: 'hero', traitId: 'sturdy', on: true, at: 2 }]);
  });

  it('refuses an Automatic trait row with a diagnostic', () => {
    let play = act(start(), [gain('charm')]);
    play = act(play, [use(play, 'charm')]);
    expect(play.modifiers.hero[0]).toMatchObject({ origin: { effectId: 'omen' } });
    expect(play.log).toContain('Effect Omen: trait Fated is Automatic');
  });
});

describe('a `you` use whose Effect trait sits in another played entity\'s tree', () => {
  // A library persona holds the trait; the Custom Persona entity holds the stats.
  const splitTraits: TraitWorld = {
    ...traitWorld, persona: { source: 'library', entityId: 'me' }, entities: [{ id: 'body', name: 'Body', customPersona: true }],
    owners: [{ id: 'me', name: 'Me', traits: [trait('emboldened')], groups: [] }, { id: 'body', name: 'Body', traits: [], groups: [] }],
  };
  const split: InventorySettleWorld = { ...world, traits: splitTraits, entities: splitTraits.entities };
  const traits: TraitRuntimeState = {
    stats: [], traits: [], disabledTraitIds: [], appliedValues: {},
    entityStats: { body: seedStatBases([stat('strength', 5)]) }, ownedTraits: { me: { chosen: [] }, body: { chosen: [] } },
  };

  it('puts the copy on the stat owner and holds the trait on the tree owner until the copy ends', () => {
    const [tonicInYou] = applyInventoryOps([], [{ kind: 'gain', itemId: 'tonic', quantity: 1, to: { kind: 'you' } }], { world: { items }, source: 'script', newId: () => 'c0', runtimeItems: [] }).instances;
    const { instances, itemUses } = applyInventoryOps([tonicInYou], [{ kind: 'use', instanceId: 'c0' }], { world: { items }, source: 'script', newId: () => 'c1', runtimeItems: [] });
    const used = settleInventory({ instances, previous: [tonicInYou], traits, ledger: undefined, modifiers: {}, itemUses, now: 1 }, split);
    expect(Object.keys(used.modifiers)).toEqual(['body']);
    expect(used.traits.entityStats!.body.find((s) => s.id === 'strength')!.value).toBe(7);
    expect(activeOwnedTraitIds(used.traits.ownedTraits ?? {})).toMatchObject({ me: ['emboldened'], body: [] });
    expect(used.log.join('\n')).not.toContain('has no trait');
    const ended = settleModifiers({ ledger: used.modifiers, entityStats: used.traits.entityStats!, now: 3, expire: true }, { effects: [might, omen], items }, () => []);
    const after = settleInventory({ instances: used.instances, traits: { ...used.traits, entityStats: ended.entityStats }, ledger: used.ledger, modifiers: ended.ledger, now: 3 }, split);
    expect(after.modifiers).toEqual({});
    expect(activeOwnedTraitIds(after.traits.ownedTraits ?? {}).me ?? []).toEqual([]);
  });

  it('names the trait\'s owner for the Inventory tab: the tree owner for the player, the holder for anyone else', () => {
    const players = { owners: splitTraits.owners ?? [], persona: splitTraits.persona!, entities: splitTraits.entities };
    expect(effectTraitOwnerOf('body', 'emboldened', players)).toBe('me');
    expect(effectTraitOwnerOf('body', 'missing', players)).toBe('body');
    expect(effectTraitOwnerOf('hero', 'emboldened', players)).toBe('hero');
  });
});

describe('a Hidden Effect\'s trait row the holder lacks', () => {
  const lines = (hidden: boolean) => wantedGrants([], { items: new Map(), owners: [] }, {}, [], [
    { holderId: 'ash', traitId: 'gone', sourceLabel: 'Effect Curse', ...(hidden && { hidden: true as const }) },
  ]);

  it('goes to the author list, not to the player log lines as a visible Effect\'s does', () => {
    const line = 'Effect Curse: holder ash has no trait gone';
    expect(lines(false)).toMatchObject({ diagnostics: [line], hiddenDiagnostics: [] });
    expect(lines(true)).toMatchObject({ diagnostics: [], hiddenDiagnostics: [line] });
  });
});
