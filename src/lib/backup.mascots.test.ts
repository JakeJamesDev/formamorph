// Custom Mascots through the page's own backup and restore, over real stores. Must load before anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { randomBytes } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refuseReads } from '@/test/idbRefusal';
import { loseFile } from '@/test/loseFile';

// The worker's own op, run in-process: node has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => (await import('@/test/inlineJsonWorker')).inlineJsonWorker());
const saved = vi.hoisted(() => ({ files: [] as Blob[] }));
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: async (file: Blob) => { saved.files.push(file); return false; } }));

import { changeHelpSettings, currentCustomMascots, currentHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { createAutoBackup } from '@/lib/autoBackup/autoBackup';
import {
  analyzeBackup, listBackupItems, perCategory, readBackupIndex, restoreBackup, saveBackup,
  type BackupBundle, type BackupIndex, type BackupSelection,
} from '@/lib/backup';
import { STORE_TARGETS } from '@/lib/backupRestore';
import { libraryIsEmpty, probeAutoBackup, writeAutoBackup } from '@/lib/backupWrite';
import { defaultMascotRig, type MascotImageRef, type MascotRig } from '@/lib/formaquestion/mascot';
import { clearMascotImages, getMascotImage, listMascotImageIds, putMascotImage } from '@/lib/formaquestion/mascotImageStore';
import { DEFAULT_MASCOT_ID, supporterMascotId, type MascotPreset } from '@/lib/formaquestion/mascotPresets';
import { gunzip } from '@/lib/gzip';
import { transactionDone } from '@/lib/idb';
import { fakeBackupFolder } from '@/test/fakeBackupFolder';
import { backupName } from '../../electron/backupName.cjs';

const EXPORTED_AT = '2026-12-20T00:00:00.000Z';
const NOW = Date.parse(EXPORTED_AT);

/** The browser's `localStorage`, which node lacks. `full` makes it refuse every write, as a full one does. */
const storage = { full: false, held: new Map<string, string>() };
vi.stubGlobal('localStorage', {
  getItem: (key: string) => storage.held.get(key) ?? null,
  setItem: (key: string, value: string) => {
    if (storage.full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    storage.held.set(key, value);
  },
  removeItem: (key: string) => { storage.held.delete(key); },
});

const stored = (id: string): MascotImageRef => ({ kind: 'stored', id });
const rigWith = (base: MascotImageRef, ...overlays: MascotImageRef[]): MascotRig => ({
  ...defaultMascotRig(),
  base,
  layers: [{ id: 'hi', name: 'Hi', kind: 'state', enabled: true, images: overlays }],
  voice: 'Dry and brief.',
});
const reed: MascotPreset = { id: 'reed', name: 'Captain Reed', rig: rigWith(stored('body'), stored('smile'), { kind: 'bundled', name: 'blush' }) };
const marsh: MascotPreset = { id: 'marsh', name: 'Marsh', rig: rigWith(stored('body'), stored('hat')), sourceId: 'listing-9' };
const SUPPORTER_ID = supporterMascotId('listing-1');
const supporter: MascotPreset = {
  id: SUPPORTER_ID, name: 'Gilded Heron', supporter: { listingId: 'listing-1', revision: 1, accountId: 'account-1' },
  rig: rigWith({ kind: 'supporter', id: 'listing-1', revision: 1, index: 0 }),
};

const bytes = Object.fromEntries(['body', 'smile', 'hat'].map((id, n) => [id, randomBytes(100 + n)]));
const putImage = (id: string, content: Uint8Array = bytes[id]) => putMascotImage(id, new Blob([content as BlobPart], { type: 'image/webp' }));
/** A file the base64 reader takes in two reads. */
const TWO_CHUNKS = 3 * 2 ** 18 + 1;
const imageBytes = async (id: string) => {
  const blob = await getMascotImage(id);
  return blob && { type: blob.type, bytes: Buffer.from(await blob.arrayBuffer()) };
};

async function seedEntities(ids: string[]) {
  const target = STORE_TARGETS.entities;
  const db = await target.open();
  const clear = db.transaction([target.store], 'readwrite');
  clear.objectStore(target.store).clear();
  await transactionDone(clear);
  await target.write(db, ids.map((id) => ({ id, name: id })));
  db.close();
}

const setMascots = (mascots: MascotPreset[], activeId = DEFAULT_MASCOT_ID) => changeHelpSettings({ mascotPresets: { activeId, mascots } });
async function wipe() {
  storage.held.clear();
  await clearMascotImages();
  await seedEntities([]);
}

const everyMascot = (): BackupSelection => ({ mascots: new Set(currentCustomMascots().map(({ id }) => id)) });
/** The file the dialog's Save backup downloads, and how many items it lacks. */
async function manual(selection: BackupSelection = everyMascot()) {
  const leftOut = await saveBackup(selection);
  return { file: saved.files.at(-1)!, leftOut };
}
async function auto() {
  const chunks: Uint8Array[] = [];
  const sink = new WritableStream<Uint8Array>({ write: (chunk) => { chunks.push(chunk); } });
  const result = await writeAutoBackup(EXPORTED_AT, sink, [], currentCustomMascots());
  return { file: new Blob(chunks as BlobPart[]), ...result };
}
const contentOf = async (file: Blob) => (JSON.parse(await (await gunzip(file.stream(), '')).text()) as BackupBundle).data;

const NO_OVERWRITE = perCategory(() => false);
/** Restore everything `ticked` names, as the dialog does. */
async function restore(source: Blob | BackupIndex, { overwrite = NO_OVERWRITE, ticked = (_id: string): boolean => true } = {}) {
  const index = source instanceof Blob ? await readBackupIndex(source) : source;
  const plans = (await analyzeBackup(index, 1)).map(({ category, fresh, conflicts }) =>
    ({ category, fresh: fresh.filter(({ id }) => ticked(id)), conflicts: conflicts.filter(({ id }) => ticked(id)) }));
  return restoreBackup({ index, plans, overwrite, modes: {}, webpSupported: false });
}

let restoreReads = () => {};
beforeEach(async () => {
  storage.full = false;
  saved.files.length = 0;
  await wipe();
});
afterEach(() => {
  restoreReads();
  restoreReads = () => {};
});

describe('custom Mascots in a backup', () => {
  it.each([['a manual', manual], ['an auto', auto]])('come back with the same look and image bytes through %s backup', async (_name, build) => {
    await seedEntities(['mara']);
    for (const id of ['body', 'smile', 'hat']) await putImage(id);
    setMascots([reed, supporter, marsh], 'reed');
    const { file } = await build();
    await wipe();

    const counts = await restore(file);

    expect(counts.mascots).toEqual({ added: 2, overwritten: 0, skipped: 0 });
    expect(currentHelpSettings().mascotPresets.mascots).toEqual([reed, marsh]);
    for (const id of ['body', 'smile', 'hat']) expect(await imageBytes(id)).toEqual({ type: 'image/webp', bytes: bytes[id] });
  });

  it('put a shared image in the file once, and no Supporter Mascot or image nobody uses', async () => {
    for (const id of ['body', 'smile', 'hat']) await putImage(id);
    await putImage('unused', randomBytes(8));
    setMascots([reed, supporter, marsh]);

    const { mascots, mascotImages } = await contentOf((await manual()).file);

    expect(mascots).toEqual([reed, marsh]);
    expect(mascotImages.map(({ id }) => id)).toEqual(['body', 'smile', 'hat']);
  });

  it('are listed by name, without a Supporter Mascot', async () => {
    setMascots([reed, supporter]);
    expect((await listBackupItems()).items.mascots.map(({ id, label }) => [id, label])).toEqual([['reed', 'Captain Reed']]);
  });

  it('leave out an unticked Mascot and the images only it uses', async () => {
    for (const id of ['body', 'smile', 'hat']) await putImage(id);
    setMascots([reed, marsh]);

    const { mascots, mascotImages } = await contentOf((await manual({ mascots: new Set(['marsh']) })).file);

    expect(mascots).toEqual([marsh]);
    expect(mascotImages.map(({ id }) => id)).toEqual(['body', 'hat']);
  });

  it('are read again for each backup, and count a ticked one deleted since the list opened', async () => {
    for (const id of ['body', 'hat']) await putImage(id);
    setMascots([{ ...marsh, name: 'Old name' }, { ...marsh, id: 'gone' }]);
    const selection = everyMascot();
    setMascots([marsh]);

    const { file, leftOut } = await manual(selection);

    expect((await contentOf(file)).mascots).toEqual([marsh]);
    expect(leftOut).toBe(1);
  });

  it.each([
    ['cannot be read', () => refuseReads({ images: ['smile'] }), 100],
    ['stops reading partway', () => loseFile([TWO_CHUNKS], 1), TWO_CHUNKS],
  ])('count an image that %s, and keep everything else', async (_name, lose, size) => {
    await seedEntities(['mara']);
    await putImage('body');
    await putImage('hat');
    await putImage('smile', new Uint8Array(size));
    setMascots([reed, marsh]);
    restoreReads = lose();

    const { file, leftOut } = await manual({ ...everyMascot(), entities: new Set(['mara']) });
    const content = await contentOf(file);

    expect(leftOut).toBe(1);
    expect(content.entities).toHaveLength(1);
    expect(content.mascots).toEqual([reed, marsh]);
    expect(content.mascotImages.map(({ id }) => id)).toEqual(['body', 'hat']);
  });

  it('let an auto backup skip an image it cannot read', async () => {
    await seedEntities(['mara']);
    await putImage('body');
    setMascots([reed]);
    restoreReads = refuseReads({ images: ['smile'] });
    await putImage('smile');
    const result = await auto();
    expect(result).toMatchObject({ wrote: true, skipped: 1 });
    expect((await contentOf(result.file)).mascotImages.map(({ id }) => id)).toEqual(['body']);
  });
});

describe('a library with only Mascots', () => {
  beforeEach(async () => {
    for (const id of ['body', 'smile']) await putImage(id);
    setMascots([reed]);
  });

  it('counts as empty and wiped, and makes no auto backup', async () => {
    expect(await libraryIsEmpty()).toBe(true);
    expect(await probeAutoBackup()).toEqual({ hasContent: false, skipped: 0, wiped: true });
    restoreReads = refuseReads({ images: ['smile'] });
    // An unreadable image is no failure here: no backup was due.
    expect(await auto()).toMatchObject({ wrote: false, skipped: 0 });
  });

  it('makes a manual backup, also when none of the images can be read', async () => {
    restoreReads = refuseReads({ images: ['body', 'smile'] });
    const { file, leftOut } = await manual();
    expect((await contentOf(file)).mascots).toEqual([reed]);
    expect(leftOut).toBe(2);
  });
});

describe('a restore of Mascots', () => {
  /** A backup of both Mascots, made on a device that then lost everything. */
  async function backupOfBoth() {
    for (const id of ['body', 'smile', 'hat']) await putImage(id);
    setMascots([reed, marsh]);
    const { file } = await manual();
    await wipe();
    return file;
  }

  it('skips a Mascot that exists here, and replaces it with Overwrite Existing', async () => {
    const file = await backupOfBoth();
    const mine = { ...reed, name: 'Edited Reed' };
    setMascots([mine]);

    expect((await restore(file)).mascots).toEqual({ added: 1, overwritten: 0, skipped: 1 });
    expect(currentCustomMascots()).toEqual([mine, marsh]);

    expect((await restore(file, { overwrite: { ...NO_OVERWRITE, mascots: true } })).mascots).toEqual({ added: 0, overwritten: 2, skipped: 0 });
    expect(currentCustomMascots()).toEqual([reed, marsh]);
  });

  it('gives a skipped Mascot the images this device lacks, and leaves the ones it has', async () => {
    const file = await backupOfBoth();
    setMascots([reed]);
    const kept = randomBytes(5);
    await putImage('body', kept);

    await restore(file, { ticked: (id) => id === 'reed' });

    expect((await imageBytes('smile'))?.bytes).toEqual(bytes.smile);
    expect((await imageBytes('body'))?.bytes).toEqual(kept);
    // Only the unticked Mascot uses this one.
    expect(await listMascotImageIds()).not.toContain('hat');
    expect(currentCustomMascots()).toEqual([reed]);
  });

  it.each([
    ['row', () => refuseReads({ images: ['smile'] }), 5],
    ['file', () => loseFile([5], 0), 5],
    ['file, past its first part,', () => loseFile([TWO_CHUNKS], 1), TWO_CHUNKS],
  ])('replaces a stored image whose %s this device can no longer read', async (_name, lose, size) => {
    const file = await backupOfBoth();
    setMascots([reed]);
    await putImage('smile', new Uint8Array(size));
    restoreReads = lose();

    await restore(file);
    restoreReads();

    expect((await imageBytes('smile'))?.bytes).toEqual(bytes.smile);
  });

  it('keeps the active Mascot, the other help settings and the Mascots that are not in the backup', async () => {
    const file = await backupOfBoth();
    const own: MascotPreset = { id: 'own', name: 'Own', rig: defaultMascotRig() };
    setMascots([own, supporter], 'own');
    changeHelpSettings({ historyLength: 7, mascot: false });
    const before = currentHelpSettings();

    await restore(file);

    expect(currentHelpSettings()).toEqual({ ...before, mascotPresets: { activeId: 'own', mascots: [own, supporter, reed, marsh] } });
  });

  it('fails when storage refuses the list, with the images written and the held backup still held', async () => {
    const file = await backupOfBoth();
    const held = backupName('aaaaaaaaaaaa', NOW);
    const folder = fakeBackupFolder([held]);
    folder.marks.held = held;
    const autoBackup = createAutoBackup({
      target: folder.target,
      build: async () => ({ wrote: false, skipped: 0 }),
      probe: probeAutoBackup,
      now: () => NOW,
      failures: { read: () => null, write: () => {} },
      unstored: { read: () => null, write: () => {} },
      onFirstFailure: () => {},
    });

    storage.full = true;
    await expect(autoBackup.restore(() => restore(file))).rejects.toThrow('quota');

    expect(folder.marks.held).toBe(held);
    expect(currentCustomMascots()).toEqual([]);
    expect(await listMascotImageIds()).toEqual(['body', 'hat', 'smile']);

    // The player frees some space and tries again.
    storage.full = false;
    await autoBackup.restore(() => restore(file));
    expect(folder.marks.held).toBeNull();
    expect(currentCustomMascots()).toEqual([reed, marsh]);
  });

  it('writes no list when no Mascot is to be written', async () => {
    const file = await backupOfBoth();
    await restore(file, { ticked: () => false });
    expect(storage.held.size).toBe(0);
    expect(await listMascotImageIds()).toEqual([]);
  });

  it('leaves the Mascots alone for a file from before the groups', async () => {
    setMascots([reed]);
    const index = await readBackupIndex(new Blob([JSON.stringify({
      formamorphBackup: 1, data: { worlds: [], saves: [], entities: [{ id: 'mara', name: 'Mara' }], dictionaries: [], avatars: [], statTemplates: [] },
    })]));

    const counts = await restore(index);

    expect(counts.entities.added).toBe(1);
    expect(counts.mascots).toEqual({ added: 0, overwritten: 0, skipped: 0 });
    expect(currentCustomMascots()).toEqual([reed]);
  });

  it('drops a Supporter Mascot, the Default, a row that is no Mascot and an image with no file from a changed file', async () => {
    const index = await readBackupIndex(new Blob([JSON.stringify({
      formamorphBackup: 1,
      data: {
        mascots: [supporter, { ...reed, id: DEFAULT_MASCOT_ID }, { id: 'x', name: 'No rig' }, reed],
        mascotImages: [{ id: 'body', type: 'image/webp' }, { id: 'smile', type: 'image/webp', file: 'AAAA' }],
      },
    })]));
    expect(index.data.mascots.map(({ id }) => id)).toEqual(['reed']);
    expect(index.data.mascotImages.map(({ id }) => id)).toEqual(['smile']);

    await restore(index);

    expect(currentCustomMascots()).toEqual([reed]);
    expect(await listMascotImageIds()).toEqual(['smile']);
  });
});
