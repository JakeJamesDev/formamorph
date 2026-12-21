/**
 * The app's one auto backup, on the target this platform has. Null where there is none.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { i18n } from '@/i18n/instance';
import { writeAutoBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { toastError } from '@/lib/linkToast';
import { DeleteFailure, createAutoBackup, type AutoBackup, type AutoBackupState, type BackupFailure } from './autoBackup';
import type { BackupBridge } from '@/lib/imageGen/desktop';
import { desktopTarget } from './desktopTarget';

const FAILURE_KEY = 'FORMAMORPH_autoBackupFailure';

function readFailure(): BackupFailure | null {
  try {
    const stored = JSON.parse(localStorage.getItem(FAILURE_KEY) ?? 'null') as Partial<BackupFailure> | null;
    return typeof stored?.at === 'number' && typeof stored.message === 'string' 
      ? { at: stored.at, message: stored.message, ...(stored.deleting === true && { deleting: true }) }
      : null;
  } catch {
    return null;
  }
}

function writeFailure(failure: BackupFailure | null): void {
  try {
    if (failure) localStorage.setItem(FAILURE_KEY, JSON.stringify(failure));
    else localStorage.removeItem(FAILURE_KEY);
  } catch {
    // Full browser storage costs one more toast after a restart.
  }
}

/** What stopped a backup, as far as the player can act on it. */
export type BackupFailureKind = 'diskFull' | 'noAccess' | 'other';

/** The system's error code opens the message, since only an error's text crosses the desktop bridge. */
export function backupFailureKind(message: string): BackupFailureKind {
  if (/\bENOSPC\b/.test(message)) return 'diskFull';
  // The last one is Electron's, for an account with no Documents folder.
  if (/\b(EPERM|EACCES|EROFS|ENOENT|ENOTDIR|EEXIST)\b|Failed to get 'documents' path/.test(message)) return 'noAccess';
  return 'other';
}

function failureHeadline(error: unknown): string {
  if (error instanceof DeleteFailure) return i18n.t(($) => $.game.autoBackup.failedDelete);
  switch (backupFailureKind(error instanceof Error ? error.message : String(error))) {
    case 'diskFull': return i18n.t(($) => $.game.autoBackup.failedDiskFull);
    case 'noAccess': return i18n.t(($) => $.game.autoBackup.failedNoAccess);
    case 'other': return i18n.t(($) => $.game.autoBackup.failed);
  }
}

let current: { bridge: BackupBridge; autoBackup: AutoBackup } | null = null;

export function getAutoBackup(): AutoBackup | null {
  const bridge = typeof window === 'undefined' ? undefined : window.formamorphDesktop?.backups;
  if (!bridge) return null;
  if (current?.bridge !== bridge) {
    current = {
      bridge,
      autoBackup: createAutoBackup({
        target: desktopTarget(bridge),
        build: writeAutoBackupInWorker,
        now: Date.now,
        failures: { read: readFailure, write: writeFailure },
        onFirstFailure: (error) => toastError(error, { headline: failureHeadline(error) }),
      }),
    };
  }
  return current.autoBackup;
}

const noSubscription = () => () => {};
const noState = () => null;

/** The auto backup's state as it changes, or null where this platform has none. */
export function useAutoBackupState(): AutoBackupState | null {
  const autoBackup = getAutoBackup();
  return useSyncExternalStore<AutoBackupState | null>(autoBackup?.subscribe ?? noSubscription, autoBackup?.getState ?? noState);
}

/** Applies the count the player left each time Settings closes. Returns the count Settings opened with. */
export function useAutoBackupsKeptOnClose(isOpen: boolean, kept: number): number {
  const [keptAtOpen, setKeptAtOpen] = useState(kept);
  const latest = useRef(kept);
  useEffect(() => { latest.current = kept; }, [kept]);
  useEffect(() => {
    if (!isOpen) return;
    const opened = latest.current;
    setKeptAtOpen(opened);
    return () => { void getAutoBackup()?.settingsClosed(opened, latest.current); };
  }, [isOpen]);
  return keptAtOpen;
}
