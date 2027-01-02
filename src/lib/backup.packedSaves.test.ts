// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { gunzipSync } from 'node:zlib';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The worker's own ops, run in-process: node has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => (await import('@/test/inlineJsonWorker')).inlineJsonWorker());

import { STORE_NAME, copySaveRecord, deleteSaveRecord, getAllSaveRecords, getSaveRecord, initDB } from '@/components/modals/dbUtils';
import { analyzeBackup, perCategory, readBackupIndex, restoreBackup } from './backup';
import { STORE_TARGETS } from './backupRestore';
import { writeBackup, type BackupSelection } from './backupWrite';
import { withStoredFormat } from './contentFormat';
import { buildLongSave } from './devFixtures/longSave';
import whiteRoomSave from './devFixtures/whiteRoomSave.json';
import { promisifyRequest } from './idb';
import { decodeSave, type SaveWorld } from './saveCodec';
import { SAVE_FORMAT } from './saveFormat';
import { packSave } from './savePack';
import { migrateWorld } from './version';
import { NESTED_RECORD } from '@/test/saveFixtures/records';
import { decode, storedText } from '@/test/saveFixtures/stored';
import { BASE_WORLD, loadArgsOf } from '@/test/saveFixtures/worlds';
import type { SaveObject, SaveRecord } from '@/types';

const NO_OVERWRITE = perCategory(() => false);

const throughFile = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const record = (value: object) => value as unknown as SaveRecord;
const fileOf = (saves: object[]) => new Blob([JSON.stringify({ formamorphBackup: 1, data: { saves } })]);

/** The stored row, before a read unpacks it. */
const rawRow = async (id: string): Promise<unknown> =>
  promisifyRequest((await initDB()).transaction([STORE_NAME]).objectStore(STORE_NAME).get(id));

async function wipe() {
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
}

/** A backup of every stored save, and of `others`, as a file. */
async function backUp(others: BackupSelection = {}): Promise<{ file: Blob; saves: Record<string, unknown>[]; leftOut: number }> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const sink = new WritableStream<Uint8Array<ArrayBuffer>>({ write: (chunk) => { chunks.push(chunk); } });
  const ids = (await getAllSaveRecords()).map(({ id }) => id);
  const { leftOut } = await writeBackup({ ...others, saves: new Set(ids) }, '2026-12-20T00:00:00.000Z', sink);
  const { data } = JSON.parse(gunzipSync(Buffer.concat(chunks)).toString('utf8')) as { data: { saves: Record<string, unknown>[] } };
  return { file: new Blob(chunks), saves: data.saves, leftOut };
}

async function restore(file: Blob) {
  const index = await readBackupIndex(file);
  const plans = await analyzeBackup(index, 10);
  return restoreBackup({ index, plans, overwrite: NO_OVERWRITE, modes: {}, webpSupported: false });
}

const plain = (id: string) => record(withStoredFormat('save', { id, name: id, currentState: { gameTime: 2 }, stateHistory: [{ gameTime: 1 }] }));
const long = record(withStoredFormat('save', {
  id: 'long', name: 'Long',
  ...buildLongSave(whiteRoomSave as unknown as SaveObject, { turns: 20, narrations: ['Rain taps.', 'A lamp burns.'], images: ['x'], imageEvery: 5, logLines: 3 }),
}));
const full = record(withStoredFormat('save', { ...decode<object>(storedText('written/full.json')), id: 'full' }));

beforeEach(wipe);

describe('saves in a backup', () => {
  it.each([['a long save', long], ['a save with every field set', full]])('gives back %s after a wipe, and the same playthrough loads', async (_name, save) => {
    await copySaveRecord(save);
    const { file, saves } = await backUp();
    expect(saves[0]).toMatchObject({ stateHistory: null, packedHistory: expect.any(Array) as unknown });
    await wipe();
    expect(await getAllSaveRecords()).toEqual([]);

    await restore(file);

    expect(JSON.stringify(await rawRow(save.id))).toBe(JSON.stringify(save));
    const loaded = migrateWorld(BASE_WORLD);
    const world: SaveWorld = { ...loadArgsOf(loaded), connections: [], entityOn: () => true, statGroups: [] };
    const load = (from: unknown) => decodeSave(throughFile(from), world, () => Promise.reject(new Error('an envelope never flattens')));
    const [before, after] = [await load(save), await load(await getSaveRecord(save.id))];
    expect(before.playthrough).not.toBeNull();
    expect(after).toEqual(before);
  });

  it('restores from a backup written before saves were packed', async () => {
    await restore(fileOf([long, plain('s1')]));
    expect(JSON.stringify(await rawRow('long'))).toBe(JSON.stringify(long));
    expect(await rawRow('s1')).toEqual(plain('s1'));
  });

  it('carry the packed format when the stored row has none', async () => {
    await copySaveRecord(record({ id: 's1', name: 's1', currentState: { gameTime: 2 }, stateHistory: [{ gameTime: 1 }] }));
    expect((await backUp()).saves[0]).toMatchObject({ format: SAVE_FORMAT, stateHistory: null });
  });

  it.each([
    ['a locked save', { ...plain('kept'), format: SAVE_FORMAT + 1 }],
    ['a nested legacy save', { ...NESTED_RECORD, id: 'kept' }],
    ['a damaged packed save', { ...packSave(plain('kept')), packedHistory: [{ n: 3 }] }],
    ['a malformed save', { id: 'kept', name: 'kept', currentState: null, stateHistory: [7] }],
  ])('hold %s unchanged, and give it back unchanged', async (_name, save) => {
    await copySaveRecord(record(save));
    const { file, saves } = await backUp();
    expect(saves).toEqual([throughFile(save)]);
    await wipe();
    await restore(file);
    expect(await rawRow('kept')).toEqual(throughFile(save));
  });

  it('restore with the entities beside them when one of each does not serialize', async () => {
    const { store, open, write } = STORE_TARGETS.entities;
    const entities = [{ id: 'e1', name: 'Mara' }, { id: 'e2', name: 'Huge', note: 1n }, { id: 'e3', name: 'Wren' }];
    const db = await open();
    const all = (): Promise<unknown[]> => promisifyRequest(db.transaction([store]).objectStore(store).getAll());
    await write(db, entities);
    for (const save of [plain('s1'), record({ ...plain('s2'), currentState: { gameTime: 2n } }), plain('s3')]) await copySaveRecord(save);

    const { file, leftOut } = await backUp({ entities: new Set(['e1', 'e2', 'e3']) });
    expect(leftOut).toBe(2);
    await wipe();
    await promisifyRequest(db.transaction([store], 'readwrite').objectStore(store).clear());
    expect(await all()).toEqual([]);

    expect(await restore(file)).toMatchObject({ saves: { added: 2 }, entities: { added: 2 } });

    expect(await all()).toMatchObject([entities[0], entities[2]]);
    expect(await getAllSaveRecords()).toEqual([plain('s1'), plain('s3')]);
    db.close();
  });

  it('restore beside one whose packed history is damaged', async () => {
    const good = packSave(plain('good'));
    const bad = { ...packSave(plain('bad')), packedHistory: [{ n: 3 }] };
    expect((await restore(fileOf([bad, good]))).saves).toMatchObject({ added: 2 });
    expect(await rawRow('good')).toEqual(plain('good'));
    expect((await getAllSaveRecords()).map(({ id }) => id)).toEqual(['bad', 'good']);
  });
});
