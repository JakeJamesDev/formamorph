import { describe, expect, it } from 'vitest';
import { backupName, parseBackupName } from '../../../electron/backupName.cjs';
import { createAutoBackup, type BackupFailure } from './autoBackup';
import type { BackupTarget } from './target';

const OWN = 'aaaaaaaaaaaa';
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const NOW = Date.UTC(2026, 11, 20, 18, 0, 0);
/** A backup old enough that the startup pass leaves it alone. */
const OLD = backupName(OWN, NOW - 12 * HOUR);

const flush = () => new Promise<void>((resolve) => { setTimeout(resolve, 0); });

/** One launch over a folder in memory, a clock the test moves, and timers that fire with it. */
function launch(names: string[] = [OLD], failedAt: number | null = null, skipped = 0, failed: Partial<BackupFailure> = {}) {
  const files = new Set(names);
  const before = new Set(names);
  const clock = { now: NOW };
  const problem: { write?: Error; read?: Error; failedReads?: number } = {};
  const timers: { id: number; due: number; run: () => void }[] = [];
  let nextId = 0;
  const builds: number[] = [];
  const hold: { gate: Promise<void> | null } = { gate: null };
  const target: BackupTarget = {
    info: async () => ({ folder: 'C:\\Backups', installId: OWN, kind: 'app' as const }),
    list: async () => {
      if (problem.read) {
        problem.failedReads = (problem.failedReads ?? 0) + 1;
        throw problem.read;
      }
      return [...files].map((name) => ({ name, time: parseBackupName(name)!.time, size: 1 }));
    },
    write: async (name, fill) => {
      const kept = await fill(new WritableStream());
      if (problem.write) throw problem.write;
      if (kept) files.add(name);
      return kept;
    },
    read: async () => new Blob(),
    remove: async (name) => { files.delete(name); },
    clearTemps: async () => {},
    marks: async () => ({ held: null, partials: [], releaseDue: false }),
    setMarks: async () => {},
  };
  const autoBackup = createAutoBackup({
    target,
    build: async () => {
      builds.push(clock.now);
      await hold.gate;
      return { wrote: true, skipped };
    },
    probe: async () => ({ hasContent: true, skipped: 0, wiped: false }),
    now: () => clock.now,
    failures: { read: () => (failedAt === null ? null : { at: failedAt, message: 'ENOSPC', ...failed }), write: () => {} },
    unstored: { read: () => null, write: () => {} },
    onFirstFailure: () => {},
    timers: {
      set: (run, ms) => {
        const timer = { id: nextId++, due: clock.now + ms, run };
        timers.push(timer);
        return timer.id;
      },
      clear: (id) => {
        const at = timers.findIndex((timer) => timer.id === id);
        if (at >= 0) timers.splice(at, 1);
      },
    },
  });
  /** Move the clock `ms` forward, firing each timer at its own moment. */
  const advance = async (ms: number) => {
    const target = clock.now + ms;
    for (;;) {
      const next = timers.filter((timer) => timer.due <= target).sort((a, b) => a.due - b.due)[0];
      if (!next) break;
      timers.splice(timers.indexOf(next), 1);
      clock.now = Math.max(clock.now, next.due);
      next.run();
      await flush();
    }
    clock.now = target;
  };
  /** Backups written after the launch's start, as the minutes after NOW they were made. */
  const newMinutes = () => [...files].filter((name) => !before.has(name)).map((name) => (parseBackupName(name)!.time - NOW) / MIN).sort((a, b) => a - b);
  return { autoBackup, advance, problem, hold, builds, newMinutes, clock };
}

/** A launch past its startup pass, which left the old backup alone. */
async function started(names?: string[]) {
  const session = launch(names);
  await session.autoBackup.start(7);
  return session;
}

describe('a backup after library changes', () => {
  it('waits for 10 quiet minutes', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    autoBackup.libraryWritten(7);
    await advance(9 * MIN + 59_000);
    expect(newMinutes()).toEqual([]);
    await advance(1000);
    expect(newMinutes()).toEqual([10]);
  });

  it('starts the quiet minutes over at each write', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    autoBackup.libraryWritten(7);
    await advance(8 * MIN);
    autoBackup.libraryWritten(7);
    await advance(8 * MIN);
    expect(newMinutes()).toEqual([]);
    await advance(2 * MIN);
    expect(newMinutes()).toEqual([18]);
  });

  it('runs once the oldest unsaved change is 60 minutes old, under a write every turn', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    for (let minute = 0; minute < 57; minute += 3) {
      autoBackup.libraryWritten(7);
      await advance(3 * MIN);
    }
    expect(newMinutes()).toEqual([]);
    autoBackup.libraryWritten(7);
    await advance(3 * MIN);
    expect(newMinutes()).toEqual([60]);
  });

  it('runs at most once per hour, and the held change goes out when the hour ends', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    autoBackup.libraryWritten(7);
    await advance(10 * MIN);
    autoBackup.libraryWritten(7);
    await advance(59 * MIN);
    expect(newMinutes()).toEqual([10]);
    await advance(MIN);
    expect(newMinutes()).toEqual([10, 70]);
  });

  it('counts a backup that skipped unreadable rows as saved, so the same changes do not back up again', async () => {
    const { autoBackup, advance, newMinutes } = launch([OLD], null, 2);
    await autoBackup.start(7);
    autoBackup.libraryWritten(7);
    await advance(10 * MIN);
    expect(newMinutes()).toEqual([10]);
    await advance(3 * HOUR);
    expect(newMinutes()).toEqual([10]);
  });

  it('counts a backup written by the startup pass toward the hour', async () => {
    const { autoBackup, advance, newMinutes } = launch([]);
    await autoBackup.start(7);
    autoBackup.libraryWritten(7);
    await advance(59 * MIN);
    expect(newMinutes()).toEqual([0]);
    await advance(MIN);
    expect(newMinutes()).toEqual([0, 60]);
  });

  it('keeps a write that lands during the build unsaved, with its own first-write time', async () => {
    const { autoBackup, advance, hold, newMinutes } = await started();
    let release = () => {};
    hold.gate = new Promise<void>((resolve) => { release = resolve; });
    autoBackup.libraryWritten(7);
    await advance(10 * MIN);
    autoBackup.libraryWritten(7);
    release();
    await flush();
    expect(newMinutes()).toEqual([10]);
    hold.gate = null;
    await advance(59 * MIN);
    expect(newMinutes()).toEqual([10]);
    await advance(MIN);
    expect(newMinutes()).toEqual([10, 70]);
  });

  it('counts a failed attempt toward the hour, keeps the change unsaved and tries again when the hour ends', async () => {
    const { autoBackup, advance, problem, newMinutes } = await started();
    problem.write = new Error('ENOSPC');
    autoBackup.libraryWritten(7);
    await advance(10 * MIN);
    problem.write = undefined;
    await advance(59 * MIN);
    expect(newMinutes()).toEqual([]);
    await advance(MIN);
    expect(newMinutes()).toEqual([70]);
  });

  it('counts a folder that could not be read toward the hour', async () => {
    const { autoBackup, advance, problem, newMinutes } = await started();
    problem.read = new Error('EPERM');
    autoBackup.libraryWritten(7);
    await advance(69 * MIN);
    expect(problem.failedReads).toBe(1);
    expect(newMinutes()).toEqual([]);
    problem.read = undefined;
    await advance(MIN);
    expect(newMinutes()).toEqual([70]);
  });

  it('waits for a running restore, and never starts once the restore has completed', async () => {
    const { autoBackup, advance, builds } = await started();
    let finish!: () => void;
    const restored = autoBackup.restore(() => new Promise<void>((resolve) => { finish = resolve; }));
    autoBackup.libraryWritten(7);
    await advance(2 * HOUR);
    expect(builds).toEqual([]);
    finish();
    await restored;
    autoBackup.libraryWritten(7);
    await advance(2 * HOUR);
    expect(builds).toEqual([]);
  });

  it('runs again after a restore that failed', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    const restored = autoBackup.restore(() => Promise.reject(new Error('Quota')));
    autoBackup.libraryWritten(7);
    await expect(restored).rejects.toThrow('Quota');
    await advance(10 * MIN);
    expect(newMinutes()).toEqual([10]);
  });

  it('starts a restore only after the running backup ends', async () => {
    const { autoBackup, advance, hold } = await started();
    let release!: () => void;
    hold.gate = new Promise<void>((resolve) => { release = resolve; });
    autoBackup.libraryWritten(7);
    await advance(10 * MIN);
    let began = false;
    const restored = autoBackup.restore(async () => { began = true; });
    await flush();
    expect(began).toBe(false);
    release();
    await restored;
    expect(began).toBe(true);
  });

  it('keeps a failed attempt of the last launch inside the hour', async () => {
    const { autoBackup, advance, newMinutes } = launch([OLD], NOW - 30 * MIN);
    await autoBackup.start(7);
    autoBackup.libraryWritten(7);
    await advance(29 * MIN);
    expect(newMinutes()).toEqual([]);
    await advance(MIN);
    expect(newMinutes()).toEqual([30]);
  });

  it('applies a count changed in Settings only when Settings closes', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    autoBackup.libraryWritten(0);
    await advance(10 * MIN);
    expect(newMinutes()).toEqual([10]);
  });

  it('holds a change made before the startup pass until that pass ends', async () => {
    const { autoBackup, advance, newMinutes } = launch([backupName(OWN, NOW - 30 * MIN)]);
    autoBackup.libraryWritten(7);
    await advance(30 * MIN);
    expect(newMinutes()).toEqual([]);
    await autoBackup.start(7);
    await advance(0);
    expect(newMinutes()).toEqual([30]);
  });

  it('counts a change made before the startup backup as saved by it', async () => {
    const { autoBackup, advance, newMinutes } = launch([]);
    autoBackup.libraryWritten(7);
    await autoBackup.start(7);
    await advance(3 * HOUR);
    expect(newMinutes()).toEqual([0]);
  });

  it('ignores a change when Off', async () => {
    const { autoBackup, advance, newMinutes } = launch();
    await autoBackup.start(0);
    autoBackup.libraryWritten(0);
    await advance(3 * HOUR);
    expect(newMinutes()).toEqual([]);
  });

  it('drops the timer when the count is turned Off in Settings', async () => {
    const { autoBackup, advance, newMinutes } = await started();
    autoBackup.libraryWritten(7);
    await autoBackup.settingsClosed(7, 0);
    await advance(3 * HOUR);
    expect(newMinutes()).toEqual([]);
  });
});

describe('after a backup the app died in', () => {
  it.each([
    ['the hour', 1, 60],
    ['four hours, after three deaths in a row', 3, 4 * 60],
    ['a day at most', 9, 24 * 60],
  ])('makes it with no further write once the wait ends: %s', async (_label, interrupted, minutes) => {
    const { autoBackup, advance, newMinutes } = launch([], NOW, 0, { interrupted });
    await autoBackup.start(7);
    await advance((minutes - 1) * MIN);
    expect(newMinutes()).toEqual([]);
    await advance(MIN);
    expect(newMinutes()).toEqual([minutes]);
  });

  it('makes none when a later backup is there', async () => {
    const { autoBackup, advance, builds } = launch([backupName(OWN, NOW)], NOW - MIN, 0, { interrupted: 1 });
    await autoBackup.start(7);
    await advance(3 * HOUR);
    expect(builds).toEqual([]);
  });
});
