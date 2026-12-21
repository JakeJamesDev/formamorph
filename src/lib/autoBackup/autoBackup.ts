/**
 * When to back up, which backups to keep, and what to report. It reaches storage only through a
 * {@link BackupTarget} and builds the file through the `build` it is given.
 */
import { backupName } from '../../../electron/backupName.cjs';
import { ownBackups, type BackupFile, type BackupMarks, type BackupTarget } from './target';

/** A backup is due once the newest is older than this. */
const BACKUP_AGE_MS = 24 * 60 * 60 * 1000;
/** After a library write, a backup waits for this much quiet... */
const QUIET_MS = 10 * 60 * 1000;
/** ...but never longer than this from the oldest unsaved change, so a write every turn cannot hold it off. */
const MAX_WAIT_MS = 60 * 60 * 1000;
/** At most one backup per this span, a failed attempt included. */
const MIN_GAP_MS = 60 * 60 * 1000;

export interface BackupFailure {
  at: number;
  message: string;
  /** What failed is the deletion of an old backup. The new one is complete. */
  deleting?: boolean;
  /** The backup is written but left out this many rows the browser could not read. */
  skipped?: number;
}

/** An old backup that could not be deleted. */
export class DeleteFailure extends Error {
  constructor(cause: unknown) {
    super(textOf(cause), { cause });
  }
}

/** A backup that is written and holds all but `count` unreadable rows. */
export class SkippedRows extends Error {
  constructor(readonly count: number) {
    // eslint-disable-next-line i18next/no-literal-string -- the status line and toast show their own copy
    super(`${count} rows could not be read`);
  }
}
const textOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface AutoBackupState {
  /** The backup folder, null until it is known. */
  folder: string | null;
  /** Whether the folder outlives an uninstall, as the target reports it. Absent until it is known. */
  kind?: 'shared' | 'app';
  /** This install's backups, oldest first. Null until the folder has been read. */
  backups: readonly BackupFile[] | null;
  /** The held backup's name, which rotation never deletes. Null when none is held or the folder is not read yet. */
  held: string | null;
  /** The last failure, null once a backup succeeds with nothing else wrong. */
  failure: BackupFailure | null;
  /** The startup check has answered, or failed. Until then the restore offer may still come. */
  startChecked: boolean;
  /** The newest backup of any install, when the library held nothing at startup. */
  offer: BackupFile | null;
}

/** What the restore list shows. */
export interface RestoreList {
  /** Every install's backups, newest first. */
  backups: BackupFile[];
  /** The backup folder, null where a file picker can't reach it. */
  folder: string | null;
}

export interface AutoBackupPorts {
  target: BackupTarget;
  /**
   * Write the library to `sink`, stamped with `exportedAt`. `wrote` is false when there is nothing to back up, and
   * when the build stopped at a damaged Avatar, whose id is then the result's `stoppedAt`. A build given that id in
   * `leaveOut` counts the Avatar as skipped and goes past it.
   */
  build: (exportedAt: string, sink: WritableStream<Uint8Array>, leaveOut: readonly string[]) => Promise<{ wrote: boolean; skipped: number; stoppedAt?: string }>;
  /**
   * Whether a backup would hold a record, how many unreadable rows the check passed, and whether the library holds
   * nothing readable of the player's (`wiped`). Rejects when a store fails, which is never "empty".
   */
  probe: () => Promise<{ hasContent: boolean; skipped: number; wiped: boolean }>;
  now: () => number;
  /** Keeps the last failure across launches, so a restart does not start a new streak. */
  failures: { read: () => BackupFailure | null; write: (failure: BackupFailure | null) => void };
  /** Hears the first failure of each streak. */
  onFirstFailure: (error: unknown) => void;
  /** The timer for a scheduled backup. Tests drive it with the clock. */
  timers?: { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
}

/** The span of library writes a backup has not yet covered. */
interface Unsaved {
  first: number;
  last: number;
}

/**
 * The backups to delete so `keep` stay, oldest first. A `keep` of 0 is Off, which deletes nothing.
 * `justWritten` always stays: after the clock moves back, it is not the newest by name.
 * `held` never goes, and it is not one of the `keep`.
 */
export function backupsToDelete(own: readonly BackupFile[], keep: number, justWritten?: string, held?: string | null): BackupFile[] {
  if (keep <= 0) return [];
  const rotating = own.filter((file) => file.name !== held);
  return rotating.filter((file) => file.name !== justWritten).slice(0, Math.max(0, rotating.length - keep));
}

const newestFirst = (files: readonly BackupFile[]): BackupFile[] => [...files].sort((a, b) => b.time - a.time);

/** The newest of `own` (oldest first) up to `now`. A later time is from a clock since put right. */
const newestBy = (own: readonly BackupFile[], now: number): BackupFile | undefined => own.filter((file) => file.time <= now).at(-1);

/** The held name when it is still one of `own`. */
const heldIn = (marks: BackupMarks, own: readonly BackupFile[]): string | null =>
  own.some((file) => file.name === marks.held) ? marks.held : null;

/**
 * What to hold when the newest of `candidates` (oldest first) is the backup worth keeping. A partial backup takes
 * the hold only where no full one exists, or the last full backup would rotate out behind a run of partial ones.
 */
function nextHold(candidates: readonly BackupFile[], marks: BackupMarks, own: readonly BackupFile[]): string | null {
  const isFull = (name: string) => !marks.partials.includes(name);
  const held = heldIn(marks, own);
  const newest = candidates.at(-1)?.name;
  if (!newest) return held;
  if (held && isFull(held) && !isFull(newest)) return held;
  return candidates.filter((file) => isFull(file.name)).at(-1)?.name ?? held ?? newest;
}

export type AutoBackup = ReturnType<typeof createAutoBackup>;

export function createAutoBackup({ target, build, probe, now, failures, onFirstFailure, timers }: AutoBackupPorts) {
  const timer = timers ?? { set: (run: () => void, ms: number) => setTimeout(run, ms), clear: (handle: unknown) => { clearTimeout(handle as ReturnType<typeof setTimeout>); } };
  let state: AutoBackupState = { folder: null, backups: null, held: null, failure: failures.read(), startChecked: false, offer: null };
  const listeners = new Set<() => void>();
  const set = (patch: Partial<AutoBackupState>) => {
    state = { ...state, ...patch };
    for (const listener of [...listeners]) listener();
  };
  const setFailure = (failure: BackupFailure | null) => {
    failures.write(failure);
    set({ failure });
  };

  // One pass at a time, so two never read the folder and delete from it at once.
  let lastPass: Promise<void> = Promise.resolve();
  // A completed restore reloads the page, which would cut off a pass started now.
  let reloading = false;
  const inTurn = (pass: () => Promise<void>, onError: (error: unknown) => void): Promise<void> => {
    lastPass = lastPass.then(() => (reloading ? undefined : pass())).catch(onError);
    return lastPass;
  };
  /** Run `task` with no pass beside it. A failure is the caller's, and lets the passes go on. */
  const alone = <T>(task: () => Promise<T>): Promise<T> => {
    const result = lastPass.then(task);
    lastPass = result.then(() => {}, () => {});
    return result;
  };
  const report = (error: unknown) => {
    const firstOfStreak = state.failure === null;
    setFailure({
      at: now(),
      message: textOf(error),
      ...(error instanceof DeleteFailure && { deleting: true }),
      ...(error instanceof SkippedRows && { skipped: error.count }),
    });
    if (firstOfStreak) onFirstFailure(error);
  };
  const reported = (pass: () => Promise<void>) => inTurn(pass, report);

  /** The partial backups written in this launch, which stay known when their mark could not be stored. */
  const partialsHere: string[] = [];
  const readMarks = async (): Promise<BackupMarks> => {
    const marks = await target.marks();
    const unstored = partialsHere.filter((name) => !marks.partials.includes(name));
    return unstored.length ? { ...marks, partials: [...marks.partials, ...unstored] } : marks;
  };

  /** Read this install's backups, oldest first, and its marks. */
  const readOwn = async () => {
    const { folder, installId, kind } = await target.info();
    set({ folder, kind });
    const backups = ownBackups(await target.list(), installId);
    const marks = await readMarks();
    set({ backups, held: heldIn(marks, backups) });
    return { installId, backups, marks };
  };

  /**
   * What this launch still has to do before it may delete a backup: read the library (`look`), or store the hold
   * a library with nothing to write needs (`hold`). Null once settled.
   */
  let owed: 'look' | 'hold' | null = 'look';
  /** The backups started since the last loss: an empty library, or the partial backup listed first. A late hold passes them over. */
  let sinceLoss: string[] = [];
  const sawLoss = () => {
    owed = 'hold';
    sinceLoss = [];
  };

  // Read through a function: the narrowing of `owed` does not see what an awaited step settles.
  const isOwed = () => owed !== null;
  /** Why the last try at the check failed. */
  let checkError: unknown = null;

  /** Delete `files`, or nothing while the startup check is owed. */
  const removeAll = async (files: readonly BackupFile[]) => {
    if (isOwed()) return;
    for (const file of files) await target.remove(file.name).catch((error: unknown) => { throw new DeleteFailure(error); });
    if (files.length) await readOwn();
  };

  // Library writes since the last backup began, and what the scheduled backup needs to time itself.
  let unsaved: Unsaved | null = null;
  let kept = 0;
  let lastAttempt = Number.NEGATIVE_INFINITY;
  let startSettled = false;
  let pending: unknown = null;

  // Read through a function: the narrowing of `unsaved` does not see a write that lands during the build.
  const writtenSince = (): Unsaved | null => unsaved;
  const newestOwnTime = () => newestBy(state.backups ?? [], now())?.time ?? Number.NEGATIVE_INFINITY;
  // The stored failure's time keeps a failed attempt in the hour across a restart.
  const capEnd = () => Math.max(lastAttempt, state.failure?.at ?? Number.NEGATIVE_INFINITY, newestOwnTime()) + MIN_GAP_MS;
  const quietEnd = (span: Unsaved) => Math.min(span.last + QUIET_MS, span.first + MAX_WAIT_MS);

  /** Arm the one timer for the next scheduled backup. The startup pass goes first, so nothing runs before it ends. */
  const schedule = () => {
    if (pending !== null) timer.clear(pending);
    pending = null;
    if (!unsaved || kept <= 0 || !startSettled) return;
    const due = Math.max(quietEnd(unsaved), capEnd());
    pending = timer.set(() => {
      pending = null;
      void reported(scheduledPass);
    }, Math.max(0, due - now()));
  };

  const scheduledPass = async () => {
    try {
      if (!unsaved || kept <= 0 || now() < quietEnd(unsaved)) return;
      const { installId } = await readOwn().catch((error: unknown) => {
        // Counted here: the timer is armed again before the failure is stored.
        lastAttempt = now();
        throw error;
      });
      // The listing is read now: a second window may have written a backup since the timer was set.
      if (now() < capEnd()) return;
      await afterCheck(() => backUp(installId, kept));
    } finally {
      schedule();
    }
  };

  /** Store the marks. Nothing may be deleted until this resolves. */
  const keepMarks = async (marks: BackupMarks, change: Partial<BackupMarks>) => {
    const next = { ...marks, ...change };
    if (next.held === marks.held && next.partials === marks.partials && next.releaseDue === marks.releaseDue) return;
    await target.setMarks(next);
    set({ held: next.held });
  };

  const holdFromBeforeLoss = (marks: BackupMarks, own: readonly BackupFile[]) =>
    nextHold(own.filter((file) => !sinceLoss.includes(file.name)), marks, own);

  const look = async () => {
    const found = await probe();
    if (!found.hasContent) sawLoss();
    else if (owed === 'look') owed = null;
    return found;
  };
  /** A library with nothing to write holds the newest backup, so the backups left cannot rotate out. */
  const storeHold = async () => {
    const { backups, marks } = await readOwn();
    // A folder that is missing for a moment lists nothing, so an empty list settles nothing and ends no hold.
    if (!backups.length) return;
    // A new loss: a restore from before it no longer ends the hold.
    await keepMarks(marks, { held: holdFromBeforeLoss(marks, backups), releaseDue: false });
    owed = null;
  };

  /**
   * Run a pass after another try at what the startup check still owes. If that fails, the pass runs all the same,
   * deletes nothing, and the failure is reported at its end.
   */
  const afterCheck = async (pass: () => Promise<void>) => {
    checkError = null;
    try {
      if (owed === 'look') await look();
      if (isOwed()) await storeHold();
    } catch (error) {
      checkError = error;
    }
    await pass();
    if (checkError !== null && isOwed()) throw checkError;
  };

  /**
   * What every launch does first: offer a backup to a wiped library, and hold one when there is nothing to write.
   * The library comes before the folder, so a folder that fails cannot hide a wipe. Resolves with `hasContent`.
   */
  const startCheck = async () => {
    const looked = await look().then((found) => ({ found }), (error: unknown) => ({ error }));
    // A leftover temp file harms nothing. A folder that is out of reach fails, and is reported, below.
    await target.clearTemps().catch(() => {});
    if ('error' in looked) {
      // Settings shows the folder even when the library can't be read.
      await readOwn();
      throw looked.error;
    }
    const { hasContent, skipped, wiped } = looked.found;
    set({ startChecked: true, offer: wiped ? newestFirst(await target.list())[0] ?? null : null });
    if (isOwed()) await storeHold();
    else await readOwn();
    // A library of only unreadable rows is damaged, not empty.
    if (!hasContent && skipped > 0) throw new SkippedRows(skipped);
    return hasContent;
  };

  const backUp = async (installId: string, keep: number) => {
    const at = now();
    const name = backupName(installId, at);
    lastAttempt = at;
    sinceLoss.push(name);
    // Only changes raised before the build starts are covered; a later write keeps its own first-write time.
    const covered = unsaved;
    unsaved = null;
    let skipped = 0;
    /** The damaged Avatars found so far. Each one costs another build, which leaves it out. */
    const leaveOut: string[] = [];
    let wrote: boolean;
    try {
      let known: number;
      do {
        known = leaveOut.length;
        wrote = await target.write(name, async (sink) => {
          const result = await build(new Date(at).toISOString(), sink, leaveOut);
          skipped = result.skipped;
          if (result.stoppedAt !== undefined) leaveOut.push(result.stoppedAt);
          if (result.wrote && skipped > 0) {
            partialsHere.push(name);
            // Stored before the file gets its name, so a crash can't leave a partial backup that reads as full.
            // The hold is stored after the write, and a failure is reported there.
            await readMarks().then((marks) => target.setMarks(marks)).catch(() => {});
          }
          return result.wrote;
        });
      } while (leaveOut.length > known);
    } catch (error) {
      if (covered) unsaved = { first: covered.first, last: Math.max(covered.last, writtenSince()?.last ?? covered.last) };
      throw error;
    }
    if (!wrote) {
      sawLoss();
      await storeHold();
      if (skipped > 0) throw new SkippedRows(skipped);
      return;
    }
    const { backups, marks } = await readOwn();
    let held = heldIn(marks, backups);
    if (skipped > 0) {
      // A hold stored late ends where one stored on time would: this backup moves it to the newest earlier one.
      sinceLoss = [name];
      // The newest earlier backup is the last one that may hold what this one left out.
      held = nextHold(backups.filter((file) => file.name !== name), marks, backups);
      await keepMarks(marks, { held, partials: marks.partials.filter((partial) => backups.some((file) => file.name === partial)) });
    } else if (marks.releaseDue && !isOwed()) {
      held = null;
      await keepMarks(marks, { held, releaseDue: false });
    }
    // At most one: a wipe puts the count back to its default, which must not cost a week of backups at once.
    // The skipped count outranks a failed delete: it is the one the player must act on.
    await removeAll(backupsToDelete(backups, keep, name, held).slice(0, 1)).catch((error: unknown) => {
      if (!skipped) throw error;
    });
    if (skipped > 0) throw new SkippedRows(skipped);
    if (state.failure && checkError === null) setFailure(null);
  };

  const backUpIfDue = async (keep: number) => {
    const { installId, backups } = await readOwn();
    const newest = newestBy(backups, now());
    if (!newest || now() - newest.time > BACKUP_AGE_MS) await backUp(installId, keep);
  };

  let started: Promise<void> | null = null;

  return {
    /** The startup pass, once per launch, for when the bundled worlds have loaded. A `keep` of 0 is Off. */
    start: (keep: number): Promise<void> => {
      if (!started) kept = keep;
      return started ??= (keep > 0
        ? reported(async () => { if (await startCheck()) await backUpIfDue(keep); })
        // Off reports no failure. The pass still reads the folder, which Settings shows, and still holds.
        : inTurn(async () => { await startCheck(); }, () => {})
      ).then(() => {
        startSettled = true;
        // A check that failed offers nothing, and must not hold up the launch.
        if (!state.startChecked) set({ startChecked: true });
        schedule();
      });
    },

    /**
     * A library write happened. A backup follows once 10 minutes pass with no further write, or once the oldest
     * unsaved change is 60 minutes old, and never within an hour of the last one. Off ignores it.
     */
    libraryWritten: (keep: number): void => {
      // After the startup pass, the count changes only when Settings closes.
      if (!started) kept = keep;
      if (kept <= 0) return;
      const at = now();
      unsaved = { first: unsaved?.first ?? at, last: at };
      schedule();
    },

    /** Every install's backups for the player to restore from. */
    restoreList: async (): Promise<RestoreList> => {
      const { folder, kind } = await target.info();
      return { backups: newestFirst(await target.list()), folder: kind === 'shared' ? folder : null };
    },

    /** Run `task` with no pass beside it: rotation can't delete a file it reads. */
    undisturbed: alone,

    /** One backup's bytes. No pass runs meanwhile, so rotation can't delete the file under the read. */
    read: (name: string): Promise<Blob> => alone(() => target.read(name)),

    /**
     * Run a restore from any backup, with no pass beside it and none after it: the page is about to reload.
     * Completing releases the hold, but not while the newest backup is partial, since the damage may remain. The
     * next backup that skips no rows releases it then. A failed restore rejects and keeps the hold.
     */
    restore: (run: () => Promise<unknown>): Promise<void> => alone(async () => {
      await run();
      reloading = true;
      try {
        const { backups, marks } = await readOwn();
        // Either may be the last one written, if the clock ran ahead.
        const newest = [backups.at(-1), newestBy(backups, now())];
        const damaged = newest.some((file) => file && marks.partials.includes(file.name));
        // A hold still owed from the startup check is stored now, or the release would find nothing to keep.
        const held = owed === 'hold' ? holdFromBeforeLoss(marks, backups) : marks.held;
        await keepMarks(marks, damaged ? { held, releaseDue: true } : { held: null, releaseDue: false });
      } catch (error) {
        report(error);
      }
    }),

    /**
     * Apply the count the player left in Settings. `opened` is the count when Settings opened: only a lowered
     * one deletes, since a wipe puts the count back to its default with more backups in the folder.
     * A count turned on before the startup pass is left to that pass, which waits for the bundled worlds.
     */
    settingsClosed: async (opened: number, keep: number): Promise<void> => {
      kept = keep;
      schedule();
      if (keep <= 0) return;
      if (opened <= 0) {
        if (started) await reported(() => afterCheck(() => backUpIfDue(keep)));
      } else if (keep < opened) {
        await reported(() => afterCheck(async () => {
          const { backups, marks } = await readOwn();
          let held = heldIn(marks, backups);
          // A partial backup whose hold was never stored must not outlive the last full one.
          if (!held && marks.partials.includes(backups.at(-1)?.name ?? '')) {
            held = nextHold(backups.slice(0, -1), marks, backups);
            await keepMarks(marks, { held });
          }
          await removeAll(backupsToDelete(backups, keep, undefined, held));
        }));
      }
    },

    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
