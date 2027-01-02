// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { refuseReads } from '@/test/idbRefusal';
import { loseFile } from '@/test/loseFile';

// The worker's own op, run in-process: jsdom and node have no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    indexBackupInWorker: (file: Blob) => runJsonFileOp({ op: 'indexBackup', file }),
    restoreBackupInWorker: (request: RestoreRequest, onProgress?: (done: number) => void) =>
      runJsonFileOp({ op: 'restoreBackup', request }, onProgress as (p: unknown) => void),
    buildBackupInWorker: (selection: BackupSelection, exportedAt: string, mascots: readonly MascotPreset[]) => runJsonFileOp({ op: 'buildBackup', selection, exportedAt, mascots }),
  };
});
import {
  readBackupIndex, splitByConflict, BACKUP_CATEGORIES, itemLabel,
  listBackupItems, analyzeBackup, applyBackup, restoreBackup, perCategory,
  type BackupBundle, type BackupIndex, type BackupSelection, type RestoreRequest,
} from '@/lib/backup';
import { writeAutoBackup } from '@/lib/backupWrite';
import { promisifyRequest, transactionDone } from '@/lib/idb';
import { buildBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { gunzip } from '@/lib/gzip';
import { STORE_TARGETS, type StoreTarget } from '@/lib/backupRestore';
import type { MascotPreset } from '@/lib/formaquestion/mascotPresets';
import {
  WORLD_LIBRARY_DB, WORLD_META_STORE, WORLD_STORE, worldMetaOf, type WorldMetaRecord,
} from '@/lib/worldLibrary';
import { copySaveRecord, deleteSaveRecord } from '@/components/modals/dbUtils';
import type { SaveRecord } from '@/types';
import { READABLE_FORMATS } from '@/lib/contentFormat';
import { DEFAULT_AVATAR_ID, LEGACY_DEFAULT_AVATAR_ID, PRALINE_AVATAR_ID } from '@/lib/defaultAvatar';
import { resolveOwnPick } from '@/lib/vrmResolver';
import { PASSING_LICENSE } from '@/test/avatarLicenseFixtures';
import ModelStorageService, { type StoredModelRecord } from '@/services/ModelStorageService';

const EXPORTED_AT = '2026-12-20T00:00:00.000Z';
/** The file a backup of `selection` saves. */
const buildFile = async (selection: BackupSelection) => (await buildBackupInWorker(selection, EXPORTED_AT, [])).file!;
/** What a built file holds, read without the code under test's own index. */
const buildBundle = async (selection: BackupSelection): Promise<BackupBundle> =>
  JSON.parse(await (await gunzip((await buildFile(selection)).stream(), '')).text()) as BackupBundle;
const indexOf = (value: unknown) => readBackupIndex(new Blob([JSON.stringify(value)]));

/** A Blob whose `text()` fails past `max` bytes, as V8 does past its maximum string length. */
const limitedBlob = (blob: Blob, max: number): Blob =>
  ({
    size: blob.size,
    slice: (start?: number, end?: number) => limitedBlob(blob.slice(start, end), max),
    arrayBuffer: () => blob.arrayBuffer(),
    text: () => (blob.size > max ? Promise.reject(new RangeError('Invalid string length')) : blob.text()),
  }) as unknown as Blob;

const NO_OVERWRITE = perCategory(() => false);

describe('splitByConflict', () => {
  it('separates fresh ids from ones already present', () => {
    const incoming = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const { fresh, conflicts } = splitByConflict(incoming, new Set(['b']));
    expect(fresh.map((r) => r.id)).toEqual(['a', 'c']);
    expect(conflicts.map((r) => r.id)).toEqual(['b']);
  });

  it('treats everything as fresh when nothing exists', () => {
    const { fresh, conflicts } = splitByConflict([{ id: 'x' }], new Set());
    expect(fresh).toHaveLength(1);
    expect(conflicts).toHaveLength(0);
  });
});

describe('readBackupIndex', () => {
  it('rejects non-JSON', async () => {
    await expect(readBackupIndex(new Blob(['{ not json']))).rejects.toThrow(/valid JSON/);
    await expect(readBackupIndex(new Blob(['<!doctype html><html></html>']))).rejects.toThrow(/valid JSON/);
  });

  it('rejects a record that is not valid JSON', async () => {
    await expect(
      readBackupIndex(new Blob(['{"formamorphBackup":1,"data":{"worlds":[{"id":"w1",}]}}'])),
    ).rejects.toThrow(/valid JSON/);
  });

  it('rejects JSON that is not a Formamorph backup', async () => {
    await expect(indexOf({ hello: 'world' })).rejects.toThrow(/not a Formamorph backup/);
    await expect(indexOf({ formamorphBackup: 1 })).rejects.toThrow(/not a Formamorph backup/);
    await expect(indexOf([1])).rejects.toThrow(/not a Formamorph backup/);
  });

  it('normalizes missing categories to empty arrays and drops id-less records', async () => {
    const index = await indexOf({ formamorphBackup: 1, data: { worlds: [{ id: 'w1' }, { name: 'no id' }, null] } });
    expect(index.data.worlds.map((r) => r.id)).toEqual(['w1']);
    for (const cat of BACKUP_CATEGORIES) expect(Array.isArray(index.data[cat])).toBe(true);
    expect(index.data.saves).toEqual([]);
  });

  it('labels each record and counts its images', async () => {
    const world = {
      worldOverview: { thumbnail: 'data:image/png;base64,AA' },
      entities: [{ id: 'e1', images: ['data:image/png;base64,AA', 'data:image/png;base64,BB'] }],
      locations: [{ id: 'l1', backgroundImage: 'data:image/png;base64,CC' }, { id: 'l2' }],
    };
    const index = await indexOf({
      formamorphBackup: 1,
      data: {
        worlds: [{ id: 'w1', name: 'Sedge Landing', data: world }],
        entities: [{ id: 'e1', data: { images: [{ data: 'data:image/png;base64,AA', requires: [{ all: [{ kind: 'trait', id: 'knight' }] }] }] } }],
        dictionaries: [{ id: 'd1', data: world }],
      },
    });
    expect(index.data.worlds[0]).toMatchObject({ id: 'w1', label: 'Sedge Landing', images: 4 });
    expect(index.data.entities[0]).toMatchObject({ id: 'e1', label: 'e1', images: 1 });
    expect(index.data.dictionaries[0].images).toBe(0);
  });

  it('gives a save its world as a breadcrumb, and no other record one', async () => {
    const index = await indexOf({
      formamorphBackup: 1,
      data: {
        saves: [
          { id: 's1', name: 'Turn 8', currentState: { worldName: 'Sedge Landing' } },
          { id: 's2', name: 'Orphan', currentState: { worldName: null } },
        ],
        worlds: [{ id: 'w1', name: 'Sedge Landing', currentState: { worldName: 'Elsewhere' } }],
      },
    });
    expect(index.data.saves.map((r) => r.breadcrumb)).toEqual([['Sedge Landing'], undefined]);
    expect(index.data.worlds[0].breadcrumb).toBeUndefined();
  });

  it('keeps reading a bundle written by a newer app version', async () => {
    // Readers warn on a newer format but still try — a backup must not become unreadable.
    const index = await indexOf({ formamorphBackup: 99, data: { worlds: [{ id: 'w1' }] } });
    expect(index.formamorphBackup).toBe(99);
    expect(index.data.worlds).toHaveLength(1);
  });

  it('defaults a bundle missing its metadata rather than throwing', async () => {
    const index = await indexOf({ formamorphBackup: 1, data: {} });
    expect(index.appVersion).toBe('unknown');
    expect(index.exportedAt).toBe('');
  });
});

describe('itemLabel', () => {
  it('prefers the name', () => {
    expect(itemLabel({ id: 'w1', name: 'Sedge Landing' })).toBe('Sedge Landing');
  });

  it('falls back to the id when the name is absent or blank', () => {
    expect(itemLabel({ id: 'w1' })).toBe('w1');
    expect(itemLabel({ id: 'w1', name: '' })).toBe('w1');
    expect(itemLabel({ id: 'w1', name: 42 })).toBe('w1'); // a non-string name is not a label
  });
});

/** The backup target that owns `dbName`, so each database opens at its current version. */
const targetOf = (dbName: string): StoreTarget => Object.values(STORE_TARGETS).find((t) => t.db === dbName)!;

/** Seed a store through its target's own write, as a restore does. Worlds get their metadata. */
async function seed(dbName: string, _store: string, records: { id: string; name?: string }[]) {
  const target = targetOf(dbName);
  const db = await target.open();
  await target.write(db, records);
  db.close();
}

async function readAll<T = { id: string; name?: string }>(dbName: string, store: string): Promise<T[]> {
  const db = await targetOf(dbName).open();
  const out = await promisifyRequest<T[]>(db.transaction([store], 'readonly').objectStore(store).getAll());
  db.close();
  return out;
}

/**
 * Empty a store rather than delete its database: `dbUtils` never closes the connections it opens, and a
 * leaked handle blocks `deleteDatabase` indefinitely. The world library empties its metadata store too.
 */
async function wipe(dbName: string, store: string) {
  const db = await targetOf(dbName).open();
  const stores = dbName === WORLD_LIBRARY_DB ? [WORLD_STORE, WORLD_META_STORE] : [store];
  const tx = db.transaction(stores, 'readwrite');
  for (const name of stores) tx.objectStore(name).clear();
  await transactionDone(tx);
  db.close();
}

const STORES: [string, string][] = [
  ['worldsDB', 'worlds'],
  ['entitiesDB', 'entities'],
  ['dictionariesDB', 'dictionaries'],
  ['FORMAMORPH_MODELS_DB', 'models'],
  ['statTemplatesDB', 'templates'],
];

const worldsIndex = (worlds: { id: string; name: string }[]): Promise<BackupIndex> =>
  indexOf({ formamorphBackup: 1, data: { worlds } });

/** Run `applyBackup` and record which records it read. */
async function applyRecording(index: BackupIndex, overwrite = NO_OVERWRITE) {
  const read: string[] = [];
  const result = await applyBackup(index, await analyzeBackup(index, 1), overwrite, async (_, record) => {
    read.push(record.id);
    return record;
  });
  return { result, read };
}

describe('backup round trip (IndexedDB)', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  beforeEach(async () => {
    for (const [db, store] of STORES) await wipe(db, store);
  });

  it('lists every store’s items with display labels', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Sedge Landing' }]);
    await seed('entitiesDB', 'entities', [{ id: 'e1', name: 'Mara' }]);

    const { items } = await listBackupItems();
    expect(items.worlds).toEqual([{ id: 'w1', label: 'Sedge Landing' }]);
    expect(items.entities).toEqual([{ id: 'e1', label: 'Mara' }]);
    expect(items.dictionaries).toEqual([]);
  });

  it('counts the stored rows of every category that the list can’t show, and no bundled Avatar', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Sedge Landing' }, { id: 'lostWorld' }]);
    await seed('entitiesDB', 'entities', [{ id: 'e1', name: 'Mara' }, { id: 'lostEntity' }]);
    await seed('FORMAMORPH_MODELS_DB', 'models', [{ id: DEFAULT_AVATAR_ID }, { id: 'lostAvatar' }]);
    await copySaveRecord({ id: 'lostSave', name: 'Turn 9' } as unknown as SaveRecord);
    // A library upgrade writes no metadata row for a world it can't read.
    const db = await STORE_TARGETS.worlds.open();
    const drop = db.transaction([WORLD_META_STORE], 'readwrite');
    drop.objectStore(WORLD_META_STORE).delete('lostWorld');
    await transactionDone(drop);
    db.close();
    const restore = refuseReads({
      [WORLD_STORE]: ['lostWorld'], entities: ['lostEntity'], models: [DEFAULT_AVATAR_ID, 'lostAvatar'], saveRecords: ['lostSave'],
    });

    const { items, unreadable } = await listBackupItems();
    restore();
    await deleteSaveRecord('lostSave');

    expect(unreadable).toBe(4);
    expect(items.worlds.map((r) => r.id)).toEqual(['w1']);
    expect(items.entities.map((r) => r.id)).toEqual(['e1']);
  });

  it('lists a Supporter Copy as blocked and leaves it out of the bundle even when selected', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seed('worldsDB', 'worlds', [{ id: 'plain', name: 'Plain' }, { id: 'copy', name: 'Copy', supporterCopy } as { id: string }]);

    const { items } = await listBackupItems();
    expect(items.worlds).toEqual(expect.arrayContaining([
      { id: 'plain', label: 'Plain' },
      { id: 'copy', label: 'Copy', blocked: "You can't back up a Supporter world" },
    ]));

    const bundle = await buildBundle({ worlds: new Set(['plain', 'copy']) });
    expect(bundle.data.worlds.map((r) => r.id)).toEqual(['plain']);
  });

  it('lists a stamped save as blocked and leaves it out of the bundle', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    for (const save of [{ id: 's-plain', name: 'Plain' }, { id: 's-stamped', name: 'Stamped', supporterCopy }]) {
      await copySaveRecord(save as unknown as SaveRecord);
    }

    const { items } = await listBackupItems();
    expect(items.saves.find((r) => r.id === 's-stamped')?.blocked).toBe("You can't export saves of a Supporter world");
    expect(items.saves.find((r) => r.id === 's-plain')?.blocked).toBeUndefined();
    const bundle = await buildBundle({ saves: new Set(['s-plain', 's-stamped']) });
    expect(bundle.data.saves.map((r) => r.id)).toEqual(['s-plain']);
    for (const id of ['s-plain', 's-stamped']) await deleteSaveRecord(id);
  });

  it('backs up the other worlds when one world file is lost', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Keep' }, { id: 'lost', name: 'Lost' }]);
    const restore = refuseReads({ worlds: ['lost'] });

    const bundle = await buildBundle({ worlds: new Set(['w1', 'lost']) });

    restore();
    expect(bundle.data.worlds.map((r) => r.id)).toEqual(['w1']);
  });

  it('exports only the selected ids', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Keep' }, { id: 'w2', name: 'Drop' }]);
    await seed('entitiesDB', 'entities', [{ id: 'e1', name: 'Mara' }]);

    // entities unselected entirely; only w1 of the two worlds.
    const bundle = await buildBundle({ worlds: new Set(['w1']) });

    expect(bundle.data.worlds.map((r) => r.id)).toEqual(['w1']);
    expect(bundle.data.entities).toEqual([]); // an unselected category exports nothing
    expect(bundle.formamorphBackup).toBe(1);
  });

  it('treats an empty selection set as “none from that category”', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1' }]);
    await seed('entitiesDB', 'entities', [{ id: 'e1' }]);
    // A bundle with no record at all is refused, so one entity goes in.
    const bundle = await buildBundle({ worlds: new Set(), entities: new Set(['e1']) });
    expect(bundle.data.worlds).toEqual([]);
  });

  it('restores a bundle into empty storage — the orphaned-origin recovery path', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Sedge Landing' }]);
    await seed('dictionariesDB', 'dictionaries', [{ id: 'd1', name: 'Lore' }]);
    const file = await buildFile({ worlds: new Set(['w1']), dictionaries: new Set(['d1']) });

    // The new origin: nothing stored at all.
    await wipe('worldsDB', 'worlds');
    await wipe('dictionariesDB', 'dictionaries');

    const index = await readBackupIndex(file);
    const result = await applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE);

    expect(result.worlds).toEqual({ added: 1, overwritten: 0, skipped: 0 });
    expect(await readAll('worldsDB', 'worlds')).toEqual([{ id: 'w1', name: 'Sedge Landing' }]);
    expect(await readAll('dictionariesDB', 'dictionaries')).toEqual([{ id: 'd1', name: 'Lore' }]);
  });

  it('splits fresh from conflicting ids against what is already stored', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Mine' }]);
    const index = await worldsIndex([{ id: 'w1', name: 'Theirs' }, { id: 'w2', name: 'New' }]);

    const worlds = (await analyzeBackup(index, 1)).find((p) => p.category === 'worlds')!;
    expect(worlds.fresh.map((r) => r.id)).toEqual(['w2']);
    expect(worlds.conflicts.map((r) => r.id)).toEqual(['w1']);
  });

  it('keeps the stored copy, unread, when a conflicting category is not set to overwrite', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Mine' }]);
    const index = await worldsIndex([{ id: 'w2', name: 'New' }, { id: 'w1', name: 'Theirs' }]);

    const { result, read } = await applyRecording(index);

    expect(result.worlds).toEqual({ added: 1, overwritten: 0, skipped: 1 });
    expect(read).toEqual(['w2']);
    const stored = await readAll('worldsDB', 'worlds');
    expect(stored.find((r) => r.id === 'w1')?.name).toBe('Mine'); // not clobbered
    expect(stored.find((r) => r.id === 'w2')?.name).toBe('New'); // fresh still lands
  });

  it('replaces the stored copy when the category is set to overwrite', async () => {
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Mine' }]);
    const index = await worldsIndex([{ id: 'w1', name: 'Theirs' }]);

    const result = await applyBackup(index, await analyzeBackup(index, 1), { ...NO_OVERWRITE, worlds: true });

    expect(result.worlds).toEqual({ added: 0, overwritten: 1, skipped: 0 });
    expect((await readAll('worldsDB', 'worlds')).find((r) => r.id === 'w1')?.name).toBe('Theirs');
  });

  it('restores a file too large to read as one string, one record at a time', async () => {
    const bundle: BackupBundle = {
      formamorphBackup: 1,
      appVersion: 'test',
      exportedAt: '',
      data: {
        worlds: [1, 2, 3].map((n) => ({ id: `w${n}`, name: `World ${n}`, data: 'x'.repeat(200) })),
        saves: [],
        entities: [],
        dictionaries: [],
        avatars: [],
        statTemplates: [],
        mascots: [],
        mascotImages: [],
      },
    };
    const whole = new Blob([JSON.stringify(bundle)]);
    // Every record fits under the limit; the file as a whole does not.
    expect(whole.size).toBeGreaterThan(400);

    const { result, read } = await applyRecording(await readBackupIndex(limitedBlob(whole, 400)));

    expect(result.worlds).toEqual({ added: 3, overwritten: 0, skipped: 0 });
    expect(read).toEqual(['w1', 'w2', 'w3']);
    expect(await readAll('worldsDB', 'worlds')).toEqual(bundle.data.worlds);
  });

  it('restores only the ticked entries through the worker op', async () => {
    const index = await worldsIndex([{ id: 'w1', name: 'Keep' }, { id: 'w2', name: 'Skip' }]);
    const plans = (await analyzeBackup(index, 1)).map((p) => ({ ...p, fresh: p.fresh.filter((e) => e.id === 'w1') }));
    const request: RestoreRequest = {
      index, plans, overwrite: NO_OVERWRITE, modes: {}, webpSupported: false,
    };

    const result = await restoreBackup(request);

    expect(result.worlds).toEqual({ added: 1, overwritten: 0, skipped: 0 });
    expect(await readAll('worldsDB', 'worlds')).toEqual([{ id: 'w1', name: 'Keep' }]);
    // The worker writes each world's metadata beside it, so the library lists exactly what was restored.
    expect(await readAll(WORLD_LIBRARY_DB, WORLD_META_STORE)).toEqual([worldMetaOf({ id: 'w1', name: 'Keep' })]);
  });

  it('restores a world in a newer format as it is, behind a locked row', async () => {
    const newer = {
      id: 'w9', name: 'Glass Archive', thumbnail: 'data:image/png;base64,AAA', sourceId: 'srv-9',
      data: { format: READABLE_FORMATS.world + 1, worldOverview: { tags: ['glass'] }, entities: [] },
    };
    const index = await worldsIndex([newer]);

    await restoreBackup({ index, plans: await analyzeBackup(index, 1), overwrite: NO_OVERWRITE, modes: {}, webpSupported: false });

    expect(await readAll(WORLD_LIBRARY_DB, WORLD_STORE)).toEqual([newer]);
    expect(await readAll<WorldMetaRecord>(WORLD_LIBRARY_DB, WORLD_META_STORE)).toEqual([expect.objectContaining({
      id: 'w9', name: 'Glass Archive', sourceId: 'srv-9', thumbnail: '', tags: [], lockedFormat: READABLE_FORMATS.world + 1,
    })]);
  });

  it('round-trips worlds and their metadata through a backup and a restore', async () => {
    const link = { libraryId: 'lib-1', sourceName: 'Mara' };
    const worlds = [
      {
        id: 'w1', name: 'Sedge Landing', description: 'Reeds.', author: 'Ann', thumbnail: 'data:image/png;base64,AAA',
        sourceId: 'srv-1', dirty: true, createdAt: '2026-01-01T00:00:00.000Z',
        data: { worldOverview: { tags: ['marsh'] }, entities: [{ id: 'e1', name: 'Mara', link }], dictionaries: [] },
      },
      { id: 'w2', name: 'Salt Reach', data: { worldOverview: {}, entities: [] } },
    ];
    await seed(WORLD_LIBRARY_DB, WORLD_STORE, worlds);
    const file = await buildFile({ worlds: new Set(['w1', 'w2']) });
    await wipe(WORLD_LIBRARY_DB, WORLD_STORE);

    const index = await readBackupIndex(file);
    await restoreBackup({
      index, plans: await analyzeBackup(index, 1), overwrite: NO_OVERWRITE, modes: {}, webpSupported: false,
    });

    expect(await readAll(WORLD_LIBRARY_DB, WORLD_STORE)).toEqual(worlds);
    const meta = await readAll<WorldMetaRecord>(WORLD_LIBRARY_DB, WORLD_META_STORE);
    expect(meta).toEqual(worlds.map(worldMetaOf));
    expect(meta[0]).toMatchObject({
      name: 'Sedge Landing', tags: ['marsh'], sourceId: 'srv-1', dirty: true,
      linkedCopies: [{ itemId: 'e1', itemName: 'Mara', kind: 'entity', link }],
    });
    const getAll = IDBObjectStore.prototype.getAll;
    const wholeReads: string[] = [];
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (this: IDBObjectStore, ...args) {
      wholeReads.push(this.name);
      return getAll.apply(this, args);
    });
    expect(await listBackupItems().then(({ items }) => items.worlds)).toEqual([
      { id: 'w1', label: 'Sedge Landing' }, { id: 'w2', label: 'Salt Reach' },
    ]);
    await analyzeBackup(index, 1);
    // The checklist and the conflict split list worlds from metadata, never from the world records.
    expect(wholeReads).toContain(WORLD_META_STORE);
    expect(wholeReads).not.toContain(WORLD_STORE);
    vi.restoreAllMocks();
  });

  it('reports image progress across records while it optimizes', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const wounded = [{ all: [{ kind: 'stat', id: 'health', operator: '<', value: 20, unit: 'percent' }] }];
    const world = {
      worldOverview: { thumbnail: png },
      entities: [{ id: 'e1', images: [png] }],
      locations: [{ id: 'l1', backgroundImage: png }],
    };
    const index = await indexOf({
      formamorphBackup: 1,
      data: {
        worlds: [{ id: 'w1', name: 'One', data: world }, { id: 'w2', name: 'Two', data: world }],
        entities: [{ id: 'e1', name: 'Mara', data: { images: [{ data: png }, { data: png, requires: wounded }] } }],
      },
    });
    const progress: number[] = [];
    const request: RestoreRequest = {
      index,
      plans: await analyzeBackup(index, 1),
      overwrite: NO_OVERWRITE,
      modes: { worlds: 'optimize', entities: 'optimize' },
      webpSupported: true,
    };

    await restoreBackup(request, (done) => progress.push(done));

    const total = [...index.data.worlds, ...index.data.entities].reduce((n, e) => n + e.images, 0);
    expect(total).toBe(8);
    expect(progress.at(-1)).toBe(total);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    // The encoder can't run here, so it hands back each source; the records still land whole.
    const worlds = (await readAll('worldsDB', 'worlds')) as { id: string; thumbnail?: string }[];
    expect(worlds.map((r) => r.id)).toEqual(['w1', 'w2']);
    // The library card takes the optimized world's thumbnail.
    expect(worlds.map((r) => r.thumbnail)).toEqual([png, png]);
    // Each image keeps its own rule through the re-encode.
    expect(await readAll('entitiesDB', 'entities'))
      .toEqual([{ id: 'e1', name: 'Mara', data: { images: [{ data: png }, { data: png, requires: wounded }] } }]);
  });
});

describe('Avatars in a backup (IndexedDB)', () => {
  beforeEach(async () => {
    for (const [db, store] of STORES) await wipe(db, store);
  });

  /** Bytes of every value, in no repeating order a chunk edge could hide in. */
  const bytesOf = (length: number) => Uint8Array.from({ length }, (_, n) => (n * 31 + (n >> 8)) & 0xff);
  const avatar = (id: string, name: string, bytes = bytesOf(5), extra: Partial<StoredModelRecord> = {}): StoredModelRecord => ({
    id,
    name,
    createdAt: '2026-01-01T00:00:00.000Z',
    data: { type: 'model/vrm', blob: new Blob([bytes], { type: 'model/vrm' }), size: bytes.length, hash: `hash-${id}`, license: PASSING_LICENSE, thumbnail: 'data:image/webp;base64,AA' },
    ...extra,
  });
  const seedAvatars = (records: StoredModelRecord[]) => seed('FORMAMORPH_MODELS_DB', 'models', records);
  const restoreAll = async (index: BackupIndex) => restoreBackup({
    index, plans: await analyzeBackup(index, 1), overwrite: NO_OVERWRITE, modes: {}, webpSupported: false,
  });

  it('brings back the Avatar an entity picks after a wipe, under the id it had', async () => {
    // Several chunks, and an odd tail that base64 has to pad.
    const bytes = bytesOf(2_000_003);
    const worn = avatar('worn', 'Marsh Coat', bytes);
    const mara = { id: 'e1', name: 'Mara', data: { id: 'e1', name: 'Mara', vrmPick: { kind: 'library', id: 'worn' } as const } };
    // The device default is the one a pick that names nothing falls back to.
    await seedAvatars([avatar('another', 'Another'), worn]);
    await seed('entitiesDB', 'entities', [mara]);
    const file = await buildFile({ entities: new Set(['e1']), avatars: new Set(['another', 'worn']) });
    await wipe('FORMAMORPH_MODELS_DB', 'models');
    await wipe('entitiesDB', 'entities');

    const result = await restoreAll(await readBackupIndex(file));

    expect(result.avatars).toEqual({ added: 2, overwritten: 0, skipped: 0 });
    const [entity] = await readAll<typeof mara>('entitiesDB', 'entities');
    const libraryIds = new Set((await ModelStorageService.getModelMetadata()).map((model) => model.id));
    expect(resolveOwnPick(entity.data.vrmPick, { store: undefined, libraryIds, deviceDefault: 'another' })).toEqual({ kind: 'library', id: 'worn' });

    const stored = (await readAll<StoredModelRecord>('FORMAMORPH_MODELS_DB', 'models')).find((r) => r.id === 'worn')!;
    const { blob, ...data } = stored.data;
    const { blob: _original, ...originalData } = worn.data;
    expect({ ...stored, data }).toEqual({ ...worn, data: originalData });
    expect(blob.type).toBe('model/vrm');
    expect(Buffer.from(await blob.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);
  });

  it('restores the world and the good Avatar of a library where another Avatar stops reading partway', async () => {
    const bytes = bytesOf(1_000_003);
    await seedAvatars([avatar('cut', 'Torn Coat', bytesOf(2_000_003)), avatar('good', 'Marsh Coat', bytes)]);
    await seed('worldsDB', 'worlds', [{ id: 'w1', name: 'Sedge Landing' }]);
    const readAgain = loseFile([2_000_003], 1);
    const { file, leftOut } = await buildBackupInWorker({ worlds: new Set(['w1']), avatars: new Set(['cut', 'good']) }, EXPORTED_AT, []);
    readAgain();
    await wipe('FORMAMORPH_MODELS_DB', 'models');
    await wipe('worldsDB', 'worlds');

    await restoreAll(await readBackupIndex(file!));

    expect(leftOut).toBe(1);
    expect((await readAll('worldsDB', 'worlds')).map((r) => r.name)).toEqual(['Sedge Landing']);
    const [stored, ...others] = await readAll<StoredModelRecord>('FORMAMORPH_MODELS_DB', 'models');
    expect(others).toEqual([]);
    expect(stored.id).toBe('good');
    expect(Buffer.from(await stored.data.blob.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);
  });

  it('leaves out the Avatars this build ships, and keeps a seeded one it does not hold', async () => {
    const supporterCopy = { sourceWorldId: 'w1', listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seedAvatars([
      avatar(DEFAULT_AVATAR_ID, 'Shipped'), avatar(PRALINE_AVATAR_ID, 'Praline'), avatar('mine', 'Mine'),
      avatar('copy', 'Copy', undefined, { supporterCopy }),
    ]);

    const { items } = await listBackupItems();
    expect(items.avatars.map(({ id, blocked }) => [id, !!blocked])).toEqual([
      ['copy', true], ['mine', false], [PRALINE_AVATAR_ID, false],
    ]);

    // The build leaves them out by itself, whatever is selected.
    const bundle = await buildBundle({ avatars: new Set([DEFAULT_AVATAR_ID, 'mine', 'copy', PRALINE_AVATAR_ID]) });
    expect(bundle.data.avatars.map((r) => r.id)).toEqual(['mine', PRALINE_AVATAR_ID]);
  });

  it('backs up an Avatar still stored in the shape from before the library wrapper', async () => {
    const flat = (id: string) => ({ id, name: 'Old Coat', type: 'model/vrm', blob: new Blob([bytesOf(5)]), size: 5, addedAt: '2025-01-01T00:00:00.000Z' });
    await seed('FORMAMORPH_MODELS_DB', 'models', [flat('old'), flat(LEGACY_DEFAULT_AVATAR_ID)]);
    expect((await listBackupItems()).items.avatars.map((r) => r.id)).toEqual(['old']);
    const file = await buildFile({ avatars: new Set(['old', LEGACY_DEFAULT_AVATAR_ID]) });
    await wipe('FORMAMORPH_MODELS_DB', 'models');

    await restoreAll(await readBackupIndex(file));

    const [stored, ...others] = await readAll<StoredModelRecord>('FORMAMORPH_MODELS_DB', 'models');
    expect(others).toEqual([]);
    expect(stored).toMatchObject({ id: 'old', name: 'Old Coat', createdAt: '2025-01-01T00:00:00.000Z', data: { type: 'model/vrm', size: 5 } });
    expect(new Uint8Array(await stored.data.blob.arrayBuffer())).toEqual(bytesOf(5));
  });

  it('restores an Avatar whose file is too large to read as one string', async () => {
    const bytes = bytesOf(3_000_000);
    await seedAvatars([avatar('large', 'Large', bytes)]);
    const json = await gunzip((await buildFile({ avatars: new Set(['large']) })).stream(), '');
    await wipe('FORMAMORPH_MODELS_DB', 'models');
    expect(json.size).toBeGreaterThan(3_900_000);

    await restoreAll(await readBackupIndex(limitedBlob(json, 2 ** 20)));

    const [stored] = await readAll<StoredModelRecord>('FORMAMORPH_MODELS_DB', 'models');
    expect(Buffer.from(await stored.data.blob.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);
  });

  it('drops an Avatar with no file, and names one whose file is not base64 as damaged', async () => {
    const index = await indexOf({
      formamorphBackup: 1,
      data: { avatars: [{ id: 'bare', data: { type: 'model/vrm' } }, { id: 'broken', data: { type: 'model/vrm' }, file: '<html>' }] },
    });
    expect(index.data.avatars.map((r) => r.id)).toEqual(['broken']);
    await expect(restoreAll(index)).rejects.toThrow(/damaged or incomplete/);
  });
});

describe('Code Templates in a backup (IndexedDB)', () => {
  beforeEach(async () => {
    for (const [db, store] of STORES) await wipe(db, store);
  });

  const template = { id: 't1', name: 'Drain Hunger', description: 'Each turn', code: 'return 1;', kind: 'script', timings: ['after'] };
  // A kind this build does not know, as a newer build would write it.
  const newer = { id: 't2', name: 'Later', description: '', code: 'x', kind: 'sceneScript', timings: ['dawn'], extra: 1 };
  const seedTemplates = (rows: (typeof template)[]) => seed('statTemplatesDB', 'templates', rows);
  const storedTemplates = () => readAll('statTemplatesDB', 'templates');

  it('brings back every template after a wipe, one of a newer format included', async () => {
    await seedTemplates([template, newer]);
    const { items } = await listBackupItems();
    expect(items.statTemplates.map((item) => item.label)).toEqual(['Drain Hunger', 'Later']);
    const file = await buildFile({ statTemplates: new Set(items.statTemplates.map((item) => item.id)) });
    await wipe('statTemplatesDB', 'templates');

    const index = await readBackupIndex(file);
    const result = await applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE);

    expect(result.statTemplates).toEqual({ added: 2, overwritten: 0, skipped: 0 });
    expect(await storedTemplates()).toEqual([template, newer]);
  });

  it('brings back every template from an auto backup', async () => {
    await seedTemplates([template]);
    const chunks: Uint8Array[] = [];
    await writeAutoBackup(EXPORTED_AT, new WritableStream<Uint8Array>({ write: (chunk) => { chunks.push(chunk); } }));
    await wipe('statTemplatesDB', 'templates');

    const index = await readBackupIndex(new Blob(chunks as BlobPart[]));
    await applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE);

    expect(await storedTemplates()).toEqual([template]);
  });

  it('skips a template that exists here, and replaces it with Overwrite Existing', async () => {
    await seedTemplates([template]);
    const file = await buildFile({ statTemplates: new Set(['t1']) });
    await seedTemplates([{ ...template, code: 'return 2;' }]);
    const index = await readBackupIndex(file);
    const plans = await analyzeBackup(index, 1);

    const skipped = await applyBackup(index, plans, NO_OVERWRITE);
    expect(skipped.statTemplates).toEqual({ added: 0, overwritten: 0, skipped: 1 });
    expect(await storedTemplates()).toEqual([{ ...template, code: 'return 2;' }]);

    await applyBackup(index, plans, { ...NO_OVERWRITE, statTemplates: true });
    expect(await storedTemplates()).toEqual([template]);
  });

  it('restores a file from before the group, and leaves the templates alone', async () => {
    await seedTemplates([template]);
    const index = await indexOf({ formamorphBackup: 1, data: { worlds: [], saves: [], entities: [{ id: 'e1', name: 'Mara' }], dictionaries: [], avatars: [] } });
    expect(index.data.statTemplates).toEqual([]);

    const result = await applyBackup(index, await analyzeBackup(index, 1), NO_OVERWRITE);

    expect(result.entities.added).toBe(1);
    expect(await storedTemplates()).toEqual([template]);
  });
});
