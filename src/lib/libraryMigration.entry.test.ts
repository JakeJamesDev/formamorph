// Must load before importing the service: its singleton constructor opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import EntityStorageService, { type StoredEntityRecord } from '@/services/EntityStorageService';
import { migrateCarriedPlaceholders, migrateEntityRequirementRows, migrateLibraryEntity, migrateWorld, type WorldStep } from './version';
import { migrateEntityImages } from './entityImages';
import { migrateGalleriesToMediaList, galleryView } from './mediaGallery';
import { migrateSoundsToMediaList, resolveSound, type SoundValue } from './mediaSounds';
import { APP_VERSION } from './appVersion';
import type { Entity, GalleryLink, MediaList } from '@/types';

type Fields = Record<string, unknown>;

const paladin = { kind: 'trait', id: 'w-paladin', name: 'Paladin' };
const ash = { kind: 'entity', id: 'w-ash', name: 'Ash' };

/** One Library entity in the old shapes releases wrote, one per entity counterpart. */
const oldEntity = (): Fields => ({
  id: 'w-mara', name: 'Mara',
  image: 'data:image/png;base64,AAAA',
  sound: { data: 'data:audio/mpeg;base64,BBBB' },
  startingLocationId: 'dock',
  locations: ['dock', 'inn'], presence: 'fixed', movement: 'between',
  traits: [{ id: 't-oath', name: 'Oath', requires: [{ ...paladin, bearer: ash }], statChanges: [{ statId: 'grit', value: 2, type: 'max' }] }],
  traitLinks: [{
    id: 'l', originalId: 'w-smite', kind: 'trait', originalName: 'Smite', groupId: null,
    overrides: { 'w-smite': { requires: { value: [paladin], blueprint: [] } } },
  }],
  stats: [{
    id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, value: 1, enabled: false,
    beforeCode: 'return 1;', code: 'diary(who, "Hi.");', morphBindings: ['Belly'],
  }],
  statLinks: [null, 'trust', { id: 'sl', originalId: 'trust' }],
  placeholders: [{ id: 'ph', name: 'mood', values: ['calm', 'wry'], weights: { wry: 3 } }],
  sharedPlaceholders: [{ id: 'sh', name: 'town', values: ['Sedge'] }],
  blueprints: [{ id: 'bp-ph', name: 'title', values: ['Lady'] }],
});

/** A small world around `entity`, stamped current so the version-gated tail stays out of the compare. */
const worldAround = (entity: Fields): Fields => ({
  version: APP_VERSION,
  worldOverview: {},
  locations: [{ id: 'dock', name: 'Dock' }, { id: 'inn', name: 'Inn' }, { id: 'market', name: 'Market' }],
  traitGroups: [{ id: 'bp', name: 'Blueprints', system: 'blueprints' }],
  traits: [{ id: 'w-smite', name: 'Smite', groupId: 'bp' }],
  stats: [{ id: 'trust', name: 'Trust', type: 'number', min: 0, max: 10, value: 0 }],
  entities: [entity],
});

/** The world result of each world-only step or world part that changes the fixture, taken back to the lone result. */
const WORLD_TRANSFORMS = new Map<WorldStep['run'], (entity: Fields, world: Fields) => Fields>([
  [migrateGalleriesToMediaList, (entity, world) => ({
    ...entity, images: galleryView(entity.images as GalleryLink[], mediaListOf(world)).images.map(({ data }) => ({ data })),
  })],
  [migrateSoundsToMediaList, (entity, world) => ({
    ...entity, sound: { data: resolveSound(entity.sound as SoundValue, mediaListOf(world))?.data },
  })],
]);

const mediaListOf = (world: Fields) => (world.worldOverview as { mediaList?: MediaList }).mediaList;

/** Def lists with each value as its text and each weight keyed by that text, so minted ids compare. */
function withTextValues(entity: Fields): Fields {
  const asText = (defs: unknown) => (defs as Fields[]).map((def) => {
    const values = def.values as Array<string | { id: string; text: string }>;
    const textOf = new Map(values.map((v) => (typeof v === 'string' ? [v, v] : [v.id, v.text])));
    const weights = def.weights as Record<string, number> | undefined;
    return {
      ...def,
      values: values.map((v) => (typeof v === 'string' ? v : v.text)),
      ...(weights && { weights: Object.fromEntries(Object.entries(weights).map(([k, w]) => [textOf.get(k) ?? k, w])) }),
    };
  });
  return { ...entity, placeholders: asText(entity.placeholders), sharedPlaceholders: asText(entity.sharedPlaceholders) };
}

function migratedInWorld(): { entity: Fields; world: Fields } {
  const world = migrateWorld(worldAround(oldEntity())) as unknown as Fields;
  return { entity: (world.entities as Fields[])[0], world };
}

describe('the Library entity migration', () => {
  it('reads a stored start location as gone', async () => {
    await EntityStorageService.storeEntity({
      id: 'w-mara', name: 'Mara',
      // The record type no longer allows the retired field.
      data: { id: 'w-mara', name: 'Mara', persona: true, locations: ['dock'], startingLocationId: 'dock' } as unknown as StoredEntityRecord['data'],
    });
    const entity = await EntityStorageService.getEntityData('w-mara');
    expect(entity).not.toHaveProperty('startingLocationId');
    expect(entity.routines![0].starts.map((s) => s.place)).toEqual(['dock']);
  });

  it('returns a current record as the same object', () => {
    const current = migrateLibraryEntity(oldEntity());
    expect(migrateLibraryEntity(current)).toBe(current);
  });

  it('keeps the reference of a current record through the requirement rows and the gallery', () => {
    const current = migrateLibraryEntity(oldEntity());
    expect(migrateEntityRequirementRows(current)).toBe(current);
    expect(migrateEntityImages(current as Partial<Entity>)).toBe(current);
    const bare: Partial<Entity> = { id: 'e', name: 'Mara' };
    expect(migrateEntityImages(bare)).toBe(bare);
    expect(migrateCarriedPlaceholders(current.placeholders)).toBe(current.placeholders);
  });

  it('reads stat lists holding a null or a string without a throw', () => {
    const entity = migrateLibraryEntity({
      id: 'e', name: 'Mara',
      stats: [null, 'grit', { id: 'grit', name: 'Grit', type: 'number', min: 0, max: 1, value: 0 }],
      statLinks: ['trust', null, { id: 'sl', originalId: 'trust', overrides: {} }],
    }) as unknown as Entity;
    expect(entity.stats!.map((s) => s.id)).toEqual(['grit']);
    expect(entity.statLinks!.map((l) => l.id)).toEqual(['sl']);
  });

  it('passes carried Blueprints through and converts the other def lists', () => {
    const old = oldEntity();
    const entity = migrateLibraryEntity(old) as unknown as Entity;
    expect(entity.blueprints).toBe(old.blueprints);
    expect(entity.placeholders![0].values.map((v) => v.text)).toEqual(['calm', 'wry']);
    expect(entity.sharedPlaceholders![0].values.map((v) => v.text)).toEqual(['Sedge']);
  });

  it('matches the world migration of the same entity', () => {
    const { entity, world } = migratedInWorld();
    let fromWorld = entity;
    for (const transform of WORLD_TRANSFORMS.values()) fromWorld = transform(fromWorld, world);
    expect(withTextValues(migrateLibraryEntity(oldEntity()))).toEqual(withTextValues(fromWorld));
  });

  it.each([...WORLD_TRANSFORMS].map(([run, transform]) => [run.name, transform] as const))(
    'needs the %s transform to match',
    (_name, transform) => {
      const { entity, world } = migratedInWorld();
      expect(transform(entity, world)).not.toEqual(entity);
    },
  );
});
