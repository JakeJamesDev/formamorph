// What an arriving entity or dictionary can bring, shared by the tables in `lib/worldArrival`. Import `fake-indexeddb/auto`
// before this file, and run under jsdom.

import { vi } from 'vitest';
import { blobToDataUrl } from '@/lib/imageSource';
import { makeVrm1 } from '@/test/glbFixture';
import ModelStorageService from '@/services/ModelStorageService';
import type { Dictionary, Entity, MediaAsset, Stat } from '@/types';
import type { ArrivalWorld } from '@/lib/worldArrival';

/** Every kind of content an arrival can bring. Each table has one case per kind. */
export const CONTENT_KINDS = [
  'avatar', 'image', 'layeredImage', 'sound', 'chipInText', 'copy', 'linkedTrait', 'linkedStat', 'linkedGroup',
  'skill', 'effect', 'body', 'dictionary',
] as const;
export type ContentKind = typeof CONTENT_KINDS[number];

export const PNG = 'data:image/png;base64,QUJD';
export const MASK = 'data:image/png;base64,WFla';
export const OGG = 'data:audio/ogg;base64,T2dn';

const avatarFiles = new Map<string, File>();

/** A library Avatar and the file it was made from. A read of it returns that file: fake-indexeddb clones a
 *  stored Blob into one jsdom's FileReader rejects. */
export async function seedAvatar(title: string): Promise<{ id: string; file: MediaAsset }> {
  const file = new File([makeVrm1({ title })], `${title}.vrm`, { type: 'model/vrm' });
  const { id } = await ModelStorageService.addModel(file);
  avatarFiles.set(id, file);
  if (!vi.isMockFunction(ModelStorageService.getModelData)) {
    const read = ModelStorageService.getModelData.bind(ModelStorageService);
    vi.spyOn(ModelStorageService, 'getModelData').mockImplementation(async (wanted) => {
      const data = await read(wanted);
      return { ...data, blob: avatarFiles.get(wanted) ?? data.blob };
    });
  }
  return { id, file: { data: await blobToDataUrl(file), type: 'model/vrm', name: file.name, size: file.size } };
}

/** A world with one Blueprint of each sort, and an empty Media List. */
export const blueprintWorld = (): ArrivalWorld => ({
  worldOverview: { mediaList: {} },
  entities: [],
  dictionaries: [],
  locations: [],
  traitGroups: [
    { id: 'w-bp-traits', name: 'Blueprints', parentId: null, system: 'blueprints' },
    { id: 'w-virtues', name: 'Virtues', parentId: 'w-bp-traits' },
  ],
  traits: [
    { id: 'w-brave', name: 'Brave', groupId: 'w-bp-traits', modifiers: [] },
    { id: 'w-kind', name: 'Kind', groupId: 'w-virtues', modifiers: [] },
  ],
  statGroups: [{ id: 'w-bp-stats', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  stats: [{ id: 'w-vigor', name: 'Vigor', type: 'number', min: 0, max: 10, value: 5, groupId: 'w-bp-stats' } as Stat],
  placeholderGroups: [{ id: 'w-bp-placeholders', name: 'Blueprints', parentId: null, system: 'blueprints' }],
  placeholders: [{ id: 'w-garb', name: 'Garb', groupId: 'w-bp-placeholders', values: [{ id: 'w-v', text: 'tabard' }] }],
});

/** A library entity holding only `brings`. */
export const libraryEntity = (brings: Partial<Entity> = {}): Entity => ({ id: 'copy-1', name: 'Wren', ...brings });

/** A library dictionary whose one entry uses a shared placeholder. */
export const libraryBook = (): Dictionary => ({
  id: 'book-1',
  name: 'Marsh Lore',
  enabled: true,
  entries: [{ id: 'e1', key: ['reed'], value: 'Speaks {{ph:theirs-tone:world:p1}}.' }],
  sharedPlaceholders: [{ id: 'theirs-tone', name: 'Tone', values: [{ id: 'v', text: 'dry' }] }],
// The fixture entry holds only the fields the arrival reads.
} as unknown as Dictionary);
