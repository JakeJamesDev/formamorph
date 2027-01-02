/**
 * A small world and its live playthrough read, for tests at the Script Landing's interface.
 */
import type { AuthoredData, InventoryReads, PlaythroughRead } from '@/lib/turnPipeline/scriptLanding';
import type { LandReads } from '@/lib/turnPipeline/playEffects';
import { liveItemsOf, traitStateFrom, type PlayState } from '@/lib/playReads';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { withPersonaEntry } from '@/lib/persona';
import { silentPrompts } from '@/lib/scriptPrompts';
import type { TraitRuntimeState, TraitWorld } from '@/lib/traitRuntime';
import { bodyFixture } from '@/test/bodyFixture';
import type { Entity, Item, ItemInstance, PersonaRef, PlayerStat, Script, Slot, Trait, Requirement, WorldOption } from '@/types';

export const stat = (over: Partial<PlayerStat>): PlayerStat => ({
  id: 'x', name: 'Stat', type: 'number', description: '', min: 0, max: 1000, value: 0, regen: 0, descriptors: [],
  baseMin: 0, baseMax: 1000, baseRegen: 0, ...over,
});
export const strength = (value: number) => stat({ id: 'strength', name: 'Strength', value });

export const mira: Entity = { id: 'mira', name: 'Mira', persona: true, traits: [] };
export const rook: Entity = { id: 'rook', name: 'Rook', traits: [] };
export const asMira: PersonaRef = { source: 'world', entityId: 'mira' };
export const bold: Trait = { id: 'bold', name: 'Bold', modifiers: [] };

const needs = (statId: string, value: number): Requirement[] =>
  [{ all: [{ kind: 'stat', id: statId, operator: '>=', value, unit: 'raw' }] }];
const hand: Slot = { id: 'hand', name: 'Hand' };
export const humanoid = bodyFixture({ id: 'humanoid', name: 'Humanoid', entries: [{ slotId: 'hand' }] });
/** A Body with no hand, which nothing can be held in. */
export const serpent = bodyFixture({ id: 'serpent', name: 'Serpent', entries: [] });
const sword: Item = {
  id: 'sword', name: 'Strong Sword', stackable: false, modifiers: [], equipRequires: needs('strength', 5), slotRule: { mode: 'either', slotIds: ['hand'] },
};
const gem: Item = { id: 'gem', name: 'Gem', stackable: false, modifiers: [], equipRequires: [] };
export const items = [sword, gem];
export const instance = (id: string, itemId: string, over: Partial<ItemInstance> = {}): ItemInstance =>
  ({ id, item: { kind: 'item', itemId }, where: { kind: 'you' }, quantity: 1, visibility: 'visible', ...over });
export const worn = instance('c-sword', 'sword', { equipped: { slotId: 'hand', order: 1 } });
/** A World Option no trait gates on. */
export const lit: WorldOption = { id: 'lit', name: 'Lanterns Lit', type: 'boolean', shownToPlayer: false, midGame: false, default: false };

export const scripts = (...codes: string[]): Script[] => codes.map((code, i) => ({ id: `after${i}`, timing: 'after', code }));

/** The fixture world's gates over `instances`. */
export const traitWorld = (
  instances: readonly ItemInstance[], traits: Trait[] = [bold], worldItems: Item[] = items, worldEntities: Entity[] = [rook, mira],
): TraitWorld => {
  const entered = [...withPersonaEntry(worldEntities, asMira, undefined)];
  return {
    traits, groups: [], entities: entered, persona: asMira, items: worldItems, itemInstances: instances, options: [lit],
    ...inPlayOwners({ traits, traitGroups: [], entities: entered }, asMira, []),
  };
};

export const authoredData = (worldScripts: Script[] = [], over: Partial<AuthoredData> = {}): AuthoredData => ({
  traits: [bold], stats: [strength(0)], statEntities: [], entities: { world: [rook, mira], library: [] },
  scripts: worldScripts, scriptTab: { scripts: worldScripts, stats: [], statGroups: [], traits: [], traitGroups: [], entities: [], placeholders: [] },
  placeholders: { placeholders: [], rolls: {} }, locations: [], authoredLocations: over.locations ?? [], connections: [], mediaList: undefined, music: undefined, weather: undefined,
  items, slots: [hand], effects: undefined, skills: undefined, currencies: [], placements: [],
  inventoryWorld: { items, slots: [hand], bodies: [humanoid, serpent], entities: [] },
  ...over,
});

export const held = (instances: readonly ItemInstance[]) => ({ instances, effects: {}, modifierCopies: {}, bodies: { base: {} } });

/** The live playthrough: one source of truth for every live read, so two reads of it differ only by source. */
export function livePlaythrough(stats: PlayerStat[], instances: readonly ItemInstance[]) {
  const traitState: TraitRuntimeState = { stats, traits: [], disabledTraitIds: [], appliedValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, entityStats: {} };
  const gatedWorld = () => traitWorld(instances);
  const inventory: InventoryReads = {
    traits: [bold], world: { items, slots: [hand], bodies: [humanoid, serpent], entities: [] }, items, effects: undefined, persona: asMira, gameTime: 0,
    gatedWorld, settleWorldOf: (world) => ({ items, traits: world, bodies: { items, slots: [hand], bodies: [humanoid, serpent], entities: [] } }),
    liveTraits: () => traitState, liveItems: () => held(instances), liveRuntimeItems: () => [], effectTime: () => null,
  };
  const read: PlaythroughRead = {
    source: 'live',
    statEnabled: {}, entityStats: {},
    code: {
      codePins: { mood: 'calm' }, loreToggles: { lore: { enabled: false } }, mediaOverrides: {}, pins: { mood: 'calm' },
      chosenTraits: [], disabledTraitIds: [], appliedTraitValues: {}, cascadeOffTraitIds: {}, ownedTraits: {}, statTraits: [],
    },
    liveItems: held(instances), traitState,
    location: { id: 'dock', name: 'Dock' } as PlaythroughRead['location'], // The run reads only the id and the name.
    weather: 'rain', inSceneIds: ['rook'], metIds: ['rook'],
    memories: [], notes: 'Rook owes me.', turn: { action: 'wait', number: 3, narration: '', choices: [] }, opening: null,
    // No one placed: the places are not under test.
    places: { positions: {}, genericPositions: {}, followers: [], waiting: [], routineNow: {} } as unknown as PlaythroughRead['places'],
    generics: undefined, skillCooldowns: {}, discovered: [], worldOptionValues: {}, persona: asMira,
    optionsNow: () => ({}), gatedWorld,
    // Each Code Pin as the world pin of its id; no owner copies, so the binders pass through.
    pinsFor: (codePins) => {
      const world = Object.fromEntries(Object.entries(codePins).map(([id, value]) => [id, String(value)]));
      return { world, of: () => world, bind: (trait: Trait) => trait, copies: () => () => undefined } as unknown as ReturnType<PlaythroughRead['pinsFor']>;
    },
    inForceOn: (traits) => [...traits.acquired], entityInForceUnder: () => () => [], entityOwnersOf: () => [], libraryIn: () => [],
    resolvePH: (text) => text, resolveFor: (_pins, text) => text, resolveEntityText: (_e, text) => text, resolveEntityFor: (_p, _e, text) => text,
    resolveTraitText: (_t, text) => text, prompts: () => silentPrompts,
    inventoryAt: () => inventory,
  };
  return read;
}

/** The fixture world's land reads over `state`: its trait state and items as the store holds them. */
export function fixtureLandReads(state: PlayState, over: { items?: Item[]; effects?: AuthoredData['effects']; traits?: Trait[]; entities?: Entity[] } = {}): LandReads {
  const worldItems = over.items ?? items;
  const bodies = { items: worldItems, slots: [hand], bodies: [humanoid, serpent], entities: [] };
  const gatedWorld = () => ({ ...traitWorld(state.itemInstances, over.traits, worldItems, over.entities), optionValues: state.worldOptionValues });
  const settleWorldOf = (world: TraitWorld) => ({ items: worldItems, effects: over.effects, traits: world, bodies });
  const traitState = () => traitStateFrom(state, state.globalStats, state.globalTraits);
  const liveItems = () => liveItemsOf(state);
  return {
    traitState, liveItems, gatedWorld, settleWorldOf, recordOwned: (owned) => owned,
    entityInForceUnder: () => () => [], entityOwnersOf: () => [],
    inventoryReads: (effectTime) => ({
      traits: over.traits ?? [bold], world: bodies, items: worldItems, effects: over.effects, persona: state.personaRef, gameTime: state.gameTime,
      gatedWorld, settleWorldOf, liveTraits: traitState, liveItems, liveRuntimeItems: () => state.runtimeItems, effectTime,
    }),
  };
}
