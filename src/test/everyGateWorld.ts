/** A world with the same Requirements in every Gate, one record per Gate. */
import type { FindingSection, RuleWorld } from '@/lib/testBench/rules';
import { withMembership } from '@/lib/entityPlaces';
import { gatesOf } from '@/lib/gates';
import { MAP_PARENT, mediaItemId } from '@/lib/mediaIndex';
import type { Entity, GameLocation, Requirement, Stat } from '@/types';

export interface GateRow {
  gate: string;
  /** The finding item that opens the record holding the Gate. */
  item: string;
  section: FindingSection;
  /** Whether the Gate is an image's, which the image rule words. */
  image?: true;
}

export const GATE_ROWS: readonly GateRow[] = [
  { gate: 'a world trait', item: 'world-trait', section: 'traits' },
  { gate: 'an own trait', item: 'own-trait', section: 'traits' },
  { gate: 'a trait Link override', item: 'bp-link', section: 'traits' },
  { gate: 'a world stat', item: 'world-stat', section: 'stats' },
  { gate: 'an own stat', item: 'stat-holder', section: 'entities' },
  { gate: 'a stat Link override', item: 'stat-linker', section: 'entities' },
  { gate: 'an entity Enabled', item: 'enabled-entity', section: 'entities' },
  { gate: 'a Routine', item: 'routine-entity', section: 'entities' },
  { gate: 'an entity image', item: 'image-entity', section: 'entities', image: true },
  { gate: 'a location Enabled', item: 'enabled-location', section: 'locations' },
  { gate: 'a location Unlocked', item: 'unlocked-location', section: 'locations' },
  { gate: 'a location image', item: 'image-location', section: 'locations', image: true },
  { gate: 'an item Equip Requirements', item: 'equip-item', section: 'items' },
  { gate: 'an item image', item: 'image-item', section: 'items', image: true },
  { gate: 'a Skill', item: 'skill', section: 'skills' },
  { gate: 'the Map Background', item: mediaItemId(MAP_PARENT, 'image:0'), section: 'media', image: true },
  { gate: 'a Layer', item: 'rig', section: 'media' },
  { gate: 'an entity embedded Layer', item: 'layered-entity', section: 'entities' },
  { gate: 'a location embedded Layer', item: 'layered-location', section: 'locations' },
  { gate: 'an item embedded Layer', item: 'layered-item', section: 'items' },
  // An embedded Layered Image has no slot of its own in the Media tab.
  { gate: 'a Map Background embedded Layer', item: mediaItemId(MAP_PARENT, 'image:0'), section: 'media' },
];

/** What a move refusal calls each Gate of the shared world. */
export const GATE_READERS: Record<string, string> = {
  'a world trait': 'world-trait',
  'an own trait': "own-owner's own-trait",
  'a trait Link override': "linker's blueprint-trait",
  'a world stat': 'world-stat',
  'an own stat': "stat-holder's own-stat",
  'a stat Link override': "stat-linker's blueprint-stat",
  'an entity Enabled': 'enabled-entity',
  'a Routine': "routine-entity's Watch",
  'an entity image': "image-entity's image 1",
  'a location Enabled': 'enabled-location',
  'a location Unlocked': 'unlocked-location',
  'a location image': "image-location's image 1",
  'an item Equip Requirements': 'equip-item',
  'an item image': "image-item's image 1",
  'a Skill': 'skill',
  'the Map Background': 'Map Background image 1',
  'a Layer': 'Portrait',
  'an entity embedded Layer': "layered-entity's Worn",
  'a location embedded Layer': "layered-location's Worn",
  'an item embedded Layer': "layered-item's Worn",
  'a Map Background embedded Layer': "Map Background's Worn",
};

export const statOf = (id: string, extra: Partial<Stat> = {}): Stat => ({
  id, name: id, type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...extra,
});

/** A stat whose min equals its max, so a percent of it reads 0%. */
export const FLAT = statOf('flat', { min: 5, max: 5 });

const entityOf = (id: string, extra: Partial<Entity> = {}): Entity => withMembership<Entity>({
  id, name: id, playerDescription: 'A keeper.', aiDescription: 'Keeps the lamps.', ...extra,
}, ['start']);

/** `requires` in every Gate, or in the `only` one with the others empty. `snapshot` is the Blueprint value stored
 *  beside each Override. */
export function everyGateWorld(requires: Requirement[], snapshot: Requirement[] = [], only?: string): RuleWorld {
  const at = (gate: string) => (only === undefined || only === gate ? requires : []);
  const place = (id: string, extra: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, ...extra });
  const data = 'data:image/webp;base64,AA';
  const picture = (gate: string) => ({ data, requires: at(gate) });
  const embedded = (gate: string) => ({ layered: { name: 'Worn', layers: [{ id: 'skin', name: 'Skin', variants: [{ data, requires: at(gate) }] }] } });
  return {
    worldOverview: {
      name: 'Gatehouse', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: 'Narrate.', readme: 'Primer.', tags: [],
      weather: { allowed: ['clear', 'rain'] },
      mediaList: {
        pic: { id: 'pic', name: 'Pic', kind: 'image', data },
        rig: { id: 'rig', name: 'Portrait', kind: 'layered', layers: [{ id: 'face', name: 'Face', variants: [{ mediaId: 'pic', requires: at('a Layer') }] }] },
      },
      mapBackground: { images: [picture('the Map Background'), embedded('a Map Background embedded Layer')], frame: { x: 0, y: 0, width: 1, height: 1 }, opacity: 1 },
    },
    traits: [
      { id: 'world-trait', name: 'world-trait', modifiers: [], requires: at('a world trait') },
      { id: 'blueprint-trait', name: 'blueprint-trait', modifiers: [], groupId: 'bp' },
    ],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    stats: [FLAT, statOf('wide'), statOf('world-stat', { enabledWhen: at('a world stat') }), statOf('blueprint-stat', { groupId: 'sbp' })],
    statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [
      entityOf('own-owner', { traits: [{ id: 'own-trait', name: 'own-trait', modifiers: [], requires: at('an own trait') }] }),
      entityOf('linker', {
        traitLinks: [{
          id: 'bp-link', originalId: 'blueprint-trait', kind: 'trait', originalName: 'blueprint-trait', groupId: null,
          overrides: { 'blueprint-trait': { requires: { value: at('a trait Link override'), blueprint: snapshot } } },
        }],
      }),
      entityOf('stat-holder', { stats: [statOf('own-stat', { enabledWhen: at('an own stat') })] }),
      entityOf('stat-linker', {
        statLinks: [{
          id: 'stat-link', originalId: 'blueprint-stat', kind: 'stat', originalName: 'blueprint-stat', groupId: null,
          overrides: { 'blueprint-stat': { enabledWhen: { value: at('a stat Link override'), blueprint: snapshot } } },
        }],
      }),
      entityOf('enabled-entity', { enabledWhen: at('an entity Enabled') }),
      entityOf('routine-entity', { routines: [{ id: 'r', name: 'Watch', requires: at('a Routine'), starts: [] }] }),
      entityOf('image-entity', { images: [picture('an entity image')] }),
      entityOf('layered-entity', { images: [embedded('an entity embedded Layer')] }),
    ],
    locations: [
      place('start', { isStarting: true }),
      place('enabled-location', { enabledWhen: at('a location Enabled') }),
      place('unlocked-location', { unlockedWhen: at('a location Unlocked') }),
      place('image-location', { images: [picture('a location image')] }),
      place('layered-location', { images: [embedded('a location embedded Layer')] }),
    ],
    items: [
      { id: 'equip-item', name: 'equip-item', modifiers: [], equipRequires: at('an item Equip Requirements') },
      { id: 'image-item', name: 'image-item', modifiers: [], equipRequires: [], images: [picture('an item image')] },
      { id: 'layered-item', name: 'layered-item', modifiers: [], equipRequires: [], images: [embedded('an item embedded Layer')] },
    ],
    skills: [{ id: 'skill', name: 'skill', description: '', target: 'one', rows: [], requires: at('a Skill') }],
    dictionaries: [], statUpdates: [], placeholders: [],
  };
}

/** One entity named `all` that holds the entity records of the shared world, so it has every entity Gate. */
export function oneOfEach(requires: Requirement[], snapshot: Requirement[] = []): Entity {
  const entities = everyGateWorld(requires, snapshot).entities;
  return Object.assign({}, ...entities, { id: 'all', name: 'all', images: entities.flatMap((e) => e.images ?? []) }) as Entity;
}

/** The Gate module's entity Gates, each a test row. */
export const ENTITY_GATES = gatesOf('entity', oneOfEach([{ all: [] }])).map((g) => g.path);

/** The first Requirement of each of the entity's Gates, by path. */
export const conditionsByGate = (entity: Entity) =>
  Object.fromEntries(gatesOf('entity', entity).map((g) => [g.path, g.requirements[0]?.all]));
