// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { randomBytes } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Stands in for the catalog, which the worker never starts and the build must never read. */
const catalog = vi.hoisted(() => ({ t: vi.fn(() => '') }));
vi.mock('@/i18n/instance', () => ({ i18n: catalog }));

import { buildBackup, libraryIsEmpty, probeAutoBackup, writeAutoBackup, writeBackup } from './backupWrite';
import { backupFileProblem, indexBackup, readBackupRecord } from './backupIndex';
import { STORE_TARGETS } from './backupRestore';
import { BUNDLED_AVATARS } from './defaultAvatar';
import { STORE_NAME, copySaveRecord, initDB } from '@/components/modals/dbUtils';
import { transactionDone } from './idb';
import { refuseReads } from '@/test/idbRefusal';
import { loseFile } from '@/test/loseFile';
import type { SaveRecord } from '@/types';

const EXPORTED_AT = '2026-12-20T00:00:00.000Z';

async function seedStore(category: 'entities' | 'avatars' | 'statTemplates', records: { id: string; [key: string]: unknown }[]) {
  const target = STORE_TARGETS[category];
  const db = await target.open();
  const clear = db.transaction([target.store], 'readwrite');
  clear.objectStore(target.store).clear();
  await transactionDone(clear);
  await target.write(db, records);
  db.close();
}

/** What a store holds and JSON cannot, as a record over the string limit cannot be JSON either. */
const UNWRITABLE = 1n;

const seedEntities = (records: { id: string; [key: string]: unknown }[]) => seedStore('entities', records);

/** A sink that keeps its bytes and records how it ended. */
function collector(onWrite: () => unknown = () => {}) {
  const chunks: Uint8Array[] = [];
  const end = { closed: false, aborted: undefined as unknown };
  const sink = new WritableStream<Uint8Array>({
    write: async (chunk) => { await onWrite(); chunks.push(chunk); },
    close: () => { end.closed = true; },
    abort: (reason) => { end.aborted = reason; },
  });
  return { sink, end, text: () => gunzipSync(Buffer.concat(chunks)).toString('utf8') };
}

/** Text that gzip can't shrink, so a held sink fills the streams' buffers within a few records on any platform. */
const noise = (length: number) => randomBytes(length).toString('base64').slice(0, length);

beforeEach(() => seedEntities([]));

describe('writeBackup', () => {
  it('writes the released bundle shape as gzip', async () => {
    const mara = { id: 'e1', name: 'Mara 🐸 "Café"', data: { images: ['data:image/png;base64,AA'] } };
    const wren = { id: 'e2', name: 'Wren' };
    const save = { id: 's1', name: 'Turn 8', currentState: { worldName: 'Sedge Landing' } };
    await seedEntities([mara, wren, { id: 'e3', name: 'Unticked' }]);
    await copySaveRecord(save as unknown as SaveRecord);
    const { sink, end, text } = collector();

    await writeBackup({ entities: new Set(['e1', 'e2', 'gone']), saves: new Set(['s1']) }, EXPORTED_AT, sink);

    expect(end).toEqual({ closed: true, aborted: undefined });
    expect(text()).toBe(JSON.stringify({
      formamorphBackup: 1, appVersion: __APP_VERSION__, exportedAt: EXPORTED_AT,
      data: { worlds: [], saves: [save], entities: [mara, wren], dictionaries: [], avatars: [], statTemplates: [], mascots: [], mascotImages: [] },
    }));
  });

  it('keeps an emoji whole where a long record is cut into chunks', async () => {
    // Each start offset puts the 1 MB cut on a different half of a surrogate pair.
    const records = ['', 'x'].map((pad, n) => ({ id: `e${n}`, name: pad + '🐸'.repeat(2 ** 19 + 8) }));
    await seedEntities(records);
    const { sink, text } = collector();

    await writeBackup({ entities: new Set(['e0', 'e1']) }, EXPORTED_AT, sink);

    const { data } = JSON.parse(text()) as { data: { entities: unknown[] } };
    expect(data.entities).toEqual(records);
  });

  it('counts each selected record the file lacks, but no Supporter Copy and no bundled Avatar', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seedEntities([{ id: 'e1' }, { id: 'lost' }, { id: 'copy', supporterCopy }, { id: 'unticked' }]);
    await seedStore('avatars', [{ id: BUNDLED_AVATARS[0].id }, { id: 'noFile', name: 'No file', data: {} }]);
    await copySaveRecord({ id: 'lostSave', name: 'Turn 9' } as unknown as SaveRecord);
    const restore = refuseReads({ entities: ['lost', 'unticked'], avatars: [BUNDLED_AVATARS[0].id], [STORE_NAME]: ['lostSave'] });
    const { sink, end } = collector();

    const result = await writeBackup({
      entities: new Set(['e1', 'lost', 'copy', 'gone']),
      avatars: new Set([BUNDLED_AVATARS[0].id, 'noFile']),
      saves: new Set(['lostSave']),
    }, EXPORTED_AT, sink);
    restore();

    // lost, gone, noFile and lostSave.
    expect(result).toEqual({ wrote: true, leftOut: 4 });
    expect(end.closed).toBe(true);
  });

  it('writes no file when none of the selected records can be read', async () => {
    await seedEntities([{ id: 'lost' }]);
    const restore = refuseReads({ entities: ['lost'] });
    const { sink, end } = collector();

    const result = await writeBackup({ entities: new Set(['lost']) }, EXPORTED_AT, sink);
    restore();

    expect(result).toEqual({ wrote: false, leftOut: 1 });
    expect(end.closed).toBe(false);
    expect(end.aborted).toBeDefined();
  });

  it('drops one unreadable record and keeps the rest', async () => {
    await seedEntities([{ id: 'e1' }, { id: 'lost' }, { id: 'e2' }]);
    const restore = refuseReads({ entities: ['lost'] });
    const { sink, text } = collector();

    await writeBackup({ entities: new Set(['e1', 'lost', 'e2']) }, EXPORTED_AT, sink);
    restore();

    expect((JSON.parse(text()) as { data: { entities: unknown[] } }).data.entities).toEqual([{ id: 'e1' }, { id: 'e2' }]);
  });

  it('fails, never drops records, when the store itself stops answering', async () => {
    await seedEntities([{ id: 'e1' }]);
    const restore = refuseReads({ entities: ['e1'] });
    const broken = new DOMException('Internal error', 'UnknownError');
    vi.spyOn(IDBObjectStore.prototype, 'getKey').mockImplementation(() => { throw broken; });
    const { sink, end } = collector();

    await expect(writeBackup({ entities: new Set(['e1']) }, EXPORTED_AT, sink)).rejects.toBe(broken);
    vi.restoreAllMocks();
    restore();

    expect(end).toEqual({ closed: false, aborted: broken });
  });

  it('keeps a save whose read was cut by a dropped connection', async () => {
    await copySaveRecord({ id: 's1', name: 'Turn 8' } as unknown as SaveRecord);
    await copySaveRecord({ id: 's2', name: 'Turn 9' } as unknown as SaveRecord);
    const get = IDBObjectStore.prototype.get;
    let cut = false;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'get').mockImplementation(function (this: IDBObjectStore, key) {
      const request = get.call(this, key);
      if (this.name === 'saveRecords' && !cut) {
        cut = true;
        // As WebKit does: the handle closes and its running read is aborted, before any `close` event.
        this.transaction.db.close();
        this.transaction.abort();
      }
      return request;
    });
    const { sink, text } = collector();

    await writeBackup({ saves: new Set(['s1', 's2']) }, EXPORTED_AT, sink);
    spy.mockRestore();

    expect(cut).toBe(true);
    expect((JSON.parse(text()) as { data: { saves: { id: string }[] } }).data.saves.map((save) => save.id)).toEqual(['s1', 's2']);
  });

  it('leaves a Supporter Copy out without reading the catalog', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seedEntities([{ id: 'copy', name: 'Copy', supporterCopy }, { id: 'plain', name: 'Plain' }]);
    const { sink, text } = collector();
    catalog.t.mockClear();

    await writeBackup({ entities: new Set(['copy', 'plain']) }, EXPORTED_AT, sink);

    expect((JSON.parse(text()) as { data: { entities: { id: string }[] } }).data.entities.map((r) => r.id)).toEqual(['plain']);
    expect(catalog.t).not.toHaveBeenCalled();
  });

  it('reads no further record while the sink is still busy', async () => {
    // The streams hold a few records' worth between them, however many the library has.
    const ids = Array.from({ length: 24 }, (_, n) => `e${n}`);
    await seedEntities(ids.map((id, n) => ({ id, data: noise(300_000 + n) })));
    const get = vi.spyOn(IDBObjectStore.prototype, 'get');
    let release: () => void = () => {};
    const busy = new Promise<void>((resolve) => { release = resolve; });
    let reached: () => void = () => {};
    const firstWrite = new Promise<void>((resolve) => { reached = resolve; });
    const { sink, end, text } = collector(() => { reached(); return busy; });

    const done = writeBackup({ entities: new Set(ids) }, EXPORTED_AT, sink);
    await firstWrite;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const readWhileBusy = get.mock.calls.length;
    release();
    await done;
    const readInAll = get.mock.calls.length;
    get.mockRestore();

    expect(readWhileBusy).toBeLessThan(ids.length / 2);
    expect(readInAll).toBe(ids.length);
    expect(end.closed).toBe(true);
    expect((JSON.parse(text()) as { data: { entities: unknown[] } }).data.entities).toHaveLength(ids.length);
  });

  it('rejects with the sink’s own error when a write fails', async () => {
    await seedEntities([{ id: 'e1', data: noise(500_000) }, { id: 'e2', data: noise(500_001) }]);
    const full = new DOMException('Disk full', 'QuotaExceededError');
    const { sink } = collector(() => { throw full; });

    await expect(writeBackup({ entities: new Set(['e1', 'e2']) }, EXPORTED_AT, sink)).rejects.toBe(full);
  });

  it('aborts the sink, never closes it, when the library can’t be read', async () => {
    const lost = new Error('Connection lost');
    const open = vi.spyOn(STORE_TARGETS.entities, 'open').mockRejectedValue(lost);
    const { sink, end } = collector();

    await expect(writeBackup({ entities: new Set(['e1']) }, EXPORTED_AT, sink)).rejects.toBe(lost);
    open.mockRestore();

    expect(end).toEqual({ closed: false, aborted: lost });
  });
});

describe('an Avatar in the backup', () => {
  const MB = 2 ** 20;
  const avatar = (id: string, size: number) => ({ id, name: id, data: { type: 'model/vrm', blob: new Blob([new Uint8Array(size)]) } });
  const idsIn = (text: string) => (JSON.parse(text) as { data: { avatars: { id: string }[] } }).data.avatars.map((r) => r.id);

  afterEach(() => { vi.restoreAllMocks(); });

  it('is skipped when its file can’t be read at all, and the others stay', async () => {
    await seedStore('avatars', [avatar('a1', 10), avatar('lost', 11), avatar('a2', 12)]);
    loseFile([11], 0);
    const { sink, end, text } = collector();

    await writeBackup({ avatars: new Set(['lost', 'a1', 'a2']) }, EXPORTED_AT, sink);

    expect(end.closed).toBe(true);
    expect(idsIn(text())).toEqual(['a1', 'a2']);
  });

  it('stops the build and is named when its file stops reading partway, and the sink is aborted', async () => {
    await seedStore('avatars', [avatar('a1', 10), avatar('cut', 3 * MB)]);
    loseFile([3 * MB], 1);
    const { sink, end } = collector();

    expect(await writeBackup({ avatars: new Set(['a1', 'cut']) }, EXPORTED_AT, sink)).toMatchObject({ wrote: false, stoppedAt: 'cut' });

    expect(end.closed).toBe(false);
    expect(end.aborted).toBeDefined();
  });

  it('is left out and counted when its record does not serialize, and the others stay', async () => {
    await seedStore('avatars', [avatar('a1', 10), { ...avatar('huge', 11), note: UNWRITABLE }, avatar('a2', 12)]);
    const { sink, text } = collector();

    expect(await writeBackup({ avatars: new Set(['a1', 'huge', 'a2']) }, EXPORTED_AT, sink)).toEqual({ wrote: true, leftOut: 1 });

    expect(idsIn(text())).toEqual(['a1', 'a2']);
  });

  it('is left out and counted when its file stops reading partway, however many do', async () => {
    await seedStore('avatars', [avatar('cut1', 3 * MB), avatar('a1', 10), avatar('cut2', 2 * MB)]);
    loseFile([3 * MB, 2 * MB], 1);

    const { file, leftOut } = await buildBackup({ avatars: new Set(['cut1', 'a1', 'cut2']) }, EXPORTED_AT);

    expect(leftOut).toBe(2);
    expect(idsIn(gunzipSync(Buffer.from(await file!.arrayBuffer())).toString('utf8'))).toEqual(['a1']);
  });

  it('gives no file, and is counted, when it is the only item', async () => {
    await seedStore('avatars', [avatar('cut', 3 * MB)]);
    loseFile([3 * MB], 1);
    expect(await buildBackup({ avatars: new Set(['cut']) }, EXPORTED_AT)).toEqual({ file: null, leftOut: 1 });
  });

  it('is read once when no file is damaged', async () => {
    await seedStore('avatars', [avatar('a1', 2 * MB), avatar('a2', 3 * MB)]);
    const slice = vi.spyOn(Blob.prototype, 'slice');

    await buildBackup({ avatars: new Set(['a1', 'a2']) }, EXPORTED_AT);

    const reads = slice.mock.contexts.map((blob, n) => `${(blob as Blob).size} from ${slice.mock.calls[n][0]}`);
    expect(new Set(reads).size).toBe(reads.length);
    expect(slice.mock.results.reduce((sum, { value }) => sum + (value as Blob).size, 0)).toBe(5 * MB);
  });

  it('is read no further while the sink is still busy', async () => {
    // Random, so gzip can't shrink it and its bytes reach the sink while the file is read.
    const bytes = randomBytes(24 * MB);
    await seedStore('avatars', [{ id: 'large', data: { type: 'model/vrm', blob: new Blob([bytes]) } }]);
    const slice = vi.spyOn(Blob.prototype, 'slice');
    const full = new DOMException('Disk full', 'QuotaExceededError');
    let fail: () => void = () => {};
    const busy = new Promise<void>((_, reject) => { fail = () => reject(full); });
    let reached: () => void = () => {};
    const firstWrite = new Promise<void>((resolve) => { reached = resolve; });
    const { sink } = collector(() => { reached(); return busy; });

    const done = writeBackup({ avatars: new Set(['large']) }, EXPORTED_AT, sink);
    await firstWrite;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const read = slice.mock.results.reduce((sum, { value }) => sum + (value as Blob).size, 0);
    fail();
    await expect(done).rejects.toBe(full);

    expect(read).toBeGreaterThan(0);
    expect(read).toBeLessThan(bytes.length / 4);
  });
});

describe('writeAutoBackup', () => {
  type Ids = Record<string, { id: string }[]>;
  const idsIn = (text: string) =>
    Object.fromEntries(Object.entries((JSON.parse(text) as { data: Ids }).data).map(([category, records]) => [category, records.map((r) => r.id).sort()]));

  async function clear(db: IDBDatabase, stores: string[]) {
    const transaction = db.transaction(stores, 'readwrite');
    for (const store of stores) transaction.objectStore(store).clear();
    await transactionDone(transaction);
  }
  async function seedWorlds(records: { id: string; [key: string]: unknown }[]) {
    const target = STORE_TARGETS.worlds;
    const db = await target.open();
    await clear(db, [...db.objectStoreNames]);
    await target.write(db, records);
    db.close();
  }
  const avatar = (id: string) => ({ id, name: id, data: { type: 'model/vrm', blob: new Blob([new Uint8Array(8)]) } });
  const bundled = { id: 'bundled', name: 'Bundled', data: {}, sourceHash: 'abc' };

  beforeEach(async () => {
    await clear(await initDB(), [STORE_NAME]);
    await seedWorlds([]);
    await seedStore('avatars', []);
    await seedStore('statTemplates', []);
  });

  it('counts a Code Template as content of the player’s, and writes it', async () => {
    const template = { id: 't1', name: 'Drain Hunger', code: 'return 1;' };
    await seedStore('statTemplates', [template]);
    expect(await libraryIsEmpty()).toBe(false);
    expect(await probeAutoBackup()).toEqual({ hasContent: true, skipped: 0, wiped: false });
    const { sink, text } = collector();

    expect(await writeAutoBackup(EXPORTED_AT, sink)).toEqual({ wrote: true, skipped: 0 });

    expect((JSON.parse(text()) as { data: { statTemplates: unknown[] } }).data.statTemplates).toEqual([template]);
  });

  it('holds the whole library except bundled worlds the player has not changed', async () => {
    await seedWorlds([bundled, { ...bundled, id: 'edited', dirty: true }, { id: 'own', name: 'Own', data: {} }]);
    await seedEntities([{ id: 'e1', name: 'Mara' }]);
    await seedStore('avatars', [avatar(BUNDLED_AVATARS[0].id), avatar('a1')]);
    await copySaveRecord({ id: 's1', name: 'Turn 8' } as unknown as SaveRecord);
    const { sink, end, text } = collector();

    expect(await writeAutoBackup(EXPORTED_AT, sink)).toEqual({ wrote: true, skipped: 0 });

    expect(end.closed).toBe(true);
    expect(idsIn(text())).toMatchObject({ worlds: ['edited', 'own'], saves: ['s1'], entities: ['e1'], avatars: ['a1'] });
  });

  it('refuses a backup that would hold nothing, once Supporter copies and bundled content are out', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seedWorlds([bundled, { id: 'supporter', name: 'Supporter', data: {}, supporterCopy }]);
    await seedStore('avatars', [avatar(BUNDLED_AVATARS[0].id)]);
    const { sink, end } = collector();
    expect(await writeAutoBackup(EXPORTED_AT, sink)).toEqual({ wrote: false, skipped: 0 });
    expect(end.closed).toBe(false);
    expect(end.aborted).toBeDefined();
    // The Supporter Copy is the player's, though no backup holds it.
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 0, wiped: false });
    expect(await libraryIsEmpty()).toBe(false);

    await seedWorlds([bundled]);
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 0, wiped: true });
    expect(await libraryIsEmpty()).toBe(true);
  });

  it('counts the rows it could not read, in every category, and still writes the rest', async () => {
    await seedEntities([{ id: 'e1' }, { id: 'lost' }]);
    await seedStore('avatars', [avatar('a1'), { ...avatar('cut'), data: { type: 'model/vrm', blob: new Blob([new Uint8Array(9)]) } }]);
    const restore = refuseReads({ entities: ['lost'] });
    const readAgain = loseFile([9], 0);
    const { sink, text } = collector();

    expect(await writeAutoBackup(EXPORTED_AT, sink)).toEqual({ wrote: true, skipped: 2 });
    readAgain();
    restore();

    expect(idsIn(text())).toMatchObject({ entities: ['e1'], avatars: ['a1'] });
  });

  it('counts a row that does not serialize, and still writes the rest', async () => {
    await seedEntities([{ id: 'e1' }]);
    for (const [id, gameTime] of [['s1', 1], ['s2', UNWRITABLE], ['s3', 3]] as const) {
      await copySaveRecord({ id, name: id, currentState: { gameTime }, stateHistory: [] } as unknown as SaveRecord);
    }
    const { sink, end, text } = collector();

    expect(await writeAutoBackup(EXPORTED_AT, sink)).toEqual({ wrote: true, skipped: 1 });

    expect(end.closed).toBe(true);
    expect(idsIn(text())).toMatchObject({ entities: ['e1'], saves: ['s1', 's3'] });
  });

  it.each([
    ['an entity', () => seedEntities([{ id: 'huge', note: UNWRITABLE }])],
    ['a save', () => copySaveRecord({ id: 'huge', name: 'Huge', currentState: { gameTime: UNWRITABLE }, stateHistory: [] } as unknown as SaveRecord)],
    ['an Avatar', () => seedStore('avatars', [{ ...avatar('huge'), note: UNWRITABLE }])],
  ])('does not read a library as wiped when all it holds is %s that does not serialize', async (_, seed) => {
    await seed();
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 1, wiped: false });
    expect(await writeAutoBackup(EXPORTED_AT, collector().sink)).toEqual({ wrote: false, skipped: 1 });
  });

  it('does not count an Avatar with no file as unread, so it never makes every auto backup partial', async () => {
    await seedEntities([{ id: 'e1' }]);
    await seedStore('avatars', [{ id: 'noFile', name: 'No file', data: {} }]);
    expect(await writeAutoBackup(EXPORTED_AT, collector().sink)).toEqual({ wrote: true, skipped: 0 });
  });

  it('counts neither a bundled row nor a Supporter Copy as unread', async () => {
    const supporterCopy = { listingId: 'listing-1', accountId: 'account-1', revision: 1 };
    await seedWorlds([bundled, { id: 'supporter', name: 'Supporter', data: {}, supporterCopy }, { id: 'own', name: 'Own', data: {} }]);
    expect(await writeAutoBackup(EXPORTED_AT, collector().sink)).toEqual({ wrote: true, skipped: 0 });
  });

  it('reads a library of only unreadable rows as nothing to write, never as a backup', async () => {
    await seedEntities([{ id: 'lost' }]);
    const restore = refuseReads({ entities: ['lost'] });
    expect(await writeAutoBackup(EXPORTED_AT, collector().sink)).toEqual({ wrote: false, skipped: 1 });
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 1, wiped: true });
    restore();
    expect(await libraryIsEmpty()).toBe(false);
  });

  it('reads an Avatar that fails partway as unreadable, so a library with nothing else reads as wiped', async () => {
    const cut = { id: 'cut', data: { type: 'model/vrm', blob: new Blob([new Uint8Array(2 ** 21)]) } };
    await seedStore('avatars', [cut]);
    const restore = loseFile([2 ** 21], 1);
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 1, wiped: true });

    await seedStore('avatars', [cut, avatar('whole')]);
    expect(await probeAutoBackup()).toEqual({ hasContent: true, skipped: 1, wiped: false });
    restore();
  });

  it('probes for content by the same rules, and rejects when a store fails', async () => {
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 0, wiped: true });
    await seedEntities([{ id: 'e1' }]);
    expect(await probeAutoBackup()).toMatchObject({ hasContent: true, wiped: false });
    expect(await libraryIsEmpty()).toBe(false);
    const lost = new Error('Connection lost');
    const open = vi.spyOn(STORE_TARGETS.entities, 'open').mockRejectedValue(lost);
    await expect(probeAutoBackup()).rejects.toBe(lost);
    await expect(libraryIsEmpty()).rejects.toBe(lost);
    open.mockRestore();
  });

  it('rejects when a store can’t be opened, and never reads it as empty', async () => {
    const lost = new Error('Connection lost');
    const open = vi.spyOn(STORE_TARGETS.entities, 'open').mockRejectedValue(lost);
    await expect(writeAutoBackup(EXPORTED_AT, collector().sink)).rejects.toBe(lost);
    open.mockRestore();
  });
});

describe('indexBackup', () => {
  // The exact text a released build saved as `formamorph-backup-<date>.json`.
  const released = '{"formamorphBackup":1,"appVersion":"3.11.1","exportedAt":"2026-09-10T12:00:00.000Z",'
    + '"data":{"worlds":[],"saves":[],"entities":[{"id":"e1","name":"Mara 🐸"}],"dictionaries":[]}}';
  const problemOf = (file: Blob) => indexBackup(file).then(() => 'read', (err: unknown) => backupFileProblem(err));

  it.each([
    ['a plain .json', new Blob([released])],
    ['a gzip', new Blob([gzipSync(released)])],
  ])('reads the same records from %s backup, whatever its name', async (_, file) => {
    const index = await indexBackup(file);

    expect(index).toMatchObject({ formamorphBackup: 1, appVersion: '3.11.1', exportedAt: '2026-09-10T12:00:00.000Z' });
    expect(await readBackupRecord(index, index.data.entities[0])).toEqual({ id: 'e1', name: 'Mara 🐸' });
  });

  it('names a cut-off or altered gzip as damaged', async () => {
    const whole = gzipSync(released);
    const altered = Uint8Array.from(whole);
    altered[whole.length - 6] ^= 0xff;

    expect(await problemOf(new Blob([whole.subarray(0, whole.length - 20)]))).toBe('damaged');
    expect(await problemOf(new Blob([whole.subarray(0, 2)]))).toBe('damaged');
    expect(await problemOf(new Blob([altered]))).toBe('damaged');
  });

  it('refuses a sound gzip of something else as the plain file would be', async () => {
    expect(await problemOf(new Blob([gzipSync('{"hello":"world"}')]))).toBe('notBackup');
    expect(await problemOf(new Blob([gzipSync('hello')]))).toBe('notJson');
  });

  it('passes on an error from reading the file itself', async () => {
    const gone = new DOMException('The file could not be read', 'NotReadableError');
    const file = new Blob([gzipSync(released)]);
    file.stream = () => new ReadableStream({ start: (controller) => controller.error(gone) });

    await expect(indexBackup(file)).rejects.toBe(gone);
  });
});
