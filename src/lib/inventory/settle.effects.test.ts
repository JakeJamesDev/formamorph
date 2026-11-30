import { describe, expect, it } from 'vitest';
import { effectTraitOwnerOf, wantedGrants } from './grants';
import { applyInventoryOps, settleInventory, type InventoryOp, type InventorySettleWorld } from '.';
import { activeOwnedTraitIds } from '@/lib/ownedTraitsInPlay';
import { settleModifiers } from '@/lib/modifierSettle';
import { seedStatBases, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { Effect, ModifierLedger, Item, ItemInstance, ItemEffectLedger, PlayerStat, Trait } from '@/types';

const stat = (id: string, value: number, max = 10): PlayerStat => ({ id, name: id[0].toUpperCase() + id.slice(1), value, min: 0, max } as PlayerStat);
const trait = (id: string, over: Partial<Trait> = {}): Trait => ({ id, name: id[0].toUpperCase() + id.slice(1), statChanges: [], playerToggle: true, ...over });

const might: Effect = {
  id: 'might', name: 'Might', description: '', duration: { kind: 'time', hours: 2 },
  statRows: [{ id: 'm1', statId: 'strength', facet: 'value', amount: 2 }], traitRows: [{ id: 'm2', traitId: 'emboldened' }],
};
const omen: Effect = { id: 'omen', name: 'Omen', description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [{ id: 'o1', traitId: 'fated' }] };
const tonic: Item = { id: 'tonic', name: 'Tonic', statEffects: [], traitEffects: [], equipRequires: [], effectApplies: [{ id: 'a', effectId: 'might' }] };
const draught: Item = {
  id: 'draught', name: 'Draught', statEffects: [], traitEffects: [], equipRequires: [],
  effectApplies: [{ id: 'b', effectId: 'might', duration: { kind: 'time', hours: 6 } }],
};
const charm: Item = { id: 'charm', name: 'Charm', statEffects: [], traitEffects: [], equipRequires: [], effectApplies: [{ id: 'c', effectId: 'omen' }] };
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
  const { instances, itemUses } = applyInventoryOps(play.instances, ops, { world: { items }, source: 'script', newId: () => `c${n++}` });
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
    expect(play.modifiers.hero).toEqual([{ copyId: 'hero:might:3', origin: { kind: 'effect', effectId: 'might' }, startedAt: 3, endsAt: 5, values: { strength: 2 }, itemId: 'tonic' }]);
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
      effectWrites: [{ kind: 'apply', effectId: 'might', holder: { kind: 'you' }, duration: { kind: 'time', hours: 1 } }],
    }, world);
    expect(settled.modifiers.hero).toEqual([{ copyId: 'hero:might:4', origin: { kind: 'effect', effectId: 'might' }, startedAt: 4, endsAt: 5, values: { strength: 2 } }]);
    expect(activeOwnedTraitIds(settled.traits.ownedTraits ?? {}).hero).toEqual(['emboldened']);
    expect(settled.log.slice(0, 2)).toEqual(['Might started', 'Might: Strength +2']);
    const removed = settleInventory({
      instances: [], traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, now: 4.5,
      effectWrites: [{ kind: 'remove', effectId: 'might', holder: { kind: 'entity', id: 'hero' } }],
    }, world);
    expect(removed.modifiers).toEqual({});
    expect(removed.traits.entityStats!.hero.find((s) => s.id === 'strength')!.value).toBe(5);
    expect(activeOwnedTraitIds(removed.traits.ownedTraits ?? {}).hero ?? []).toEqual([]);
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
    const [tonicInYou] = applyInventoryOps([], [{ kind: 'gain', itemId: 'tonic', quantity: 1, to: { kind: 'you' } }], { world: { items }, source: 'script', newId: () => 'c0' }).instances;
    const { instances, itemUses } = applyInventoryOps([tonicInYou], [{ kind: 'use', instanceId: 'c0' }], { world: { items }, source: 'script', newId: () => 'c1' });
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
    { holderId: 'ash', traitId: 'gone', effectName: 'Curse', ...(hidden && { hidden: true as const }) },
  ]);

  it('goes to the author list, not to the player log lines as a visible Effect\'s does', () => {
    const line = 'Effect Curse: holder ash has no trait gone';
    expect(lines(false)).toMatchObject({ diagnostics: [line], hiddenDiagnostics: [] });
    expect(lines(true)).toMatchObject({ diagnostics: [], hiddenDiagnostics: [line] });
  });
});
