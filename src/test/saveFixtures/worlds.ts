// The worlds the save fixtures load against. Plain data, read by the capture harness and later by the Save Codec tests.

import { withMembership } from '@/lib/entityPlaces';
import { daypartAt } from '@/lib/gameClock';
import { LEGACY_VRM_ID } from '@/lib/legacyVrm';
import { inPlayOwners } from '@/lib/ownedTraitsInPlay';
import { entityStatTraitsInForce, type TraitWorld } from '@/lib/traitRuntime';
import { oneRoutine } from '@/test/routines';
import type { Entity, GameLocation, GameState, Item, PersonaRef, PlayerStat, Stat, Trait, World, WorldVrmStore } from '@/types';

const stat = (id: string, name: string): Stat => ({ id, name, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], starting: 50 });

/** A number stat from 0 to 100 at `value`, as a save holds it. */
export const numberStat = (id: string, name: string, value: number): PlayerStat => ({ ...stat(id, name), value });

export const PIER: GameLocation = { id: 'pier', name: 'Pier' };
export const CELLAR: GameLocation = { id: 'cellar', name: 'Cellar' };

const WREN = withMembership<Entity>({
  id: 'wren', name: 'Wren', kind: 'unique', stats: [stat('calm', 'Calm')],
  routines: oneRoutine([{ id: 'at-pier', place: 'pier', weight: 1, schedule: [] }], 'anywhere'),
}, ['pier', 'cellar']);
const BRAM = withMembership<Entity>({
  id: 'bram', name: 'Bram', kind: 'unique',
  routines: oneRoutine([{ id: 'at-cellar', place: 'cellar', weight: 1, schedule: [] }]),
}, ['cellar']);
/** Gated: the codec test places every entity, a load through the save actions leaves her out (goldens under `family/`). */
const MARA = withMembership<Entity>({
  id: 'mara', name: 'Mara', kind: 'unique', enabledWhen: [{ all: [{ kind: 'trait', id: 'steady' }] }],
  routines: oneRoutine([{ id: 'at-pier', place: 'pier', weight: 1, schedule: [] }]),
}, ['pier']);
/** The traits the stored playthroughs hold: Steady sets a Body, Restless needs a trait nobody holds. */
export const STEADY: Trait = { id: 'steady', name: 'Steady', modifiers: [{ id: 'body', kind: 'body', pick: { kind: 'none' } }] };
export const RESTLESS: Trait = { id: 'restless', name: 'Restless', modifiers: [], requires: [{ all: [{ kind: 'trait', id: 'calm' }] }] };
const LAMP: Item = { id: 'lamp', name: 'Lamp', modifiers: [], equipRequires: [] };

/** A world as a Formamorph world file holds it. */
const world = (id: string, over: Partial<World> = {}): World => ({
  id,
  worldOverview: { name: 'Sedge Landing', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: '<NOTES>', tags: [] },
  stats: [stat('grit', 'Grit')], statGroups: [], locations: [PIER, CELLAR], connections: [{ id: 'pier-cellar', a: 'pier', b: 'cellar' }],
  entities: [WREN, BRAM, MARA], traits: [STEADY, RESTLESS], statUpdates: [], items: [LAMP], effects: [],
  ...over,
  // A world file is wider than the fields a load reads; the rest take their defaults on load.
} as unknown as World);

/** The world the stored records and the written playthroughs belong to. */
export const BASE_WORLD = world('fixture-world');

/** The base world after its author added a global stat and an entity stat. */
export const ADDED_STAT_WORLD = world('fixture-world', {
  stats: [stat('grit', 'Grit'), stat('luck', 'Luck')],
  entities: [{ ...WREN, stats: [stat('calm', 'Calm'), stat('nerve', 'Nerve')] }, BRAM, MARA],
});

/** The base world as 3.9.0 wrote it, with a timed, a held and a first-obtain row on the Lamp. */
export const SHIPPED_WORLD = world('fixture-world', {
  items: [{
    id: 'lamp', name: 'Lamp', traitEffects: [], equipRequires: [],
    statEffects: [
      { id: 'glow', statId: 'calm', facet: 'value', timing: 'used', amount: 2, op: 'add', duration: { kind: 'time', hours: 1 } },
      { id: 'hum', statId: 'calm', facet: 'max', timing: 'owned', amount: 5, op: 'add' },
      { id: 'new', statId: 'calm', facet: 'value', timing: 'firstObtain', amount: 1, op: 'add' },
    ],
  // 3.9.0's item shape, which `Item` does not type.
  }] as unknown as Item[],
});

/** The world's Avatar store from before per-entity Avatars. The file holds no model bytes. */
const OLD_AVATAR_STORE: WorldVrmStore = { [LEGACY_VRM_ID]: { name: 'Wren', file: { data: 'data:model/vrm;base64,', type: 'model/vrm', name: 'Wren.vrm' } } };

/** The base world with an Avatar in its store. */
export const AVATAR_WORLD = world('fixture-world', {
  worldOverview: { ...BASE_WORLD.worldOverview, vrmStore: OLD_AVATAR_STORE },
});

/** The provider's load arguments for one world. The owner traits are a reduced form of the game view's: no weather,
 *  World Options, stat gates or library, and the daypart of the saved clock. The entity filter is left to its default. */
export interface LoadArgs {
  locations: GameLocation[];
  worldStats: Stat[];
  worldEntities: readonly Entity[];
  vrmStore: WorldVrmStore | undefined;
  items: readonly Item[];
  ownerStatTraits: (state: GameState, persona?: PersonaRef) => (ownerId: string) => readonly Trait[];
  connections: World['connections'];
  effects: NonNullable<World['effects']>;
}

/** The load arguments for `loaded`, the world as the world store hands it over. */
export function loadArgsOf(loaded: World): LoadArgs {
  const gates = (state: GameState, persona: PersonaRef = { source: 'none' }): TraitWorld => ({
    traits: loaded.traits ?? [], groups: loaded.traitGroups ?? [], persona, daypart: daypartAt(state.gameTime ?? 0),
    items: loaded.items ?? [], itemInstances: state.itemInstances ?? [], entities: loaded.entities ?? [],
    ...inPlayOwners({ traits: loaded.traits ?? [], traitGroups: loaded.traitGroups ?? [], entities: loaded.entities ?? [] }, persona),
  });
  return {
    locations: loaded.locations ?? [], worldStats: loaded.stats ?? [], worldEntities: loaded.entities ?? [],
    vrmStore: loaded.worldOverview.vrmStore, items: loaded.items ?? [],
    ownerStatTraits: (state, persona) => (ownerId) => entityStatTraitsInForce(state.ownedTraits ?? {}, gates(state, persona), ownerId),
    connections: loaded.connections ?? [], effects: loaded.effects ?? [],
  };
}
