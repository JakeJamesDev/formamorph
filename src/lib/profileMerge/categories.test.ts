// @vitest-environment jsdom
// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import WorldStorageService from '@/services/WorldStorageService';
import { STORE_TARGETS } from '@/lib/backupRestore';
import { openWorldLibrary } from '@/lib/worldLibrary';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { applyMerge, planMerge, snapshotsOf } from './engine';
import { mergeCategories } from './categories';
import { MERGE_KEYS } from './keys';
import type { ProfileMergeBridge } from './bridge';

/** An AppData profile holding one world record, as the reader would send it. */
function worldBridge(record: { id: string; name: string; createdAt: string; editedAt?: string; downloadedAt?: string; dirty?: boolean }): ProfileMergeBridge {
  return {
    offer: async () => ({ merged: [] }),
    summaries: async (keys) => Object.fromEntries(keys.map((key) => [key, key === MERGE_KEYS.worlds
      ? [{
        id: record.id, size: 1, name: record.name, createdAt: record.createdAt,
        editedAt: record.editedAt, downloadedAt: record.downloadedAt, dirty: record.dirty,
      }]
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
    const categories = mergeCategories(worldBridge(newer), 1).filter((category) => category.key === MERGE_KEYS.worlds);
    const { source, target } = await snapshotsOf(categories);

    await applyMerge(planMerge(categories, source, target), categories);

    const [row] = await WorldStorageService.getWorldMetadata({ includeHidden: true });
    expect(row).toMatchObject({ id: 'w-newer', name: 'Glass Archive', sourceId: 'srv-9', tags: [], lockedFormat: READABLE_FORMATS.world + 1 });
    await expect(WorldStorageService.getWorldData('w-newer')).rejects.toThrow('requires a Formamorph update');
  });

  describe('a default world in both profiles', () => {
    const world = (id: string, over: object) => ({ id, name: id, createdAt: '2026-01-01T00:00:00.000Z', data: { worldOverview: {} }, ...over });
    /** The plan for one world, with `mine` stored in the folder's library and `theirs` in AppData. */
    const planOf = async (mine: ReturnType<typeof world>, theirs: ReturnType<typeof world>) => {
      const db = await openWorldLibrary();
      await STORE_TARGETS.worlds.write(db, [mine]);
      db.close();
      const categories = mergeCategories(worldBridge(theirs), 1).filter((category) => category.key === MERGE_KEYS.worlds);
      const { source, target } = await snapshotsOf(categories);
      const [plan] = planMerge(categories, source, target);
      return { replace: plan.replace.map(({ id }) => id), keep: plan.keep.map(({ id }) => id) };
    };
    const JUNE = '2026-06-01T00:00:00.000Z';
    const MARCH = '2026-03-01T00:00:00.000Z';

    it.each([
      ['edited', { dirty: true, editedAt: MARCH }],
      ['downloaded', { downloadedAt: MARCH }],
      ['edited, with no edit time', { dirty: true }],
    ])('takes an older AppData copy that was %s over a default seeded later', async (_name, over) => {
      expect(await planOf(world('veilwood', { createdAt: JUNE }), world('veilwood', over))).toEqual({ replace: ['veilwood'], keep: [] });
    });

    it('keeps the folder copy the player edited when the AppData default was seeded later', async () => {
      expect(await planOf(world('slime', { dirty: true, editedAt: MARCH }), world('slime', { createdAt: JUNE }))).toEqual({ replace: [], keep: ['slime'] });
    });

    it('keeps the folder copy when nobody changed either', async () => {
      expect(await planOf(world('drone', {}), world('drone', { createdAt: JUNE }))).toEqual({ replace: [], keep: ['drone'] });
    });

    it('still takes the newer copy of a world that is no default', async () => {
      expect(await planOf(world('own', {}), world('own', { createdAt: JUNE }))).toEqual({ replace: ['own'], keep: [] });
    });
  });
});
