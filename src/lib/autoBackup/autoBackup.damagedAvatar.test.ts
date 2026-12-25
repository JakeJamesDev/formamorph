// The auto backup over the real build and the real library check. Must load before anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backupName } from '../../../electron/backupName.cjs';
import { STORE_TARGETS } from '@/lib/backupRestore';
import { probeAutoBackup, writeAutoBackup } from '@/lib/backupWrite';
import { transactionDone } from '@/lib/idb';
import { fakeBackupFolder } from '@/test/fakeBackupFolder';
import { loseFile } from '@/test/loseFile';
import { createAutoBackup, type BackupFailure } from './autoBackup';

const OWN = 'aaaaaaaaaaaa';
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 18, 0, 0);
const earlier = backupName(OWN, NOW - 3 * DAY);
const written = backupName(OWN, NOW);

/** The damaged Avatars' file lengths: more than one chunk of the build's reads. */
const CUT = [2_000_003, 2_000_004];

async function seed(category: 'entities' | 'avatars', records: { id: string; [key: string]: unknown }[]) {
  const target = STORE_TARGETS[category];
  const db = await target.open();
  const clear = db.transaction([target.store], 'readwrite');
  clear.objectStore(target.store).clear();
  await transactionDone(clear);
  await target.write(db, records);
  db.close();
}
const damaged = CUT.map((size) => ({ id: `cut${size}`, data: { type: 'model/vrm', blob: new Blob([new Uint8Array(size)]) } }));

function launch(names: string[]) {
  const folder = fakeBackupFolder(names);
  const write = vi.spyOn(folder.target, 'write');
  const clock = { now: NOW };
  const toast = vi.fn();
  let failure: BackupFailure | null = null;
  const stamps: string[] = [];
  const autoBackup = createAutoBackup({
    target: folder.target,
    build: (exportedAt, sink, leaveOut) => {
      stamps.push(exportedAt);
      // Each build takes time, which must not move the backup's name.
      clock.now += 60_000;
      return writeAutoBackup(exportedAt, sink, leaveOut);
    },
    probe: probeAutoBackup,
    now: () => clock.now,
    failures: { read: () => failure, write: (next) => { failure = next; } },
    unstored: { read: () => null, write: () => {} },
    onFirstFailure: toast,
  });
  return { folder, autoBackup, toast, stamps, writtenNames: () => write.mock.calls.map(([name]) => name) };
}

let readAgain = () => {};
beforeEach(async () => {
  await seed('entities', []);
  await seed('avatars', damaged);
  readAgain = loseFile(CUT, 1);
});
afterEach(() => { readAgain(); });

describe('an auto backup of a library with Avatars that stop reading partway', () => {
  it('is written under one name, is partial, and holds the newest full backup', async () => {
    await seed('entities', [{ id: 'e1' }]);
    const { folder, autoBackup, toast, stamps, writtenNames } = launch([earlier]);
    await autoBackup.start(1);

    expect(folder.names()).toEqual([earlier, written]);
    expect(folder.marks).toEqual({ held: earlier, partials: [written], releaseDue: false });
    expect(autoBackup.getState().failure).toMatchObject({ skipped: 2 });
    expect(toast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ count: 2 }));
    // One build for each damaged Avatar, and the one that goes past both.
    expect(writtenNames()).toEqual([written, written, written]);
    expect(new Set(stamps)).toEqual(new Set([new Date(NOW).toISOString()]));
  });

  it('is not tried again after a write error', async () => {
    await seed('entities', [{ id: 'e1' }]);
    const { folder, autoBackup, writtenNames } = launch([earlier]);
    folder.problem.write = new Error('ENOSPC: no space left on device, write');
    await autoBackup.start(1);

    expect(writtenNames()).toEqual([written]);
    expect(folder.names()).toEqual([earlier]);
    expect(autoBackup.getState().failure).toMatchObject({ message: 'ENOSPC: no space left on device, write' });
  });

  it('gives the restore offer and the hold at launch when nothing else is left, as unreadable rows do', async () => {
    const { folder, autoBackup, writtenNames } = launch([earlier]);
    await autoBackup.start(2);

    expect(autoBackup.getState()).toMatchObject({ offer: { name: earlier }, held: earlier, failure: { skipped: 2 } });
    expect(folder.marks.held).toBe(earlier);
    expect(writtenNames()).toEqual([]);
  });

  it('holds and writes nothing when a later backup finds nothing else left', async () => {
    await seed('entities', [{ id: 'e1' }]);
    const { folder, autoBackup } = launch([earlier]);
    // The rest of the library goes after the launch looked at it.
    const list = folder.target.list;
    folder.target.list = async () => {
      await seed('entities', []);
      return list();
    };
    await autoBackup.start(2);

    expect(folder.names()).toEqual([earlier]);
    expect(folder.marks).toEqual({ held: earlier, partials: [], releaseDue: false });
    expect(autoBackup.getState()).toMatchObject({ offer: null, failure: { skipped: 2 } });
  });
});
