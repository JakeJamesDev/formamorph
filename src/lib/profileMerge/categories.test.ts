// @vitest-environment jsdom
// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import WorldStorageService from '@/services/WorldStorageService';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { applyMerge, planMerge, snapshotsOf } from './engine';
import { mergeCategories } from './categories';
import { MERGE_KEYS } from './keys';
import type { ProfileMergeBridge } from './bridge';

/** An AppData profile holding one world record, as the reader would send it. */
function worldBridge(record: { id: string; name: string; createdAt: string }): ProfileMergeBridge {
  return {
    offer: async () => ({ merged: [] }),
    summaries: async (keys) => Object.fromEntries(keys.map((key) => [key, key === MERGE_KEYS.worlds
      ? [{ id: record.id, size: 1, name: record.name, createdAt: record.createdAt }]
      : []])),
    record: async (key, id) => (key === MERGE_KEYS.worlds && id === record.id ? record : null),
    later: async () => {},
    mark: async () => true,
    settings: async () => ({}),
    modelFolder: async () => ({ source: {}, target: {} }),
    fillModelFolder: async () => {},
    models: async () => ({ source: [], target: [] }),
    moveModel: async () => {},
    restart: async () => {},
  };
}

describe('the Worlds merge', () => {
  it('copies a world in a newer format as it is, behind a locked row', async () => {
    const newer = {
      id: 'w-newer', name: 'Glass Archive', createdAt: '2026-06-01T00:00:00.000Z', sourceId: 'srv-9',
      data: { format: READABLE_FORMATS.world + 1, worldOverview: { tags: ['glass'] } },
    };
    const categories = mergeCategories(worldBridge(newer)).filter((category) => category.key === MERGE_KEYS.worlds);
    const { source, target } = await snapshotsOf(categories);

    await applyMerge(planMerge(categories, source, target), categories);

    const [row] = await WorldStorageService.getWorldMetadata({ includeHidden: true });
    expect(row).toMatchObject({ id: 'w-newer', name: 'Glass Archive', sourceId: 'srv-9', tags: [], lockedFormat: READABLE_FORMATS.world + 1 });
    await expect(WorldStorageService.getWorldData('w-newer')).rejects.toThrow('requires a Formamorph update');
  });
});
