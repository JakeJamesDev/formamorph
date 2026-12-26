/** A world with the same Requirements in every Gate, one record per Gate. */
import type { FindingSection, RuleWorld } from '@/lib/testBench/rules';
import { withMembership } from '@/lib/entityPlaces';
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

export const statOf = (id: string, extra: Partial<Stat> = {}): Stat => ({
  id, name: id, type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...extra,
});

/** A stat whose min equals its max, so a percent of it reads 0%. */
export const FLAT = statOf('flat', { min: 5, max: 5 });

const entityOf = (id: string, extra: Partial<Entity> = {}): Entity => withMembership<Entity>({
  id, name: id, playerDescription: 'A keeper.', aiDescription: 'Keeps the lamps.', ...extra,
}, ['start']);

/** `requires` in every Gate. `snapshot` is the Blueprint value stored beside each Override. */
export function everyGateWorld(requires: Requirement[], snapshot: Requirement[] = []): RuleWorld {
  const place = (id: string, extra: Partial<GameLocation> = {}): GameLocation => ({ id, name: id, ...extra });
  const picture = { data: 'data:image/webp;base64,AA', requires };
  const embedded = { layered: { name: 'Worn', layers: [{ id: 'skin', name: 'Skin', variants: [{ data: picture.data, requires }] }] } };
  return {
    worldOverview: {
      name: 'Gatehouse', description: '', author: '', thumbnail: null, bgm: null, systemPrompt: 'Narrate.', readme: 'Primer.', tags: [],
      weather: { allowed: ['clear', 'rain'] },
      mediaList: {
        pic: { id: 'pic', name: 'Pic', kind: 'image', data: picture.data },
        rig: { id: 'rig', name: 'Portrait', kind: 'layered', layers: [{ id: 'face', name: 'Face', variants: [{ mediaId: 'pic', requires }] }] },
      },
      mapBackground: { images: [picture, embedded], frame: { x: 0, y: 0, width: 1, height: 1 }, opacity: 1 },
    },
    traits: [
      { id: 'world-trait', name: 'world-trait', modifiers: [], requires },
      { id: 'blueprint-trait', name: 'blueprint-trait', modifiers: [], groupId: 'bp' },
    ],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    stats: [FLAT, statOf('wide'), statOf('world-stat', { enabledWhen: requires }), statOf('blueprint-stat', { groupId: 'sbp' })],
    statGroups: [{ id: 'sbp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    entities: [
      entityOf('own-owner', { traits: [{ id: 'own-trait', name: 'own-trait', modifiers: [], requires }] }),
      entityOf('linker', {
        traitLinks: [{
          id: 'bp-link', originalId: 'blueprint-trait', kind: 'trait', originalName: 'blueprint-trait', groupId: null,
          overrides: { 'blueprint-trait': { requires: { value: requires, blueprint: snapshot } } },
        }],
      }),
      entityOf('stat-holder', { stats: [statOf('own-stat', { enabledWhen: requires })] }),
      entityOf('stat-linker', {
        statLinks: [{
          id: 'stat-link', originalId: 'blueprint-stat', kind: 'stat', originalName: 'blueprint-stat', groupId: null,
          overrides: { 'blueprint-stat': { enabledWhen: { value: requires, blueprint: snapshot } } },
        }],
      }),
      entityOf('enabled-entity', { enabledWhen: requires }),
      entityOf('routine-entity', { routines: [{ id: 'r', name: 'Watch', requires, starts: [] }] }),
      entityOf('image-entity', { images: [picture] }),
      entityOf('layered-entity', { images: [embedded] }),
    ],
    locations: [
      place('start', { isStarting: true }),
      place('enabled-location', { enabledWhen: requires }),
      place('unlocked-location', { unlockedWhen: requires }),
      place('image-location', { images: [picture] }),
      place('layered-location', { images: [embedded] }),
    ],
    items: [
      { id: 'equip-item', name: 'equip-item', modifiers: [], equipRequires: requires },
      { id: 'image-item', name: 'image-item', modifiers: [], equipRequires: [], images: [picture] },
      { id: 'layered-item', name: 'layered-item', modifiers: [], equipRequires: [], images: [embedded] },
    ],
    skills: [{ id: 'skill', name: 'skill', description: '', target: 'one', rows: [], requires }],
    dictionaries: [], statUpdates: [], placeholders: [],
  };
}
