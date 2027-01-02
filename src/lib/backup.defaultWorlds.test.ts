// @vitest-environment jsdom
// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  ...(await (await import('@/test/inlineJsonWorker')).inlineJsonWorker()),
}));
import { analyzeBackup, readBackupIndex, restoreBackup } from '@/lib/backup';
import { writeAutoBackup } from '@/lib/backupWrite';
import { readDeletedDefaultWorlds } from '@/lib/defaultWorlds';
import { applyMerge, planMerge, snapshotsOf } from '@/lib/profileMerge/engine';
import { settingsCategory } from '@/lib/profileMerge/settings';
import type { ProfileMergeBridge } from '@/lib/profileMerge/bridge';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { promisifyRequest, transactionDone } from '@/lib/idb';
import { buildBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { libraryTransaction, openWorldLibrary, putWorldRecords, WORLD_META_STORE, WORLD_STORE } from '@/lib/worldLibrary';
import WorldStorageService, { type StoredWorldRecord } from '@/services/WorldStorageService';

const SEED = [{ id: 'rampage', defaultName: 'Rampage' }];
const EXPORTED_AT = '2026-12-20T00:00:00.000Z';
const NO_OVERWRITE = { worlds: false, saves: false, entities: false, dictionaries: false, avatars: false, statTemplates: false, mascots: false };
/** The bundle after an app update changed this world. */
const updatedBundle = { ...bundledWorlds, hashOf: async () => 'NEXT-VERSION' };

// The first hash read imports its module: a one-time load, so it belongs to startup.
await bundledWorlds.hashOf('rampage');

const launch = (bundle = bundledWorlds) => WorldStorageService.loadDefaultWorlds(SEED, bundle);
const stored = async (): Promise<StoredWorldRecord> => {
  const db = await openWorldLibrary();
  const record = await promisifyRequest<StoredWorldRecord>(db.transaction([WORLD_STORE], 'readonly').objectStore(WORLD_STORE).get('rampage'));
  db.close();
  return record;
};
const put = async (record: StoredWorldRecord) => {
  const db = await openWorldLibrary();
  await putWorldRecords(db, [record]);
  db.close();
};

/** Empty the library as a browser wipe does: no delete runs, so nothing marks the default as deleted. */
async function wipe() {
  const db = await openWorldLibrary();
  const transaction = libraryTransaction(db, 'readwrite');
  for (const name of [WORLD_STORE, WORLD_META_STORE]) transaction.objectStore(name).clear();
  await transactionDone(transaction);
  db.close();
}

const edit = async (name: string) => {
  const { id, data } = await stored();
  await WorldStorageService.storeWorld({ id, name, data, dirty: true, editedAt: '2026-12-01T00:00:00.000Z' });
};
/** A listing's next version installed over the player's published default. */
const download = async (name: string) => {
  const { id, data } = await stored();
  await WorldStorageService.storeWorld({
    id, name, data, sourceId: 'srv-1', dirty: false, downloadedAt: '2026-12-02T00:00:00.000Z', sourceUpdatedAt: 'T2',
  });
};

const autoBackup = async (): Promise<Blob> => {
  const chunks: Uint8Array[] = [];
  await writeAutoBackup(EXPORTED_AT, new WritableStream<Uint8Array>({ write: (chunk) => { chunks.push(chunk); } }));
  return new Blob(chunks as BlobPart[]);
};
const manualBackup = async (): Promise<Blob> => (await buildBackupInWorker({ worlds: new Set(['rampage']) }, EXPORTED_AT, [])).file!;
/** The `.json` file 3.9.0 saves: whole records, and no Avatars category. */
const releasedBackup = async (): Promise<Blob> => new Blob([JSON.stringify({
  formamorphBackup: 1, appVersion: '3.9.0', exportedAt: EXPORTED_AT,
  data: { worlds: [await stored()], saves: [], entities: [], dictionaries: [] },
})]);

const restore = async (file: Blob, overwrite = NO_OVERWRITE) => {
  const index = await readBackupIndex(file);
  return (await restoreBackup({ index, plans: await analyzeBackup(index, 1), overwrite, modes: {}, webpSupported: false })).worlds;
};

beforeEach(async () => {
  // jsdom's Blob has no streams; the worker has the native one.
  vi.stubGlobal('Blob', NodeBlob);
  localStorage.clear();
  await wipe();
  await launch();
});
afterEach(() => { vi.unstubAllGlobals(); });

describe('restoring a default world after a wipe seeded it again', () => {
  it.each([
    ['an edited copy from an auto backup', edit, autoBackup],
    ['an edited copy from a manual backup', edit, manualBackup],
    ['an edited copy from a released .json backup', edit, releasedBackup],
    ['a community download from an auto backup', download, autoBackup],
    ['a community download from a manual backup', download, manualBackup],
    ['a community download from a released .json backup', download, releasedBackup],
  ])('brings back %s, and later launches leave it alone', async (_name, change, backUp) => {
    await change('My Rampage');
    const file = await backUp();
    await wipe();
    await launch();
    expect((await stored()).name).not.toBe('My Rampage');

    expect(await restore(file)).toEqual({ added: 1, overwritten: 0, skipped: 0 });

    expect((await stored()).name).toBe('My Rampage');
    expect((await launch(updatedBundle)).updated).toEqual([]);
    expect((await stored()).name).toBe('My Rampage');
  });

  it('skips an unchanged default in a manual backup, so older bundled content never replaces a newer default', async () => {
    const newer = await stored();
    await put({ ...newer, name: 'Older Rampage', sourceHash: 'OLDER' });
    const file = await manualBackup();
    await put(newer);

    expect(await restore(file)).toEqual({ added: 0, overwritten: 0, skipped: 1 });

    expect(await stored()).toMatchObject({ name: newer.name, sourceHash: newer.sourceHash });
  });

  it('keeps a default the player edited while the restore was being set up', async () => {
    await edit('Backed Up');
    const index = await readBackupIndex(await manualBackup());
    await wipe();
    await launch();
    const plans = await analyzeBackup(index, 1);
    await edit('Saved in Another Tab');

    const { worlds } = await restoreBackup({ index, plans, overwrite: NO_OVERWRITE, modes: {}, webpSupported: false });

    expect(worlds).toEqual({ added: 0, overwritten: 0, skipped: 1 });
    expect((await stored()).name).toBe('Saved in Another Tab');
  });

  it.each([['edited', edit], ['downloaded', download]])(
    'skips the backup copy of a stored default the player %s, until Overwrite Existing is on',
    async (_name, change) => {
      await edit('Backed Up');
      const file = await manualBackup();
      await wipe();
      await launch();
      await change('Newer Work');

      expect(await restore(file)).toEqual({ added: 0, overwritten: 0, skipped: 1 });
      expect((await stored()).name).toBe('Newer Work');

      expect(await restore(file, { ...NO_OVERWRITE, worlds: true })).toEqual({ added: 0, overwritten: 1, skipped: 0 });
      expect((await stored()).name).toBe('Backed Up');
    },
  );
});

describe('a deleted default world that comes back', () => {
  const stale = async () => put({ ...(await stored()), name: 'Older Rampage', sourceHash: 'OLDER' });

  it('updates again after a restore of an old version', async () => {
    await stale();
    const file = await manualBackup();
    await WorldStorageService.deleteWorld('rampage');
    expect(await restore(file)).toEqual({ added: 1, overwritten: 0, skipped: 0 });

    expect((await launch()).updated).toHaveLength(1);

    expect((await stored()).name).not.toBe('Older Rampage');
    expect(readDeletedDefaultWorlds().has('rampage')).toBe(false);
  });

  it('updates again after the merge copies the AppData mark over a world the folder keeps', async () => {
    await WorldStorageService.deleteWorld('rampage');
    const appData = { ...localStorage };
    localStorage.clear();
    await launch();
    await stale();
    // Settings merge reads only `settings`.
    const category = settingsCategory({ settings: async () => appData } as unknown as ProfileMergeBridge);
    const { source, target } = await snapshotsOf([category]);
    await applyMerge(planMerge([category], source, target), [category]);
    expect(readDeletedDefaultWorlds().has('rampage')).toBe(true);

    expect((await launch()).updated).toHaveLength(1);

    expect((await stored()).name).not.toBe('Older Rampage');
    expect(readDeletedDefaultWorlds().has('rampage')).toBe(false);
  });

  it('keeps the edits of a restored edited copy across launches', async () => {
    await edit('My Rampage');
    const file = await manualBackup();
    await WorldStorageService.deleteWorld('rampage');
    await restore(file);

    for (let start = 1; start <= 2; start++) expect((await launch(updatedBundle)).updated).toEqual([]);

    expect((await stored()).name).toBe('My Rampage');
    expect(readDeletedDefaultWorlds().has('rampage')).toBe(false);
  });
});
