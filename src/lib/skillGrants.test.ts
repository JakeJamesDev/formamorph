import { describe, expect, it } from 'vitest';
import { settleInventory, type InventorySettleResult, type InventorySettleState } from '@/lib/inventory/settle';
import { settleModifiers } from '@/lib/modifierSettle';
import { recordOwnedModifiers } from '@/lib/ownedTraitState';
import { emptyPlaythrough, type PlaythroughState } from '@/lib/playthroughState';
import { buildSaveRecord, buildStateSnapshot } from '@/lib/saveCodec';
import { scoped } from '@/lib/scope';
import { withCooldown } from '@/lib/skillCooldowns';
import { traitForceScope, traitGateInput, type TraitRuntimeState, type TraitWorld } from '@/lib/traitRuntime';
import type { SlotOwner } from '@/lib/bodies';
import type {
  Effect, Item, ItemInstance, ItemInstanceWhere, OwnedTraitStates, PersonaRef, Skill, SkillCooldowns, SkillModifierRow, Trait,
} from '@/types';
import { heldSkills, usableSkills, type SkillPlay } from './skillUse';

const YOU: SlotOwner = { kind: 'you' };
const at = (id: string): SlotOwner => ({ kind: 'entity', id });
let r = 0;
const grant = (skillId: string): SkillModifierRow => ({ id: `g${r++}`, kind: 'skill', skillId });
const skill = (id: string): Skill => ({ id, name: id, description: '', target: 'self', rows: [], cooldown: 4 });

const mage: Trait = { id: 'mage', name: 'Mage', modifiers: [grant('fireball')] };
const pious: Trait = { id: 'pious', name: 'Pious', modifiers: [{ id: 'p', kind: 'effect', effectId: 'blessed' }] };
const local: Trait = { id: 'local', name: 'Local', modifiers: [grant('barter')] };
const blessed: Effect = { id: 'blessed', name: 'Blessed', description: '', duration: { kind: 'time', hours: 1 }, modifiers: [grant('smite')] };
const secret: Effect = { ...blessed, id: 'secret', name: 'Secret', hidden: true, modifiers: [grant('hex'), { id: 't', kind: 'trait', traitId: 'mage' }] };
const flash: Effect = { ...blessed, id: 'flash', name: 'Flash', duration: { kind: 'instant' } };
const effects = [blessed, secret, flash];
const itemOf = (id: string, modifiers: Item['modifiers']): Item => ({ id, name: id, stackable: false, modifiers, equipRequires: [] });
const wand = itemOf('wand', [{ ...grant('spark'), when: 'equipped' }]);
const tome = itemOf('tome', [{ ...grant('lore'), when: 'owned' }, { ...grant('fireball'), when: 'owned' }]);
const items = [wand, tome];
const skills = ['own', 'fireball', 'spark', 'lore', 'smite', 'hex', 'barter'].map(skill);

const CAST = [{ id: 'hero', skills: ['own'] }, { id: 'wren' }, { id: 'custom', customPersona: true }, { id: 'heron' }] as const;
const HERO: PersonaRef = { source: 'world', entityId: 'hero' };
const holding = (item: string, where: ItemInstanceWhere, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id: `${item}-1`, item: { kind: 'item', itemId: item }, where, quantity: 1, ...over }) as ItemInstance;

interface Setup {
  owned?: OwnedTraitStates;
  instances?: ItemInstance[];
  /** Effects applied to a holder at hour 0. */
  apply?: { holderId: string; effectId: string }[];
  global?: Trait[];
  /** The global traits as a save copied them; the world's when absent. */
  savedGlobal?: Trait[];
  disabled?: string[];
  persona?: PersonaRef;
}

/** A game settled as play settles it, with a reader of what each character holds. */
function game({ owned = {}, instances = [], apply = [], global = [], savedGlobal = global, disabled = [], persona = HERO }: Setup = {}) {
  const world: TraitWorld = {
    traits: global, groups: [], global: { traits: global, groups: [] }, persona, entities: CAST.map((one) => ({ ...one, name: one.id, skills: undefined })),
    owners: CAST.map(({ id }) => ({ id, name: id, traits: [mage, pious], groups: [] })),
  };
  const traits: TraitRuntimeState = {
    stats: [], traits: savedGlobal, disabledTraitIds: disabled, appliedValues: {}, ownedTraits: owned, entityStats: Object.fromEntries(CAST.map(({ id }) => [id, []])),
  };
  const settle = (state: InventorySettleState) => settleInventory(state, { items, effects, traits: world, persona, entities: CAST });
  const reader = (done: InventorySettleResult, now: number) => {
    const play = (cooldowns: SkillCooldowns = {}): SkillPlay => ({
      skills, persona, entities: CAST, present: ['wren'], entityStats: done.traits.entityStats ?? {}, cooldowns, now, gates: traitGateInput(done.traits, world),
      grants: { traits: traitForceScope(done.traits, world), instances: done.instances, ledger: done.modifiers, items, effects },
    });
    return {
      play, done,
      has: (who: SlotOwner = YOU) => heldSkills(who, play()).map((one) => one.id),
      /** The game at hour `at` with `change` made to it: copies whose time is up end, as a turn's landing ends them, then all settles. */
      then: (at: number, change: { instances?: ItemInstance[]; owned?: OwnedTraitStates } = {}) => {
        const landed = settleModifiers({ ledger: done.modifiers, entityStats: done.traits.entityStats ?? {}, now: at, expire: true }, { items, effects }, () => []);
        return reader(settle({
          instances: change.instances ?? done.instances, previous: done.instances, ledger: done.ledger, modifiers: landed.ledger, now: at,
          traits: { ...done.traits, entityStats: landed.entityStats, ...(change.owned && { ownedTraits: change.owned }) },
        }), at);
      },
    };
  };
  return reader(settle({ instances, traits, ledger: undefined, now: 0, applications: apply }), 0);
}

describe('a granted Skill and its source', () => {
  it('a trait grants while it is in force, and a switched-off one grants nothing', () => {
    const on = game({ owned: { hero: { chosen: ['mage'] } } });
    expect(on.has()).toEqual(['own', 'fireball']);
    expect(on.then(0, { owned: { hero: { chosen: ['mage'], disabled: ['mage'] } } }).has()).toEqual(['own']);
    expect(on.then(0, { owned: {} }).has()).toEqual(['own']);
  });

  it('an Effect grants until its copy ends', () => {
    const on = game({ apply: [{ holderId: 'hero', effectId: 'blessed' }] });
    expect(on.has()).toEqual(['own', 'smite']);
    expect(on.then(0.9).has()).toEqual(['own', 'smite']);
    expect(on.then(1).has()).toEqual(['own']);
  });

  it('an owned item grants while it is owned', () => {
    const on = game({ instances: [holding('tome', YOU)] });
    expect(on.has()).toEqual(['own', 'lore', 'fireball']);
    expect(on.then(0, { instances: [] }).has()).toEqual(['own']);
    expect(on.then(0, { instances: [holding('tome', { kind: 'location', id: 'quay' })] }).has()).toEqual(['own']);
  });

  it('an equipped item grants only while it is equipped', () => {
    const bag = holding('wand', YOU);
    const hand: ItemInstance = { ...bag, equipped: { slotId: 'hand', order: 1 } };
    const on = game({ instances: [hand] });
    expect(on.has()).toEqual(['own', 'spark']);
    expect(on.then(0, { instances: [bag] }).has()).toEqual(['own']);
  });

  it('an Instant Effect keeps no copy, so it grants nothing', () => {
    expect(game({ apply: [{ holderId: 'hero', effectId: 'flash' }] }).has()).toEqual(['own']);
  });

  it('follows the chain: a trait that holds an Effect, and an Effect that gives a trait', () => {
    expect(game({ owned: { hero: { chosen: ['pious'] } } }).has()).toEqual(['own', 'smite']);
    expect(game({ apply: [{ holderId: 'hero', effectId: 'secret' }] }).has().sort()).toEqual(['fireball', 'hex', 'own']);
  });
});

describe('who a grant reaches', () => {
  it('gives another entity its own grants, and none of the player’s', () => {
    const on = game({
      owned: { wren: { chosen: ['mage'] } }, instances: [holding('tome', at('wren') as ItemInstanceWhere)], apply: [{ holderId: 'hero', effectId: 'blessed' }], global: [local],
    });
    expect(on.has(at('wren'))).toEqual(['fireball', 'lore']);
    expect(on.has()).toEqual(['own', 'barter', 'smite']);
  });

  it('gives the player both played entities’ grants, under either one’s id', () => {
    const on = game({
      persona: { source: 'library', entityId: 'heron' }, owned: { custom: { chosen: ['mage'] } }, apply: [{ holderId: 'heron', effectId: 'blessed' }],
      instances: [holding('tome', YOU)],
    });
    expect(on.has().sort()).toEqual(['fireball', 'lore', 'smite']);
    expect(on.has(at('custom'))).toEqual(on.has());
  });

  it('gives a player with no persona what they hold', () => {
    const on = game({ persona: { source: 'none' } as PersonaRef, instances: [holding('tome', YOU)] });
    expect(on.has()).toEqual(['lore', 'fireball']);
  });

  it('stops a global trait’s grant when the player switches it off', () => {
    expect(game({ global: [local], disabled: ['local'] }).has()).toEqual(['own']);
  });
});

describe('one Skill from several places', () => {
  it('shows once, in its own-list place when it is on the list too', () => {
    const on = game({ owned: { hero: { chosen: ['mage'] } }, instances: [holding('tome', YOU)] });
    expect(on.has()).toEqual(['own', 'fireball', 'lore']);
    const play = on.play();
    const listed = { ...play, entities: [{ id: 'hero', skills: ['lore', 'own'] }] };
    expect(heldSkills(YOU, listed).map((one) => one.id)).toEqual(['lore', 'own', 'fireball']);
  });

  it('stays while one of two sources still holds', () => {
    const on = game({ owned: { hero: { chosen: ['mage'] } }, instances: [holding('tome', YOU)] });
    expect(on.then(0, { instances: [] }).has()).toEqual(['own', 'fireball']);
  });

  it('skips a Skill the world lacks', () => {
    const play = game({ owned: { hero: { chosen: ['mage'] } } }).play();
    expect(heldSkills(YOU, { ...play, skills: [skill('own')] }).map((one) => one.id)).toEqual(['own']);
  });
});

describe('a cooldown on a granted Skill', () => {
  it('keeps running while the grant is lost and regained', () => {
    const bag = holding('wand', YOU);
    const hand: ItemInstance = { ...bag, equipped: { slotId: 'hand', order: 1 } };
    const on = game({ instances: [hand] });
    const cooldowns = withCooldown({}, { holderId: 'hero', skillId: 'spark', readyAt: 4 });
    const spark = (one: ReturnType<typeof game>) => usableSkills(YOU, one.play(cooldowns)).find((held) => held.skill.id === 'spark');
    const off = on.then(1, { instances: [bag] });
    expect(spark(off)).toBeUndefined();
    expect(spark(off.then(3, { instances: [hand] }))?.refusal).toEqual({ reason: 'cooldown', hoursLeft: 1 });
  });
});

describe('what the save keeps', () => {
  const saveOf = (state: Partial<PlaythroughState>) => buildSaveRecord(
    buildStateSnapshot({ ...emptyPlaythrough(), ...state }, { timestamp: '2026-06-01T12:00:00.000Z', gameplayText: '', currentPage: 1 }), [],
    {
      runtimeDictionaries: [], placeholderRolls: {}, memoryPins: {}, entityVisualPreference: {}, personaRef: HERO, turnTextEdits: {}, memoryNotes: [], sceneImages: {},
      actionAttachments: {}, scriptTells: {}, mentionReadings: {}, mentionCorrections: {}, sentActions: {}, actionList: [], openingAction: null, drawnOpening: null, playthroughSeed: null, openingRecord: {},
    },
    { id: 's', name: 'S', worldName: 'W', worldId: 'w', isAutosave: false, includeSceneImages: false },
  );

  it('writes nothing about a grant from any source', () => {
    const on = game({
      owned: { hero: { chosen: ['mage', 'pious'] } }, apply: [{ holderId: 'hero', effectId: 'secret' }], global: [local],
      instances: [holding('tome', YOU), holding('wand', YOU, { equipped: { slotId: 'hand', order: 1 } })],
    });
    expect(on.has().sort()).toEqual(['barter', 'fireball', 'hex', 'lore', 'own', 'smite', 'spark']);
    const { traits, ledger, modifiers, instances } = on.done;
    const saved = JSON.stringify(saveOf({
      globalTraits: traits.traits, ownedTraits: recordOwnedModifiers(traits.ownedTraits, [{ id: 'hero', traits: [mage, pious] }]) ?? {},
      itemEffects: ledger, modifiers, itemInstances: [...instances],
    }));
    for (const kept of ['mage', 'local', 'secret', 'tome', 'wand']) expect(saved).toContain(kept);
    for (const id of ['barter', 'fireball', 'hex', 'lore', 'smite', 'spark', 'skillId']) expect(saved).not.toContain(id);
  });

  it('a global trait from a save grants what the world gives it now, and keeps its other saved rows', () => {
    const row = (amount: number) => ({ id: 's', kind: 'stat' as const, statId: 'grit', facet: 'max' as const, amount });
    const then: Trait = { ...local, modifiers: [row(5), grant('barter')] };
    const saved = saveOf({ globalTraits: [then] }).currentState.globalTraits;
    expect(saved[0].modifiers).toEqual([row(5)]);
    const now: Trait = { ...local, modifiers: [row(9), grant('hex')] };
    for (const traits of [saved, [then]]) {
      const on = game({ global: [now], savedGlobal: traits });
      expect(on.has()).toEqual(['own', 'hex']);
      expect(on.play().grants.traits.global[0].modifiers).toEqual([row(5), now.modifiers[1]]);
    }
  });
});

it('grants nothing from an empty game', () => {
  const play = game().play();
  expect(heldSkills(at('wren'), { ...play, grants: { traits: scoped([]), instances: [], ledger: undefined, items: [], effects: [] } })).toEqual([]);
});
