import { describe, expect, it, vi } from 'vitest';
import { backupName } from '../../../electron/backupName.cjs';
import { fakeBackupFolder as fakeFolder } from '@/test/fakeBackupFolder';
import { waitSoon } from '@/test/waitSoon';
import { DeleteFailure, createAutoBackup, type BackupFailure, type UnstoredMarks } from './autoBackup';

const OWN = 'aaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbb';
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 20, 18, 0, 0);

/** A name `days` before now. */
const daysAgo = (days: number, installId = OWN) => backupName(installId, NOW - days * DAY);

/** One launch over `folder`. `store` outlives it, as browser storage does. `skipped` is how many rows each backup leaves out. */
function launch(folder: ReturnType<typeof fakeFolder>, {
  hasData = true,
  skipped = 0,
  probe = async () => ({ hasContent: hasData, skipped: hasData ? 0 : skipped, wiped: !hasData }),
  store = { failure: null } as { failure: BackupFailure | null; unstored?: UnstoredMarks | null },
  clock = { now: NOW },
  build = async () => ({ wrote: hasData, skipped }),
} = {}) {
  const toast = vi.fn();
  const autoBackup = createAutoBackup({
    target: folder.target,
    build,
    probe,
    now: () => clock.now,
    failures: { read: () => store.failure, write: (failure) => { store.failure = failure; } },
    unstored: { read: () => store.unstored ?? null, write: (unstored) => { store.unstored = unstored; } },
    onFirstFailure: toast,
  });
  return { autoBackup, toast, store, clock };
}

const written = backupName(OWN, NOW);

describe('the startup backup', () => {
  it('runs when this install has no backup', async () => {
    const folder = fakeFolder([]);
    const { autoBackup } = launch(folder);
    await autoBackup.start(2);
    expect(folder.names()).toEqual([written]);
    expect(autoBackup.getState().backups).toMatchObject([{ name: written, time: NOW }]);
  });

  it.each([
    ['at 24 hours', DAY, false],
    ['past 24 hours', DAY + 1000, true],
  ])('judges the newest backup %s old', async (_label, age, runs) => {
    const newest = backupName(OWN, NOW - age);
    const folder = fakeFolder([daysAgo(5), newest]);
    await launch(folder).autoBackup.start(7);
    expect(folder.names().includes(written)).toBe(runs);
  });

  it('runs once per launch', async () => {
    const folder = fakeFolder([]);
    const { autoBackup, clock } = launch(folder);
    await autoBackup.start(7);
    clock.now += 2 * DAY;
    await autoBackup.start(7);
    expect(folder.names()).toEqual([written]);
  });

  it('ignores how fresh another install’s backup is', async () => {
    const other = backupName(OTHER, NOW - HOUR);
    const folder = fakeFolder([other]);
    await launch(folder).autoBackup.start(2);
    expect(folder.names()).toEqual([written, other]);
  });

  it('is not held off by a backup from a clock that ran ahead, and keeps what it writes', async () => {
    const ahead = [daysAgo(-30), daysAgo(-31)];
    const folder = fakeFolder(ahead);
    await launch(folder).autoBackup.start(2);
    expect(folder.names()).toEqual([written, ahead[1]].sort());
  });

  it('writes and deletes nothing when there is nothing to back up', async () => {
    const old = [daysAgo(4), daysAgo(3), daysAgo(2)];
    const folder = fakeFolder(old);
    const { autoBackup, toast } = launch(folder, { hasData: false });
    await autoBackup.start(1);
    expect(folder.names()).toEqual(old);
    expect(toast).not.toHaveBeenCalled();
  });

  it('deletes what an unfinished write left', async () => {
    const folder = fakeFolder([daysAgo(0.5)]);
    folder.temps.add('half');
    await launch(folder).autoBackup.start(2);
    expect(folder.temps.size).toBe(0);
  });

  it('makes and deletes no backup when Off, and still reads the folder', async () => {
    const old = [daysAgo(4), daysAgo(3), daysAgo(2)];
    const folder = fakeFolder(old);
    const { autoBackup } = launch(folder);
    await autoBackup.start(0);
    expect(folder.names()).toEqual(old);
    expect(autoBackup.getState()).toMatchObject({ folder: 'C:\\Backups', failure: null });
    expect(autoBackup.getState().backups).toHaveLength(3);
  });
});

describe('a backup the app died in', () => {
  const MIN = 60 * 1000;
  /** Launch at `time` with a backup that never settles, as when the window's process dies while it runs. */
  const dieAt = async (time: number, folder: ReturnType<typeof fakeFolder>, store: { failure: BackupFailure | null }) => {
    const build = vi.fn(() => new Promise<never>(() => {}));
    void launch(folder, { store, clock: { now: time }, build }).autoBackup.start(2);
    await waitSoon(() => expect(build).toHaveBeenCalledOnce());
  };

  it('is not started again by the reload, which shows what happened', async () => {
    const folder = fakeFolder([]);
    const store = { failure: null as BackupFailure | null };
    await dieAt(NOW, folder, store);
    const reload = launch(folder, { store, clock: { now: NOW + MIN } });
    await reload.autoBackup.start(2);
    expect(folder.names()).toEqual([]);
    expect(reload.autoBackup.getState().failure).toMatchObject({ at: NOW, interrupted: 1 });
    expect(reload.toast).not.toHaveBeenCalled();
  });

  it.each([['one that ends', true], ['one with nothing to write', false]])('leaves no failure behind %s', async (_label, wrote) => {
    const store = { failure: null as BackupFailure | null };
    const stored: (BackupFailure | null)[] = [];
    const build = async () => {
      stored.push(store.failure);
      return { wrote, skipped: 0 };
    };
    await launch(fakeFolder([]), { store, build }).autoBackup.start(2);
    expect(stored).toMatchObject([{ at: NOW, interrupted: 1 }]);
    expect(store.failure).toBeNull();
  });

  it('is made by the first launch after the hour, which clears the failure', async () => {
    const folder = fakeFolder([]);
    const store = { failure: null as BackupFailure | null };
    await dieAt(NOW, folder, store);
    await launch(folder, { store, clock: { now: NOW + HOUR } }).autoBackup.start(2);
    expect(folder.names()).toEqual([backupName(OWN, NOW + HOUR)]);
    expect(store.failure).toBeNull();
  });

  it('waits twice as long after a second death in a row', async () => {
    const folder = fakeFolder([]);
    const store = { failure: null as BackupFailure | null };
    await dieAt(NOW, folder, store);
    await dieAt(NOW + HOUR, folder, store);
    expect(store.failure).toMatchObject({ at: NOW + HOUR, interrupted: 2 });
    await launch(folder, { store, clock: { now: NOW + 3 * HOUR - MIN } }).autoBackup.start(2);
    expect(folder.names()).toEqual([]);
    await launch(folder, { store, clock: { now: NOW + 3 * HOUR } }).autoBackup.start(2);
    expect(folder.names()).toEqual([backupName(OWN, NOW + 3 * HOUR)]);
  });

  it('leaves the next real failure to be the first the player hears of', async () => {
    const folder = fakeFolder([]);
    const store = { failure: null as BackupFailure | null };
    await dieAt(NOW, folder, store);
    folder.problem.write = new Error('ENOSPC');
    const next = launch(folder, { store, clock: { now: NOW + HOUR } });
    await next.autoBackup.start(2);
    expect(next.toast).toHaveBeenCalledExactlyOnceWith(folder.problem.write);
    expect(store.failure).toEqual({ at: NOW + HOUR, message: 'ENOSPC' });
  });
});

describe('rotation', () => {
  it('deletes the oldest backup beyond the count', async () => {
    const folder = fakeFolder([daysAgo(3), daysAgo(2)]);
    await launch(folder).autoBackup.start(2);
    expect(folder.names()).toEqual([daysAgo(2), written]);
  });

  it('deletes one backup at most, however far past the count the folder is', async () => {
    const week = [7, 6, 5, 4, 3, 2].map((days) => daysAgo(days));
    const folder = fakeFolder(week);
    await launch(folder).autoBackup.start(2);
    expect(folder.names()).toEqual([...week.slice(1), written]);
  });

  it('never counts or deletes another install’s backups', async () => {
    const others = [9, 8, 7].map((days) => daysAgo(days, OTHER));
    const folder = fakeFolder([...others, daysAgo(2)]);
    await launch(folder).autoBackup.start(2);
    expect(folder.names()).toEqual([daysAgo(2), written, ...others].sort());
  });

  it('deletes nothing when the write fails', async () => {
    const old = [daysAgo(4), daysAgo(3), daysAgo(2)];
    const folder = fakeFolder(old);
    folder.problem.write = new Error('ENOSPC: no space left on device, write');
    await launch(folder).autoBackup.start(1);
    expect(folder.names()).toEqual(old);
  });
});

describe('the count left in Settings', () => {
  const week = [6, 5, 4, 3, 2, 1, 0.5].map((days) => daysAgo(days));

  it('trims everything past a lowered count', async () => {
    const others = [daysAgo(9, OTHER)];
    const folder = fakeFolder([...week, ...others]);
    await launch(folder).autoBackup.settingsClosed(7, 2);
    expect(folder.names()).toEqual([...week.slice(-2), ...others].sort());
  });

  it.each([
    ['an untouched count, as after a wipe put it back to its default', 2, 2],
    ['a raised count', 2, 5],
    ['Off', 7, 0],
  ])('deletes nothing for %s', async (_label, opened, kept) => {
    const folder = fakeFolder(week);
    await launch(folder).autoBackup.settingsClosed(opened, kept);
    expect(folder.names()).toEqual([...week].sort());
  });

  it('backs up when Off is turned on and the last backup is old', async () => {
    const folder = fakeFolder([daysAgo(3)]);
    const { autoBackup } = launch(folder);
    await autoBackup.start(0);
    await autoBackup.settingsClosed(0, 2);
    expect(folder.names()).toEqual([daysAgo(3), written]);
  });

  it('leaves a count turned on early to the startup pass, which waits for the bundled worlds', async () => {
    const folder = fakeFolder([]);
    const { autoBackup } = launch(folder);
    await autoBackup.settingsClosed(0, 2);
    expect(folder.names()).toEqual([]);
    await autoBackup.start(2);
    expect(folder.names()).toEqual([written]);
  });

  it('waits for the backup under way', async () => {
    const folder = fakeFolder([daysAgo(3), daysAgo(2)]);
    const { autoBackup } = launch(folder);
    await Promise.all([autoBackup.start(7), autoBackup.settingsClosed(7, 1)]);
    expect(folder.names()).toEqual([written]);
  });
});

describe('the hold', () => {
  const [a, b, c] = [4, 3, 2].map((days) => daysAgo(days));

  it('keeps the newest backup out of rotation when the app starts with nothing to write', async () => {
    const folder = fakeFolder([a, b, c]);
    await launch(folder, { hasData: false }).autoBackup.start(1);
    expect(folder.marks.held).toBe(c);

    // A later launch finds the library back, and the count trimmed to one.
    const back = launch(folder);
    await back.autoBackup.start(1);
    await back.autoBackup.settingsClosed(7, 1);
    expect(folder.names()).toEqual([c, written]);
  });

  it('holds even when the count is Off', async () => {
    const folder = fakeFolder([a, b]);
    await launch(folder, { hasData: false }).autoBackup.start(0);
    expect(folder.marks.held).toBe(b);
  });

  it('holds when a later pass finds nothing to write', async () => {
    const folder = fakeFolder([a, daysAgo(2)]);
    const { autoBackup } = launch(folder, { hasData: false, probe: async () => ({ hasContent: true, skipped: 0, wiped: false }) });
    await autoBackup.start(2);
    expect(folder.marks.held).toBe(daysAgo(2));
  });

  it('takes the newest backup over one that a fast clock dated in the future', async () => {
    const folder = fakeFolder([a, c, daysAgo(-30)]);
    await launch(folder, { hasData: false }).autoBackup.start(2);
    expect(folder.marks.held).toBe(c);
  });

  it('takes a full backup dated in the future over a partial one', async () => {
    const ahead = daysAgo(-30);
    const folder = fakeFolder([a, ahead]);
    folder.marks.partials = [a];
    await launch(folder, { hasData: false }).autoBackup.start(2);
    expect(folder.marks.held).toBe(ahead);
  });

  it('holds nothing when this install has no backup', async () => {
    const folder = fakeFolder([daysAgo(3, OTHER)]);
    await launch(folder, { hasData: false }).autoBackup.start(2);
    expect(folder.marks.held).toBeNull();
  });

  it('is replaced by the next hold', async () => {
    const folder = fakeFolder([a, b]);
    folder.marks.held = a;
    await launch(folder, { hasData: false }).autoBackup.start(2);
    expect(folder.marks.held).toBe(b);
  });

  it('is never read as empty when the store fails', async () => {
    const folder = fakeFolder([a, b]);
    const { autoBackup, toast } = launch(folder, { probe: async () => { throw new Error('Connection lost'); } });
    await autoBackup.start(2);
    expect(folder.marks.held).toBeNull();
    expect(toast).toHaveBeenCalledOnce();
  });

  it('ends when a restore completes, so the file rotates again', async () => {
    const folder = fakeFolder([a, b, c]);
    folder.marks.held = a;
    const { autoBackup } = launch(folder);
    await autoBackup.settingsClosed(7, 1);
    expect(folder.names()).toEqual([a, c]);

    await autoBackup.restore(async () => {});
    expect(folder.marks.held).toBeNull();
    expect(autoBackup.getState().held).toBeNull();
    // The page reloads after a restore.
    await launch(folder).autoBackup.settingsClosed(7, 1);
    expect(folder.names()).toEqual([c]);
  });

  it('ends at once when a library that was wiped is restored', async () => {
    const folder = fakeFolder([a, b]);
    const { autoBackup } = launch(folder, { hasData: false });
    await autoBackup.start(2);
    expect(folder.marks.held).toBe(b);
    await autoBackup.restore(async () => {});
    expect(folder.marks).toMatchObject({ held: null, releaseDue: false });
  });

  it('ignores a held name whose file is gone', async () => {
    const folder = fakeFolder([a, b]);
    folder.marks.held = 'gone';
    await launch(folder).autoBackup.settingsClosed(7, 1);
    expect(folder.names()).toEqual([b]);
  });
});

describe('a backup that skipped unreadable rows', () => {
  it('is written, holds the newest earlier backup, and is reported with its count', async () => {
    const earlier = daysAgo(3);
    const folder = fakeFolder([earlier]);
    const { autoBackup, toast } = launch(folder, { skipped: 3 });
    await autoBackup.start(1);
    expect(folder.names()).toEqual([earlier, written].sort());
    expect(folder.marks).toEqual({ held: earlier, partials: [written], releaseDue: false });
    expect(toast).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ count: 3 }));
    expect(autoBackup.getState().failure).toEqual({ at: NOW, message: '3 rows could not be backed up', skipped: 3 });
  });

  it('holds nothing when no earlier backup exists, and is still reported', async () => {
    const folder = fakeFolder([]);
    const { autoBackup } = launch(folder, { skipped: 1 });
    await autoBackup.start(2);
    expect(folder.names()).toEqual([written]);
    expect(folder.marks.held).toBeNull();
    expect(autoBackup.getState().failure).toMatchObject({ skipped: 1 });
  });

  it('keeps the last full backup through a run of partial backups at a count of one', async () => {
    const full = daysAgo(5);
    const folder = fakeFolder([full]);
    const store = { failure: null as BackupFailure | null };
    const clock = { now: NOW };
    const firstName = backupName(OWN, NOW);
    await launch(folder, { skipped: 2, store, clock }).autoBackup.start(1);

    clock.now = NOW + 2 * DAY;
    await launch(folder, { skipped: 2, store, clock }).autoBackup.start(1);
    clock.now = NOW + 4 * DAY;
    await launch(folder, { skipped: 2, store, clock }).autoBackup.start(1);

    expect(folder.names()).toEqual([full, backupName(OWN, NOW + 4 * DAY)].sort());
    expect(folder.names()).not.toContain(firstName);
    expect(folder.marks.held).toBe(full);
  });

  it('deletes nothing when the marks cannot be stored, and reports a failure', async () => {
    const folder = fakeFolder([daysAgo(4), daysAgo(3)]);
    const disk = new Error('EPERM: operation not permitted, open marks');
    folder.problem.marks = disk;
    const { autoBackup } = launch(folder, { skipped: 1 });
    await autoBackup.start(1);
    expect(folder.names()).toEqual([daysAgo(4), daysAgo(3), written].sort());
    expect(autoBackup.getState().failure).toEqual({ at: NOW, message: disk.message });
  });

  it('reports a library of only unreadable rows, at startup and on a later pass, and holds the newest backup', async () => {
    const folder = fakeFolder([daysAgo(3)]);
    const startup = launch(folder, { hasData: false, skipped: 4 });
    await startup.autoBackup.start(2);
    expect(folder.marks.held).toBe(daysAgo(3));
    expect(startup.autoBackup.getState().failure).toMatchObject({ skipped: 4 });

    const later = launch(fakeFolder([daysAgo(3)]), { hasData: false, skipped: 4, probe: async () => ({ hasContent: true, skipped: 0, wiped: false }) });
    await later.autoBackup.start(2);
    expect(later.autoBackup.getState().failure).toMatchObject({ skipped: 4 });
  });

  it('reports the skipped count over a delete that failed in the same pass', async () => {
    const folder = fakeFolder([daysAgo(5), daysAgo(4), daysAgo(3)]);
    folder.problem.remove = new Error('EPERM: operation not permitted, unlink');
    const { autoBackup } = launch(folder, { skipped: 2 });
    await autoBackup.start(1);
    expect(autoBackup.getState().failure).toMatchObject({ skipped: 2 });
    expect(autoBackup.getState().failure?.deleting).toBeUndefined();
  });

  it('never takes the hold from another backup in the empty case', async () => {
    const [full, partial] = [daysAgo(4), daysAgo(3)];
    const folder = fakeFolder([full, partial]);
    Object.assign(folder.marks, { held: full, partials: [partial] });
    await launch(folder, { hasData: false }).autoBackup.start(2);
    expect(folder.marks.held).toBe(full);
  });

  it.each([
    ['the newest full backup, not the partial ones after it', [daysAgo(5), daysAgo(4)], daysAgo(4)],
    ['the newest partial one when no full backup exists', [], daysAgo(2)],
  ])('with no hold, holds %s', async (_label, fulls, held) => {
    const partials = [daysAgo(3), daysAgo(2)];
    for (const library of [{ skipped: 1 }, { hasData: false }]) {
      const folder = fakeFolder([...fulls, ...partials]);
      folder.marks.partials = partials;
      await launch(folder, library).autoBackup.start(7);
      expect(folder.marks.held).toBe(held);
    }
  });

  it('gives a hold it took with no full backup to the first full one', async () => {
    const [held, full, partial] = [daysAgo(6), daysAgo(4), daysAgo(2)];
    const folder = fakeFolder([held, full, partial]);
    Object.assign(folder.marks, { held, partials: [held, partial] });
    await launch(folder, { skipped: 1 }).autoBackup.start(7);
    expect(folder.marks.held).toBe(full);
  });

  it('keeps a full hold over a newer backup that marks from before the list do not call partial', async () => {
    const [full, unlisted, partial] = [daysAgo(6), daysAgo(4), daysAgo(2)];
    const folder = fakeFolder([full, unlisted, partial]);
    Object.assign(folder.marks, { held: full, partials: [partial] });
    await launch(folder, { skipped: 1 }).autoBackup.start(7);
    expect(folder.marks.held).toBe(full);
  });

  it('is never held as a full one when its own marks could not be stored', async () => {
    const full = daysAgo(5);
    const folder = fakeFolder([full]);
    const { autoBackup, clock } = launch(folder, { skipped: 1 });
    folder.problem.marks = new Error('EPERM');
    await autoBackup.start(1);
    delete folder.problem.marks;
    clock.now += 2 * DAY;
    // Off turned back on runs the 24-hour check in the same launch.
    await autoBackup.settingsClosed(0, 1);
    expect(folder.marks.held).toBe(full);
    expect(folder.names()).toContain(full);
  });

  it('does not outlive the last full backup when the count is lowered before the hold could be stored', async () => {
    const full = daysAgo(5);
    const folder = fakeFolder([full]);
    const { autoBackup } = launch(folder, { skipped: 1 });
    folder.problem.marks = new Error('EPERM');
    await autoBackup.start(2);
    await autoBackup.settingsClosed(2, 1);
    expect(folder.names()).toEqual([full, written]);
    expect(folder.marks.held).toBeNull();

    delete folder.problem.marks;
    await autoBackup.settingsClosed(2, 1);
    expect(folder.names()).toEqual([full, written]);
    expect(folder.marks.held).toBe(full);
  });

  it('is known as partial in the next launch when its mark could not be stored, until the marks file has it', async () => {
    const full = daysAgo(5);
    const folder = fakeFolder([full]);
    folder.problem.marks = new Error('EPERM');
    const { store } = launch(folder);
    await launch(folder, { skipped: 1, store }).autoBackup.start(1);
    expect(folder.marks.partials).toEqual([]);

    delete folder.problem.marks;
    await launch(folder, { hasData: false, store }).autoBackup.start(1);
    expect(folder.marks).toMatchObject({ held: full, partials: [written] });
    expect(store.unstored).toBeNull();
  });

  it('gets its mark into the marks file at the next launch, even when no backup is due', async () => {
    const folder = fakeFolder([]);
    folder.problem.marks = new Error('EPERM');
    const { store } = launch(folder);
    await launch(folder, { skipped: 1, store }).autoBackup.start(1);
    delete folder.problem.marks;
    await launch(folder, { store }).autoBackup.start(1);
    expect(folder.names()).toEqual([written]);
    expect(folder.marks.partials).toEqual([written]);
    expect(store.unstored).toBeNull();
  });

  it('is known as partial after a launch that ended before the hold was stored', async () => {
    const full = daysAgo(5);
    const folder = fakeFolder([full]);
    const { write } = folder.target;
    folder.target.write = async (name, fill) => {
      const kept = await write(name, fill);
      folder.problem.read = new Error('The app closed');
      return kept;
    };
    await launch(folder, { skipped: 1 }).autoBackup.start(1);
    expect(folder.marks).toEqual({ held: null, partials: [written], releaseDue: false });

    Object.assign(folder.target, { write });
    delete folder.problem.read;
    await launch(folder, { skipped: 1, clock: { now: NOW + 2 * DAY } }).autoBackup.start(1);
    expect(folder.marks.held).toBe(full);
    expect(folder.names()).toContain(full);
  });

  it('forgets a partial backup once its file is gone', async () => {
    const folder = fakeFolder([daysAgo(3)]);
    folder.marks.partials = [daysAgo(9), daysAgo(3)];
    await launch(folder, { skipped: 1 }).autoBackup.start(7);
    expect(folder.marks.partials).toEqual([daysAgo(3), written]);
  });
});

describe('a restore while the newest backup is partial', () => {
  const full = daysAgo(5);
  const COUNT = 2;

  /** Launches over one folder, two days apart, as the page reloads after a restore. */
  const player = () => {
    const folder = fakeFolder([full]);
    const store = { failure: null as BackupFailure | null };
    let day = 0;
    const next = async (skipped: number) => {
      const clock = { now: NOW + day * DAY };
      day += 2;
      const { autoBackup } = launch(folder, { skipped, store, clock });
      await autoBackup.start(COUNT);
      return { autoBackup, name: backupName(OWN, clock.now) };
    };
    return { folder, next };
  };

  it('keeps the full backup through later partial ones, two past the count', async () => {
    const { folder, next } = player();
    const { autoBackup } = await next(1);
    await autoBackup.restore(async () => {});
    for (let i = 0; i < COUNT + 2; i += 1) await next(1);
    expect(folder.names()).toContain(full);
    expect(folder.names()).toHaveLength(COUNT + 1);
  });

  it('ends the hold at the next backup that skips no rows, and the full backup then rotates', async () => {
    const { folder, next } = player();
    const { autoBackup, name: first } = await next(1);
    await autoBackup.restore(async () => {});
    const { name: second } = await next(1);
    expect(folder.names()).toEqual([full, first, second].sort());

    const { name: clean } = await next(0);
    expect(folder.names()).toEqual([first, second, clean].sort());
    expect(folder.marks.held).toBeNull();
    const { name: last } = await next(0);
    expect(folder.names()).toEqual([second, clean, last].sort());
  });

  it('keeps the hold past a clean backup when the library is lost again after the restore', async () => {
    const { folder, next } = player();
    const { autoBackup } = await next(1);
    await autoBackup.restore(async () => {});
    await launch(folder, { hasData: false }).autoBackup.start(COUNT);
    await next(0);
    expect(folder.marks.held).toBe(full);
  });

  it('lets go once: a later hold needs its own restore', async () => {
    const { folder, next } = player();
    const { autoBackup } = await next(1);
    await autoBackup.restore(async () => {});
    const { name: clean } = await next(0);
    await next(1);
    await next(0);
    expect(folder.marks.held).toBe(clean);
  });

  it.each([
    ['behind a full one from a clock that ran ahead', [daysAgo(1), daysAgo(-30)], daysAgo(1)],
    ['that a clock running ahead wrote', [daysAgo(1), daysAgo(-30)], daysAgo(-30)],
  ])('counts a partial backup %s as the newest', async (_label, later, partial) => {
    const folder = fakeFolder([full, ...later]);
    Object.assign(folder.marks, { held: full, partials: [partial] });
    await launch(folder).autoBackup.restore(async () => {});
    expect(folder.marks).toMatchObject({ held: full, releaseDue: true });
  });

  it('deletes nothing when the end of the hold cannot be stored', async () => {
    const [partial, newer] = [daysAgo(4), daysAgo(3)];
    const folder = fakeFolder([full, partial, newer]);
    Object.assign(folder.marks, { held: full, partials: [partial, newer], releaseDue: true });
    folder.problem.marks = new Error('EPERM');
    await launch(folder).autoBackup.start(1);
    expect(folder.names()).toEqual([full, partial, newer, written].sort());
  });
});

describe('a failure', () => {
  const denied = new Error("EPERM: operation not permitted, mkdir 'C:\\Backups'");

  it('toasts once for a streak that starts before any success, across restarts', async () => {
    const folder = fakeFolder([]);
    folder.problem.write = denied;
    const first = launch(folder);
    await first.autoBackup.start(2);
    expect(first.toast).toHaveBeenCalledExactlyOnceWith(denied);
    expect(first.autoBackup.getState().failure).toEqual({ at: NOW, message: denied.message });

    const second = launch(folder, { store: first.store });
    expect(second.autoBackup.getState().failure).not.toBeNull();
    await second.autoBackup.start(2);
    expect(second.toast).not.toHaveBeenCalled();
  });

  it('toasts again after a success ends the streak', async () => {
    const folder = fakeFolder([]);
    folder.problem.write = denied;
    const failed = launch(folder);
    await failed.autoBackup.start(2);

    delete folder.problem.write;
    const worked = launch(folder, { store: failed.store });
    await worked.autoBackup.start(2);
    expect(worked.autoBackup.getState().failure).toBeNull();

    folder.problem.write = denied;
    const failedAgain = launch(folder, { store: failed.store, clock: { now: NOW + 2 * DAY } });
    await failedAgain.autoBackup.start(2);
    expect(failedAgain.toast).toHaveBeenCalledOnce();
  });

  it('to read the folder is reported too', async () => {
    const folder = fakeFolder([daysAgo(3)]);
    folder.problem.read = denied;
    const { autoBackup, toast } = launch(folder);
    await autoBackup.start(1);
    expect(toast).toHaveBeenCalledOnce();
    expect(autoBackup.getState().failure).toEqual({ at: NOW, message: denied.message });
  });

  it('to delete an old backup is told apart from a failed backup', async () => {
    const folder = fakeFolder([daysAgo(4), daysAgo(3)]);
    folder.problem.remove = denied;
    const { autoBackup, toast } = launch(folder);
    await autoBackup.start(1);
    expect(folder.names()).toContain(written);
    expect(toast).toHaveBeenCalledExactlyOnceWith(expect.any(DeleteFailure));
    expect(autoBackup.getState().failure).toEqual({ at: NOW, message: denied.message, deleting: true });
  });

  it('is silent when Off', async () => {
    const folder = fakeFolder([]);
    folder.problem.read = denied;
    const { autoBackup, toast } = launch(folder);
    await autoBackup.start(0);
    expect(toast).not.toHaveBeenCalled();
    expect(autoBackup.getState().failure).toBeNull();
  });
});

describe('the restore offer', () => {
  const [old, newer] = [daysAgo(4), daysAgo(2, OTHER)];

  it('names the newest backup of any install when the library is wiped, Off included', async () => {
    for (const keep of [2, 0]) {
      const { autoBackup } = launch(fakeFolder([newer, old]), { hasData: false });
      expect(autoBackup.getState()).toMatchObject({ startChecked: false, offer: null });
      await autoBackup.start(keep);
      expect(autoBackup.getState()).toMatchObject({ startChecked: true, offer: { name: newer } });
    }
  });

  it('comes for a library of only unreadable rows, which is still reported', async () => {
    const { autoBackup, toast } = launch(fakeFolder([old]), { hasData: false, skipped: 2 });
    await autoBackup.start(2);
    expect(autoBackup.getState().offer).toMatchObject({ name: old });
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['nothing to write but a Supporter Copy', [old], async () => ({ hasContent: false, skipped: 0, wiped: false })],
    ['no backups', [], async () => ({ hasContent: false, skipped: 0, wiped: true })],
    ['a check that fails', [old], () => Promise.reject(new Error('Connection lost'))],
  ])('stays away with %s, and lets the launch go on', async (_label, names, probe) => {
    const { autoBackup } = launch(fakeFolder(names), { probe });
    await autoBackup.start(2);
    expect(autoBackup.getState()).toMatchObject({ startChecked: true, offer: null });
  });

  it('lets the launch go on when the folder cannot be read', async () => {
    const folder = fakeFolder([old]);
    folder.problem.read = new Error('EPERM');
    const { autoBackup } = launch(folder, { hasData: false });
    await autoBackup.start(2);
    expect(autoBackup.getState()).toMatchObject({ startChecked: true, offer: null });
  });
});

describe('restoring', () => {
  it('lists every install’s backups, newest first', async () => {
    const [a, b, c] = [daysAgo(3), daysAgo(2, OTHER), daysAgo(1)];
    const { backups, folder } = await launch(fakeFolder([b, a, c])).autoBackup.restoreList();
    expect(backups.map((file) => file.name)).toEqual([c, b, a]);
    expect(folder).toBe('C:\\Backups');
  });

  it('leaves out a folder that goes with the app, which a file picker cannot reach', async () => {
    const folder = fakeFolder([]);
    folder.target.info = async () => ({ folder: '/data/app', installId: OWN, kind: 'app' });
    expect((await launch(folder).autoBackup.restoreList()).folder).toBeNull();
  });

  it('keeps a backup from rotation until its read ends', async () => {
    const oldest = daysAgo(5);
    const folder = fakeFolder([oldest, daysAgo(4)]);
    let finish!: () => void;
    folder.problem.reading = new Promise<void>((resolve) => { finish = resolve; });
    const { autoBackup } = launch(folder);
    const read = autoBackup.read(oldest);
    const started = autoBackup.start(1);
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(folder.names()).toContain(oldest);
    finish();
    expect(await (await read).text()).toBe(oldest);
    await started;
    expect(folder.names()).not.toContain(oldest);
  });

  it('lets backups run again after a read that failed', async () => {
    const folder = fakeFolder([]);
    const { autoBackup } = launch(folder);
    await expect(autoBackup.read('gone')).rejects.toThrow('ENOENT');
    await autoBackup.start(2);
    expect(folder.names()).toEqual([written]);
  });

  it('keeps the hold when the restore fails', async () => {
    const held = daysAgo(3);
    const folder = fakeFolder([held]);
    folder.marks.held = held;
    await expect(launch(folder).autoBackup.restore(() => Promise.reject(new Error('Quota')))).rejects.toThrow('Quota');
    expect(folder.marks.held).toBe(held);
  });
});
