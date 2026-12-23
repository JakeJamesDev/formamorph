import { describe, expect, it, vi } from 'vitest';
import { backupName } from '../../../electron/backupName.cjs';
import { fakeBackupFolder } from '@/test/fakeBackupFolder';
import { createAutoBackup, type BackupFailure, type UnstoredMarks } from './autoBackup';

const OWN = 'aaaaaaaaaaaa';
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 11, 20, 18, 0, 0);
const nameAt = (hours: number) => backupName(OWN, NOW + hours * HOUR);
/** The backups from before the wipe, oldest first. The newest is under a day old, so startup alone never backs up. */
const [older, newest] = [nameAt(-36), nameAt(-12)];
const denied = new Error('EPERM: operation not permitted, scandir');

/** One launch over a folder, with a library the test fills or breaks and a clock that fires the backup timer. */
function launch(folder: ReturnType<typeof fakeBackupFolder>, library: { content: boolean; skipped?: number; broken?: Error }, store: { failure: BackupFailure | null; unstored?: UnstoredMarks | null } = { failure: null }) {
  const clock = { now: NOW };
  const toast = vi.fn();
  let timer: { due: number; run: () => void } | null = null;
  const autoBackup = createAutoBackup({
    target: folder.target,
    build: async () => ({ wrote: library.content, skipped: library.skipped ?? 0 }),
    probe: async () => {
      if (library.broken) throw library.broken;
      return { hasContent: library.content, skipped: 0, wiped: !library.content };
    },
    now: () => clock.now,
    failures: { read: () => store.failure, write: (failure) => { store.failure = failure; } },
    unstored: { read: () => store.unstored ?? null, write: (unstored) => { store.unstored = unstored; } },
    onFirstFailure: toast,
    timers: {
      set: (run, ms) => (timer = { due: clock.now + ms, run }),
      clear: () => { timer = null; },
    },
  });
  /** The player changes the library, and two hours pass, which is time for one backup. Resolves with its name. */
  const play = async (keep: number) => {
    const before = folder.names();
    autoBackup.libraryWritten(keep);
    await pass(2 * HOUR);
    return folder.names().find((name) => !before.includes(name));
  };
  /** Time goes by, and the timers in it fire. */
  const pass = async (ms: number) => {
    const until = clock.now + ms;
    while (timer && timer.due <= until) {
      const { due, run } = timer as { due: number; run: () => void };
      timer = null;
      clock.now = Math.max(clock.now, due);
      run();
      await autoBackup.undisturbed(async () => {});
    }
    clock.now = until;
  };
  return { autoBackup, toast, store, play, pass };
}

describe('a startup check that failed', () => {
  it('on a folder it could not read holds the newest backup from before the wipe at the next pass', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const { autoBackup, toast, play } = launch(folder, library);
    folder.problem.read = denied;
    await autoBackup.start(2);
    expect(toast).toHaveBeenCalledExactlyOnceWith(denied);
    expect(autoBackup.getState()).toMatchObject({ startChecked: true, offer: null });

    delete folder.problem.read;
    library.content = true;
    for (let i = 0; i < 4; i += 1) expect(await play(2)).toBeDefined();
    expect(folder.marks.held).toBe(newest);
    expect(folder.names()).toContain(newest);
    // Rotation goes on around the hold: the count is two.
    expect(folder.names()).toHaveLength(3);
    expect(autoBackup.getState()).toMatchObject({ offer: null, failure: null });
    expect(toast).toHaveBeenCalledOnce();
  });

  it('deletes nothing while the hold cannot be stored, still backs up, and then holds the backup from before the wipe', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const { autoBackup, toast, play } = launch(folder, library);
    folder.problem.marks = denied;
    await autoBackup.start(1);
    library.content = true;
    const made = [await play(1), await play(1), await play(1)];
    expect(folder.names()).toEqual([older, newest, ...made]);
    expect(autoBackup.getState().failure).toMatchObject({ message: denied.message });
    expect(toast).toHaveBeenCalledOnce();

    delete folder.problem.marks;
    await play(1);
    expect(folder.marks.held).toBe(newest);
    expect(folder.names()).not.toContain(older);
    expect(autoBackup.getState().failure).toBeNull();
  });

  it('keeps a pending release from ending the hold it could not store', async () => {
    const folder = fakeBackupFolder([older, newest]);
    Object.assign(folder.marks, { held: older, partials: [newest], releaseDue: true });
    const library = { content: false };
    const { autoBackup, play, pass } = launch(folder, library);
    const { setMarks } = folder.target;
    // The hold cannot be stored until the next backup is written.
    let refuse = true;
    folder.target.setMarks = async (marks) => {
      if (refuse) throw denied;
      await setMarks(marks);
    };
    const { write } = folder.target;
    folder.target.write = async (...args) => {
      const kept = await write(...args);
      refuse = false;
      return kept;
    };
    await autoBackup.start(1);
    library.content = true;
    // The backup comes at 60 minutes, and the next retry of the check at 63.
    autoBackup.libraryWritten(1);
    await pass(61 * MIN);
    // The marks store works again by the end of that pass, which must not store the release.
    expect(refuse).toBe(false);
    expect(folder.marks).toMatchObject({ held: older, releaseDue: true });
    await play(1);
    expect(folder.marks).toMatchObject({ held: older, releaseDue: false });
  });

  it('on a folder that was missing for a moment holds the newest backup from before the wipe', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const { autoBackup, toast, play } = launch(folder, library);
    folder.problem.missing = true;
    await autoBackup.start(2);
    delete folder.problem.missing;
    library.content = true;
    for (let i = 0; i < 4; i += 1) await play(2);
    expect(folder.marks.held).toBe(newest);
    expect(folder.names()).toContain(newest);
    expect(toast).not.toHaveBeenCalled();
  });

  it('keeps the hold of an earlier launch while the folder is missing for a moment', async () => {
    const folder = fakeBackupFolder([older, newest]);
    folder.marks.held = older;
    folder.problem.missing = true;
    await launch(folder, { content: false }).autoBackup.start(2);
    expect(folder.marks.held).toBe(older);
  });

  it('leaves a new install with no hold, and with rotation and the failure streak as usual', async () => {
    const folder = fakeBackupFolder([]);
    const library = { content: false };
    const { autoBackup, toast, play } = launch(folder, library);
    await autoBackup.start(1);
    library.content = true;
    folder.problem.write = new Error('ENOSPC');
    await play(1);
    expect(toast).toHaveBeenCalledOnce();
    delete folder.problem.write;
    const first = await play(1);
    expect(folder.names()).toEqual([first]);
    expect(autoBackup.getState().failure).toBeNull();
    const second = await play(1);
    expect(folder.names()).toEqual([second]);
    expect(folder.marks.held).toBeNull();
  });

  it('holds the newest full backup before a partial one that was written while the hold could not be stored', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false, skipped: 0 };
    const { autoBackup, play } = launch(folder, library);
    folder.problem.marks = denied;
    await autoBackup.start(2);
    library.content = true;
    const full = await play(2);
    library.skipped = 1;
    await play(2);
    delete folder.problem.marks;
    for (let i = 0; i < 4; i += 1) await play(2);
    expect(folder.marks.held).toBe(full);
    expect(folder.names()).toContain(full);
  });

  it('gives the hold to the newest backup of all when the library is lost again', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const { autoBackup, play } = launch(folder, library);
    folder.problem.marks = denied;
    await autoBackup.start(2);
    library.content = true;
    const made = await play(2);
    delete folder.problem.marks;
    library.content = false;
    await play(2);
    expect(folder.marks.held).toBe(made);
  });

  it('on a library it could not read deletes nothing until a later check succeeds', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library: { content: boolean; broken?: Error } = { content: true, broken: new Error('Connection lost') };
    const { autoBackup, toast, play } = launch(folder, library);
    await autoBackup.start(1);
    expect(autoBackup.getState()).toMatchObject({ startChecked: true, folder: 'C:\\Backups' });
    const made = [await play(1), await play(1)];
    expect(folder.names()).toEqual([older, newest, ...made]);
    expect(toast).toHaveBeenCalledOnce();

    delete library.broken;
    const next = await play(1);
    expect(folder.names()).toEqual([newest, ...made, next]);
    expect(folder.marks.held).toBeNull();
    expect(autoBackup.getState().failure).toBeNull();
  });

  it('reports the unreadable rows of a backup made while the check still fails, and deletes nothing', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const { autoBackup, play } = launch(folder, { content: true, skipped: 2, broken: new Error('Connection lost') });
    await autoBackup.start(1);
    const made = await play(1);
    expect(folder.names()).toEqual([older, newest, made]);
    expect(autoBackup.getState().failure).toMatchObject({ skipped: 2 });
  });

  it.each([
    ['a folder it could not read', (folder: ReturnType<typeof fakeBackupFolder>) => { folder.problem.read = denied; }],
    ['a hold it could not store', (folder: ReturnType<typeof fakeBackupFolder>) => { folder.problem.marks = denied; }],
  ])('on %s is tried again in a minute, with no library write and with Off too', async (_label, fail) => {
    const folder = fakeBackupFolder([older, newest]);
    const { autoBackup, pass } = launch(folder, { content: false });
    fail(folder);
    await autoBackup.start(0);
    folder.problem = Object.assign(folder.problem, { read: undefined, marks: undefined });
    await pass(MIN - 1);
    expect(folder.marks.held).toBeNull();
    await pass(1);
    expect(folder.marks.held).toBe(newest);
  });

  it('waits longer after each retry that fails, reports it once, and stops when one works', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library: { content: boolean; broken?: Error } = { content: true, broken: new Error('Connection lost') };
    const { autoBackup, toast, pass } = launch(folder, library);
    let looks = 0;
    Object.defineProperty(library, 'broken', { get: () => { looks += 1; return failing ? new Error('Connection lost') : undefined; } });
    let failing = true;
    await autoBackup.start(2);
    const afterStart = looks;
    await pass(15 * MIN);
    // At 1, 3, 7 and 15 minutes. Each failing look reads the getter twice.
    expect((looks - afterStart) / 2).toBe(4);
    failing = false;
    await pass(16 * MIN);
    const settled = looks;
    await pass(24 * HOUR);
    expect(looks).toBe(settled);
    expect(toast).toHaveBeenCalledOnce();
  });

  it('holds the backup from before the wipe in the next launch when the app closed first', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const first = launch(folder, library);
    folder.problem.marks = denied;
    await first.autoBackup.start(2);
    library.content = true;
    const made = await first.play(2);
    expect(made).toBeDefined();

    delete folder.problem.marks;
    const second = launch(folder, library, first.store);
    await second.autoBackup.start(2);
    expect(folder.marks.held).toBe(newest);
    expect(first.store.unstored).toBeNull();
  });

  it('is tried again when the player turns backups on, however fresh the last backup is', async () => {
    const folder = fakeBackupFolder([older, newest]);
    const library = { content: false };
    const { autoBackup, toast } = launch(folder, library);
    folder.problem.read = denied;
    await autoBackup.start(0);
    expect(toast).not.toHaveBeenCalled();
    delete folder.problem.read;
    library.content = true;
    await autoBackup.settingsClosed(0, 2);
    expect(folder.names()).toEqual([older, newest]);
    expect(folder.marks.held).toBe(newest);
  });
});

describe('a temp file that cannot be deleted', () => {
  it('still gives the offer and the hold, and is not reported', async () => {
    const folder = fakeBackupFolder([older, newest]);
    folder.problem.temps = new Error('EBUSY: resource busy or locked, unlink');
    const { autoBackup, toast } = launch(folder, { content: false });
    await autoBackup.start(2);
    expect(autoBackup.getState()).toMatchObject({ offer: { name: newest }, failure: null });
    expect(folder.marks.held).toBe(newest);
    expect(toast).not.toHaveBeenCalled();
  });
});

describe('a restore before the hold could be stored', () => {
  it.each([
    ['holds the last full backup when the newest one is partial', [newest], { held: older, releaseDue: true }],
    ['holds nothing when the newest one is full', [], { held: null, releaseDue: false }],
  ])('%s', async (_label, partials, marks) => {
    const folder = fakeBackupFolder([older, newest]);
    folder.marks.partials = partials;
    folder.problem.marks = denied;
    const { autoBackup, store } = launch(folder, { content: false });
    await autoBackup.start(2);
    delete folder.problem.marks;
    await autoBackup.restore(async () => {});
    expect(folder.marks).toMatchObject(marks);
    // The next launch must not take the hold again.
    expect(store.unstored).toBeNull();
  });
});

describe('a count lowered before the startup check', () => {
  const full = [nameAt(-60), older, newest];

  it('deletes nothing when the library cannot be read', async () => {
    const folder = fakeBackupFolder(full);
    const { autoBackup, toast } = launch(folder, { content: true, broken: new Error('Connection lost') });
    await autoBackup.settingsClosed(3, 1);
    expect(folder.names()).toEqual(full);
    expect(toast).toHaveBeenCalledOnce();
  });

  it('deletes nothing when the library is empty and the hold cannot be stored', async () => {
    const folder = fakeBackupFolder(full);
    folder.problem.marks = denied;
    await launch(folder, { content: false }).autoBackup.settingsClosed(3, 1);
    expect(folder.names()).toEqual(full);
  });

  it('holds the newest backup of an empty library first, and counts the rest', async () => {
    const folder = fakeBackupFolder(full);
    await launch(folder, { content: false }).autoBackup.settingsClosed(3, 1);
    expect(folder.marks.held).toBe(newest);
    expect(folder.names()).toEqual([older, newest]);
  });
});
