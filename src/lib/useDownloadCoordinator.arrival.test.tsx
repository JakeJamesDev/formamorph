// Must load before the storage singletons, whose first use opens IndexedDB.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { WorldRecord } from '@/components/WorldDetails';
import { READABLE_FORMATS } from './contentFormat';
import { STORE_TARGETS } from './backupRestore';
import type { IdRecord } from './backupIndex';
import { libraryItemData } from './librarySources';
import { useDownloadCoordinator } from './useDownloadCoordinator';
import EntityStorageService from '@/services/EntityStorageService';
import type { Entity } from '@/types';

/** A world's required item and add-on, stored through the real library. */
const storeWorld = vi.fn(async (_record: unknown) => {});
const fetchCatalogContent = vi.fn(async (_id: string): Promise<unknown> => ({}));
const guide = { id: 'author-id', name: 'Guide', aiDescription: 'Published.' };
const component = { _id: 'dep-1', name: 'Guide', kind: 'entity', updated_at: 'T9' };
let asAddon = false;

vi.mock('@/services/WorldStorageService', () => ({
  default: {
    storeWorld: (record: unknown) => storeWorld(record),
    fetchDependencies: async () => (asAddon ? [] : [{ id: 'dep-1', status: 'ok', listing: component }]),
    fetchDependencyContent: async () => guide,
    fetchAddons: async () => (asAddon ? [{ ...component, reviewState: 'approved' }] : []),
  },
}));
vi.mock('@/lib/fetchCatalogContent', () => ({ fetchCatalogContent: (id: string) => fetchCatalogContent(id) }));

const hold = async (fields: object, data: object = {}) => {
  const db = await STORE_TARGETS.entities.open();
  await STORE_TARGETS.entities.write(db, [{
    id: 'held', name: 'Guide', sourceId: 'dep-1', downloadedAt: 'T1', dirty: true, editedAt: 'T-edit', ...fields,
    data: { id: 'held', name: 'Guide', aiDescription: 'Mine.', ...data },
  } as IdRecord]);
  db.close();
};

const run = async () => {
  const { result } = renderHook(() => {
    const [worlds, setWorlds] = useState<WorldRecord[]>([]);
    return { worlds, coord: useDownloadCoordinator(worlds, setWorlds) };
  });
  await act(async () => {
    await result.current.coord.handleDownloadWorld(
      { _id: 'world-1', name: 'Sedge Landing', updated_at: 'T9' }, { addons: asAddon ? [{ id: 'dep-1', name: 'Guide' }] : [] });
  });
  return result;
};

/** The link of the world's copy that follows the required item. */
const link = () => (storeWorld.mock.lastCall?.[0] as { data: { entities: Entity[] } }).data.entities[0].link;

describe.each([['a required item', false], ['an add-on', true]])('%s', (_name, addon) => {
  beforeEach(async () => {
    asAddon = addon;
    storeWorld.mockClear();
    fetchCatalogContent.mockImplementation(async (id) => (id === 'dep-1' ? guide : {
      worldOverview: { name: 'Sedge Landing' },
      entities: [{ id: 'e1', name: 'Guide', link: { sourceId: 'dep-1', sourceName: 'Guide' } }],
    }));
    for (const row of await EntityStorageService.getEntityMetadata()) await EntityStorageService.deleteEntity(row.id);
  });

  it('follows an edited copy, leaves it alone and asks nothing', async () => {
    await hold({});
    const result = await run();

    expect(result.current.worlds).toHaveLength(1);
    expect(result.current.coord.pendingDownload).toBeNull();
    expect(await libraryItemData('entity', 'held')).toMatchObject({ aiDescription: 'Mine.' });
    expect((await EntityStorageService.getEntityMetadata())[0]).toMatchObject({ dirty: true, editedAt: 'T-edit' });
    if (!addon) expect(link()).toMatchObject({ libraryId: 'held', sourceRevision: 'T-edit' });
  });

  it('replaces an unedited copy, and the world follows the new revision', async () => {
    await hold({ dirty: false, editedAt: undefined });
    await run();

    expect(await libraryItemData('entity', 'held')).toMatchObject({ aiDescription: 'Published.' });
    const [row] = await EntityStorageService.getEntityMetadata();
    expect(row.editedAt).toBeTruthy();
    if (!addon) expect(link()).toMatchObject({ libraryId: 'held', sourceRevision: row.editedAt });
  });

  it('fails for an edited copy this app cannot read, and leaves it', async () => {
    await hold({}, { format: READABLE_FORMATS.entity + 1 });
    const result = await run();

    await waitFor(() => expect(result.current.coord.pendingDownload?.failures).toEqual([
      { id: 'dep-1', name: 'Guide', message: 'This entity requires a Formamorph update.' },
    ]));
    expect(result.current.coord.pendingDownload?.worldReady).toBe(addon);
    expect((await EntityStorageService.getEntityMetadata())[0]).toMatchObject({ dirty: true, lockedFormat: READABLE_FORMATS.entity + 1 });
  });
});
