/**
 * When to back up, which backups to keep, and what to report. It reaches storage only through a
 * {@link BackupTarget} and builds the file through the `build` it is given.
 */
import { backupName } from '../../../electron/backupName.cjs';
import { ownBackups, type BackupFile, type BackupTarget } from './target';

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
}

/** An old backup that could not be deleted. */
export class DeleteFailure extends Error {
  constructor(cause: unknown) {
    super(textOf(cause), { cause });
  }
}
const textOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export interface AutoBackupState {
  /** The backup folder, null until it is known. */
  folder: string | null;
  /** This install's backups, oldest first. Null until the folder has been read. */
  backups: readonly BackupFile[] | null;
  /** The last failure, null once a backup succeeds. */
  failure: BackupFailure | null;
}

export interface AutoBackupPorts {
  target: BackupTarget;
  /** Write the library to `sink`, stamped with `exportedAt`. False when there is nothing to back up. */
  build: (exportedAt: string, sink: WritableStream<Uint8Array>) => Promise<boolean>;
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
 */
export function backupsToDelete(own: readonly BackupFile[], keep: number, justWritten?: string): BackupFile[] {
  if (keep <= 0) return [];
  return own.filter((file) => file.name !== justWritten).slice(0, Math.max(0, own.length - keep));
}

export type AutoBackup = ReturnType<typeof createAutoBackup>;

export function createAutoBackup({ target, build, now, failures, onFirstFailure, timers }: AutoBackupPorts) {
  const timer = timers ?? { set: (run: () => void, ms: number) => setTimeout(run, ms), clear: (handle: unknown) => { clearTimeout(handle as ReturnType<typeof setTimeout>); } };
  let state: AutoBackupState = { folder: null, backups: null, failure: failures.read() };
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
  const inTurn = (pass: () => Promise<void>, onError: (error: unknown) => void): Promise<void> => {
    lastPass = lastPass.then(pass).catch(onError);
    return lastPass;
  };
  const reported = (pass: () => Promise<void>) => inTurn(pass, (error) => {
    const firstOfStreak = state.failure === null;
    setFailure({ at: now(), message: textOf(error), ...(error instanceof DeleteFailure && { deleting: true }) });
    if (firstOfStreak) onFirstFailure(error);
  });

  /** Read this install's backups, oldest first. */
  const readOwn = async () => {
    const { folder, installId } = await target.info();
    set({ folder });
    const backups = ownBackups(await target.list(), installId);
    set({ backups });
    return { installId, backups };
  };

  const removeAll = async (files: readonly BackupFile[]) => {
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
  const newestOwnTime = () => state.backups?.filter((file) => file.time <= now()).at(-1)?.time ?? Number.NEGATIVE_INFINITY;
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
      const { installId } = await readOwn();
      // The listing is read now: a second window may have written a backup since the timer was set.
      if (now() < capEnd()) return;
      await backUp(installId, kept);
    } finally {
      schedule();
    }
  };

  const backUp = async (installId: string, keep: number) => {
    const at = now();
    const name = backupName(installId, at);
    lastAttempt = at;
    // Only changes raised before the build starts are covered; a later write keeps its own first-write time.
    const covered = unsaved;
    unsaved = null;
    try {
      if (!await target.write(name, (sink) => build(new Date(at).toISOString(), sink))) return;
    } catch (error) {
      if (covered) unsaved = { first: covered.first, last: Math.max(covered.last, writtenSince()?.last ?? covered.last) };
      throw error;
    }
    const { backups } = await readOwn();
    // At most one: a wipe puts the count back to its default, which must not cost a week of backups at once.
    await removeAll(backupsToDelete(backups, keep, name).slice(0, 1));
    if (state.failure) setFailure(null);
  };

  const backUpIfDue = async (keep: number) => {
    const { installId, backups } = await readOwn();
    // A time in the future, from a clock since put right, says nothing about the last backup's age.
    const newest = backups.filter((file) => file.time <= now()).at(-1);
    if (!newest || now() - newest.time > BACKUP_AGE_MS) await backUp(installId, keep);
  };

  let started: Promise<void> | null = null;

  return {
    /** The startup pass, once per launch, for when the bundled worlds have loaded. A `keep` of 0 is Off. */
    start: (keep: number): Promise<void> => {
      if (!started) kept = keep;
      return started ??= (keep > 0
        ? reported(async () => {
          await target.clearTemps();
          await backUpIfDue(keep);
        })
        // Off reports no failure. The pass still reads the folder, which Settings shows.
        : inTurn(async () => {
          await target.clearTemps();
          await readOwn();
        }, () => {})
      ).then(() => {
        startSettled = true;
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
        if (started) await reported(() => backUpIfDue(keep));
      } else if (keep < opened) await reported(async () => removeAll(backupsToDelete((await readOwn()).backups, keep)));
    },

    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
