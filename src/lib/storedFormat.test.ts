// @vitest-environment jsdom
// Must load before the services: their singletons open IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';

/** While on, every detector answers one format above this app's, as a newer app's detector does for its new shape. */
const newerApp = vi.hoisted(() => ({ on: false }));

vi.mock('@/lib/worldFormat', async (original) => {
  const actual = await original<typeof import('@/lib/worldFormat')>();
  return { ...actual, detectWorldFormat: (raw: unknown) => (newerApp.on ? actual.WORLD_FORMAT + 1 : actual.detectWorldFormat(raw)) };
});
vi.mock('@/lib/componentFormat', async (original) => {
  const actual = await original<typeof import('@/lib/componentFormat')>();
  return {
    ...actual,
    detectEntityFormat: (raw: unknown) => (newerApp.on ? actual.ENTITY_FORMAT + 1 : actual.detectEntityFormat(raw)),
    detectDictionaryFormat: (raw: unknown) => (newerApp.on ? actual.DICTIONARY_FORMAT + 1 : actual.detectDictionaryFormat(raw)),
  };
});
vi.mock('@/lib/saveFormat', async (original) => {
  const actual = await original<typeof import('@/lib/saveFormat')>();
  return { ...actual, detectSaveFormat: (raw: unknown) => (newerApp.on ? actual.SAVE_FORMAT + 1 : actual.detectSaveFormat(raw)) };
});
// The worker's own op, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    indexBackupInWorker: (file: Blob) => runJsonFileOp({ op: 'indexBackup', file }),
    restoreBackupInWorker: (request: RestoreRequest) => runJsonFileOp({ op: 'restoreBackup', request }),
    buildBackupInWorker: (selection: BackupSelection, exportedAt: string, mascots: readonly MascotPreset[]) => runJsonFileOp({ op: 'buildBackup', selection, exportedAt, mascots }),
  };
});

import WorldStorageService from '@/services/WorldStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import { copySaveRecord, deleteSaveRecord, getSaveRecord, putSaveRecord } from '@/components/modals/dbUtils';
import { READABLE_FORMATS, lockedFormat, type ContentKind } from '@/lib/contentFormat';
import { detectWorldFormat } from '@/lib/worldFormat';
import { detectEntityFormat, detectDictionaryFormat } from '@/lib/componentFormat';
import { detectSaveFormat } from '@/lib/saveFormat';
import { analyzeBackup, readBackupIndex, restoreBackup, type BackupCategory, type BackupSelection, type RestoreRequest } from '@/lib/backup';
import { STORE_TARGETS } from '@/lib/backupRestore';
import type { MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { buildBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { promisifyRequest, transactionDone } from '@/lib/idb';
import { WORLD_META_STORE, WORLD_STORE } from '@/lib/worldLibrary';
import { applyMerge, planMerge, snapshotsOf } from '@/lib/profileMerge/engine';
import { mergeCategories } from '@/lib/profileMerge/categories';
import { MERGE_KEYS } from '@/lib/profileMerge/keys';
import type { ProfileMergeBridge } from '@/lib/profileMerge/bridge';
import type { Dictionary, Entity, SaveRecord } from '@/types';

const ALL = { worlds: true, saves: true, entities: true, dictionaries: true, avatars: true, statTemplates: true, mascots: true };

const worldData = () => ({ worldOverview: { name: 'Sedge Landing' }, stats: [], locations: [], entities: [], traits: [], statUpdates: [] });
const saveRecord = (id: string) => ({
  id, name: 'Harbor Night', worldId: 'w1', version: '3.9.0', stateHistory: [],
  currentState: { worldName: 'Sedge Landing', timestamp: '2026-11-01T00:00:00.000Z', gameTime: 1 },
}) as unknown as SaveRecord;

/** One kind's app write, raw stored record, its format and detector answer, store wipe, and the lock this app reads. */
interface Kind {
  kind: ContentKind;
  category: Exclude<BackupCategory, 'mascots'>;
  id: string;
  write: () => Promise<void>;
  stored: () => Promise<Record<string, unknown>>;
  format: (stored: Record<string, unknown>) => unknown;
  detect: (stored: Record<string, unknown>) => number;
  wipe: () => Promise<void>;
  locked: () => Promise<number | undefined>;
}

type LibraryCategory = 'worlds' | 'entities' | 'dictionaries';

async function rawRecord(category: LibraryCategory, id: string): Promise<Record<string, unknown>> {
  const target = STORE_TARGETS[category];
  const db = await target.open();
  try {
    return await promisifyRequest(db.transaction([target.store], 'readonly').objectStore(target.store).get(id));
  } finally {
    db.close();
  }
}

async function clear(category: LibraryCategory): Promise<void> {
  const target = STORE_TARGETS[category];
  const db = await target.open();
  try {
    const stores = category === 'worlds' ? [WORLD_STORE, WORLD_META_STORE] : [target.store];
    const tx = db.transaction(stores, 'readwrite');
    for (const name of stores) tx.objectStore(name).clear();
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

const dataFormat = (stored: Record<string, unknown>) => (stored.data as Record<string, unknown>).format;

const WORLD: Kind = {
  kind: 'world', category: 'worlds', id: 'w1',
  write: () => WorldStorageService.storeWorld({ id: 'w1', name: 'Sedge Landing', data: worldData() }),
  stored: () => rawRecord('worlds', 'w1'),
  format: dataFormat,
  detect: (stored) => detectWorldFormat(stored.data),
  wipe: () => clear('worlds'),
  locked: async () => (await WorldStorageService.getWorldMetadata({ includeHidden: true })).find((row) => row.id === 'w1')?.lockedFormat,
};
const ENTITY: Kind = {
  kind: 'entity', category: 'entities', id: 'e1',
  write: () => EntityStorageService.storeEntity({ id: 'e1', name: 'Mara', data: { id: 'e1', name: 'Mara' } as Entity }),
  stored: () => rawRecord('entities', 'e1'),
  format: dataFormat,
  detect: (stored) => detectEntityFormat(stored.data),
  wipe: () => clear('entities'),
  locked: async () => (await EntityStorageService.getEntityMetadata({ includeHidden: true })).find((row) => row.id === 'e1')?.lockedFormat,
};
const DICTIONARY: Kind = {
  kind: 'dictionary', category: 'dictionaries', id: 'd1',
  write: () => DictionaryStorageService.storeDictionary({ id: 'd1', name: 'Reed Lore', data: { id: 'd1', name: 'Reed Lore', entries: [] } as unknown as Dictionary }),
  stored: () => rawRecord('dictionaries', 'd1'),
  format: dataFormat,
  detect: (stored) => detectDictionaryFormat(stored.data),
  wipe: () => clear('dictionaries'),
  locked: async () => (await DictionaryStorageService.getDictionaryMetadata({ includeHidden: true })).find((row) => row.id === 'd1')?.lockedFormat,
};
const SAVE: Kind = {
  kind: 'save', category: 'saves', id: 's1',
  write: () => putSaveRecord(saveRecord('s1')),
  stored: async () => (await getSaveRecord('s1')) as unknown as Record<string, unknown>,
  format: (stored) => stored.format,
  detect: (stored) => detectSaveFormat(stored),
  wipe: () => deleteSaveRecord('s1'),
  locked: async () => lockedFormat('save', await getSaveRecord('s1')),
};
const KINDS = [WORLD, ENTITY, DICTIONARY, SAVE];

/** Write `kind`'s record as a newer app does, then switch back to this app; returns the stored record. */
async function writtenByNewerApp(kind: Kind): Promise<Record<string, unknown>> {
  newerApp.on = true;
  try {
    await kind.write();
  } finally {
    newerApp.on = false;
  }
  return kind.stored();
}

/** Back up `kind`'s stored record, empty its store, and restore the backup. */
async function restoreOf(kind: Kind): Promise<void> {
  const { file } = await buildBackupInWorker({ [kind.category]: new Set([kind.id]) }, '2026-12-20T00:00:00.000Z', []);
  await kind.wipe();
  const index = await readBackupIndex(file!);
  await restoreBackup({ index, plans: await analyzeBackup(index, 1), overwrite: ALL, modes: {}, webpSupported: false });
}

/** An AppData profile holding one record of `key`, as the merge reader sends it. */
function bridgeOf(key: string, record: Record<string, unknown>): ProfileMergeBridge {
  const summary = { id: record.id, size: 1, name: record.name, createdAt: '2026-06-01T00:00:00.000Z', timestamp: '2026-06-01T00:00:00.000Z' };
  return {
    offer: async () => ({ merged: [] }),
    summaries: async (keys: string[]) => Object.fromEntries(keys.map((k) => [k, k === key ? [summary] : []])),
    record: async (k: string, id: string) => (k === key && id === record.id ? record : null),
    later: async () => {},
    mark: async () => true,
    settings: async () => ({}),
    modelFolder: async () => ({ source: {}, target: {} }),
    fillModelFolder: async () => {},
    models: async () => ({ source: [], target: [] }),
    moveModel: async () => {},
    restart: async () => {},
  } as unknown as ProfileMergeBridge;
}

beforeEach(async () => {
  newerApp.on = false;
  for (const kind of KINDS) await kind.wipe();
});

describe.each(KINDS)('stored $kind records', (kind) => {
  it("stamp the detector's answer on an app write, never a stamp the content carried", async () => {
    newerApp.on = true;
    await kind.write();
    newerApp.on = false;
    await kind.write();

    const stored = await kind.stored();
    expect(kind.format(stored)).toBe(kind.detect(stored));
    expect(await kind.locked()).toBeUndefined();
  });

  it('lock after a backup made by a newer app is restored', async () => {
    const stored = await writtenByNewerApp(kind);
    expect(kind.format(stored)).toBe(READABLE_FORMATS[kind.kind] + 1);

    await restoreOf(kind);

    expect(await kind.locked()).toBe(READABLE_FORMATS[kind.kind] + 1);
  });

  it('lock after a profile merge copies one from a newer app', async () => {
    const stored = await writtenByNewerApp(kind);
    await kind.wipe();
    const categories = mergeCategories(bridgeOf(MERGE_KEYS[kind.category], stored), 1).filter((category) => category.key === MERGE_KEYS[kind.category]);
    const { source, target } = await snapshotsOf(categories);

    await applyMerge(planMerge(categories, source, target), categories);

    expect(await kind.locked()).toBe(READABLE_FORMATS[kind.kind] + 1);
  });
});

describe('stored records with no format', () => {
  it('derive and open through the detector', async () => {
    const restored = {
      worlds: [{ id: 'w1', name: 'Sedge Landing', data: worldData() }],
      entities: [{ id: 'e1', name: 'Mara', data: { id: 'e1', name: 'Mara' } }],
      dictionaries: [{ id: 'd1', name: 'Reed Lore', data: { id: 'd1', name: 'Reed Lore', entries: [] } }],
    };
    const index = await readBackupIndex(new Blob([JSON.stringify({ formamorphBackup: 1, data: restored })]));
    await restoreBackup({ index, plans: await analyzeBackup(index, 1), overwrite: ALL, modes: {}, webpSupported: false });
    await copySaveRecord(saveRecord('s1'));

    for (const kind of KINDS) expect(await kind.locked()).toBeUndefined();
    await expect(WorldStorageService.getWorldData('w1')).resolves.toMatchObject({ worldOverview: { name: 'Sedge Landing' } });
    await expect(EntityStorageService.getEntityData('e1')).resolves.toMatchObject({ name: 'Mara' });
    await expect(DictionaryStorageService.getDictionaryData('d1')).resolves.toMatchObject({ entries: [] });
  });
});

describe('app writes that keep the stored content', () => {
  it('keep a newer stamp a restore brought in', async () => {
    await writtenByNewerApp(WORLD);
    await restoreOf(WORLD);

    await WorldStorageService.linkWorldToListing('w1', 'srv-1');

    expect(dataFormat(await rawRecord('worlds', 'w1'))).toBe(READABLE_FORMATS.world + 1);
    expect(await WORLD.locked()).toBe(READABLE_FORMATS.world + 1);
  });

  it('refuse to revise a world this app cannot read', async () => {
    await writtenByNewerApp(WORLD);
    await restoreOf(WORLD);

    await expect(WorldStorageService.updateWorldContent('w1', (data) => ({ ...data, entities: [] }))).rejects.toThrow('requires a Formamorph update');
    expect(dataFormat(await rawRecord('worlds', 'w1'))).toBe(READABLE_FORMATS.world + 1);
  });
});

describe('library reads', () => {
  it('hand a world revision its content without the stamp', async () => {
    await WORLD.write();
    let seen: Record<string, unknown> = {};

    await WorldStorageService.updateWorldContent('w1', (data) => { seen = data; return data; });

    expect(seen).not.toHaveProperty('format');
    expect(dataFormat(await rawRecord('worlds', 'w1'))).toBe(detectWorldFormat(worldData()));
  });

  it('strip the stamp before an entity or dictionary reaches the app', async () => {
    await ENTITY.write();
    await DICTIONARY.write();

    expect(await EntityStorageService.getEntityData('e1')).not.toHaveProperty('format');
    expect(await DictionaryStorageService.getDictionaryData('d1')).not.toHaveProperty('format');
  });
});
