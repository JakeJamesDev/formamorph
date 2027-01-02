/**
 * The app's one auto backup, on the target this platform has. Null where there is none.
 */
import { Capacitor } from '@capacitor/core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { currentCustomMascots } from '@/components/formaquestion/useHelpSettings';
import { i18n } from '@/i18n/instance';
import { probeAutoBackupInWorker, writeAutoBackupInWorker } from '@/lib/jsonFileWorkerUtils';
import { toastError } from '@/lib/linkToast';
import { DeleteFailure, SkippedRows, createAutoBackup, type AutoBackup, type AutoBackupState, type BackupFailure, type UnstoredMarks } from './autoBackup';
import type { BackupBridge } from '@/lib/imageGen/desktop';
import { androidTarget } from './androidTarget';
import { desktopTarget } from './desktopTarget';
import type { BackupTarget } from './target';

const FAILURE_KEY = 'FORMAMORPH_autoBackupFailure';

function readFailure(): BackupFailure | null {
  try {
    const stored = JSON.parse(localStorage.getItem(FAILURE_KEY) ?? 'null') as Partial<BackupFailure> | null;
    return typeof stored?.at === 'number' && typeof stored.message === 'string' 
      ? {
        at: stored.at,
        message: stored.message,
        ...(stored.deleting === true && { deleting: true }),
        ...(typeof stored.skipped === 'number' && { skipped: stored.skipped }),
        ...(typeof stored.interrupted === 'number' && { interrupted: stored.interrupted }),
      }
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

const UNSTORED_KEY = 'FORMAMORPH_autoBackupUnstored';

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.every((name) => typeof name === 'string');

function readUnstored(): UnstoredMarks | null {
  try {
    const stored = JSON.parse(localStorage.getItem(UNSTORED_KEY) ?? 'null') as Partial<UnstoredMarks> | null;
    return stored && {
      partials: isNames(stored.partials) ? stored.partials : [],
      sinceLoss: isNames(stored.sinceLoss) ? stored.sinceLoss : null,
    };
  } catch {
    return null;
  }
}

function writeUnstored(unstored: UnstoredMarks | null): void {
  try {
    if (unstored) localStorage.setItem(UNSTORED_KEY, JSON.stringify(unstored));
    else localStorage.removeItem(UNSTORED_KEY);
  } catch {
    // With no room here either, it is known for this launch only.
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
  if (error instanceof SkippedRows) return i18n.t(($) => $.game.autoBackup.failedSkipped, { count: error.count });
  switch (backupFailureKind(error instanceof Error ? error.message : String(error))) {
    case 'diskFull': return i18n.t(($) => $.game.autoBackup.failedDiskFull);
    case 'noAccess': return i18n.t(($) => $.game.autoBackup.failedNoAccess);
    case 'other': return i18n.t(($) => $.game.autoBackup.failed);
  }
}

let current: { bridge: BackupBridge | 'android'; autoBackup: AutoBackup } | null = null;

/** The target this platform has: the desktop bridge, Android's files, or none (web). */
function platformTarget(): { key: BackupBridge | 'android'; make: () => BackupTarget } | null {
  const bridge = typeof window === 'undefined' ? undefined : window.formamorphDesktop?.backups;
  if (bridge) return { key: bridge, make: () => desktopTarget(bridge) };
  if (Capacitor.getPlatform() === 'android') return { key: 'android', make: androidTarget };
  return null;
}

export function getAutoBackup(): AutoBackup | null {
  const platform = platformTarget();
  if (!platform) return null;
  if (current?.bridge !== platform.key) {
    current = {
      bridge: platform.key,
      autoBackup: createAutoBackup({
        target: platform.make(),
        // Read here, so each attempt takes the Mascots of its own moment.
        build: (exportedAt, sink, leaveOut) => writeAutoBackupInWorker(exportedAt, sink, leaveOut, currentCustomMascots()),
        probe: probeAutoBackupInWorker,
        now: Date.now,
        failures: { read: readFailure, write: writeFailure },
        unstored: { read: readUnstored, write: writeUnstored },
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

/** Where the player's data is kept when no auto backup outlives it: a browser, or an app that deletes its backups with it. */
export type BackupReminderPlace = 'browser' | 'app';

/** Where the download reminder applies on this platform. Null where auto backups outlive the app, and until that is known. */
export function useBackupReminderPlace(): BackupReminderPlace | null {
  const state = useAutoBackupState();
  if (!state) return 'browser';
  return state.kind === 'app' ? 'app' : null;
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
