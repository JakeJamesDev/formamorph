// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** Stands in for the catalog, which the worker never starts and the build must never read. */
const catalog = vi.hoisted(() => ({ t: vi.fn(() => '') }));
vi.mock('@/i18n/instance', () => ({ i18n: catalog }));

import { writeBackup } from './backupWrite';
import { backupFileProblem, indexBackup, readBackupRecord } from './backupIndex';
import { STORE_TARGETS } from './backupRestore';
import { copySaveRecord } from '@/components/modals/dbUtils';
import { transactionDone } from './idb';
import { refuseReads } from '@/test/idbRefusal';
import type { SaveRecord } from '@/types';

const EXPORTED_AT = '2026-12-20T00:00:00.000Z';

async function seedEntities(records: { id: string; [key: string]: unknown }[]) {
  const target = STORE_TARGETS.entities;
  const db = await target.open();
  const clear = db.transaction([target.store], 'readwrite');
  clear.objectStore(target.store).clear();
  await transactionDone(clear);
  await target.write(db, records);
  db.close();
}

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

/** Text that gzip can't shrink, so compressed bytes reach the sink while the build runs. */
const noise = (length: number) => {
  let seed = length;
  return Array.from({ length }, () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return String.fromCharCode(33 + (seed >> 8) % 90);
  }).join('');
};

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
      data: { worlds: [], saves: [save], entities: [mara, wren], dictionaries: [] },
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
