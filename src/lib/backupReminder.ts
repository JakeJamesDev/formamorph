/**
 * When the download reminder is due: 7 days after the later of the first launch, the last manual backup and the
 * last dismiss. Each of them happens after the ones before it, so one stored time holds the latest.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';

export const BACKUP_REMINDER_KEY = 'FORMAMORPH_backupReminderFrom';
export const BACKUP_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;
// A timer can pause while the device sleeps, so the clock is read again at least this often.
const RECHECK_MS = 60 * 60 * 1000;

const listeners = new Set<() => void>();
// This page's own time, kept when storage refuses the write.
let fromThisPage: number | null = null;

function countedFrom(): number | null {
  try {
    const stored = Number(localStorage.getItem(BACKUP_REMINDER_KEY) ?? Number.NaN);
    if (Number.isFinite(stored)) return Math.max(stored, fromThisPage ?? stored);
  } catch {
    // Storage refused: use the page's own time.
  }
  return fromThisPage;
}

/** Start the 7 days again: the player saved a backup, or asked to be reminded later. */
export function restartBackupReminder(): void {
  fromThisPage = Date.now();
  try {
    localStorage.setItem(BACKUP_REMINDER_KEY, String(fromThisPage));
  } catch {
    // The page's own time lasts until the page closes.
  }
  for (const listener of [...listeners]) listener();
}

/** Start the 7 days on the first launch. A time in the future, from a clock since put right, starts them again. */
export function startBackupReminder(): void {
  const from = countedFrom();
  if (from === null || from > Date.now()) restartBackupReminder();
}

/** Forgets this page's own time, as a new page load would. */
export function resetBackupReminderForTests(): void {
  fromThisPage = null;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab's backup or dismiss counts here too.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Whether the 7 days have passed. Turns true while the app is open, too. */
export function useBackupReminderDue(): boolean {
  const from = useSyncExternalStore(subscribe, countedFrom, () => null);
  const [passedFor, setPassedFor] = useState<number | null>(null);
  useEffect(() => {
    if (from === null) return;
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const left = from + BACKUP_REMINDER_MS - Date.now();
      if (left <= 0) setPassedFor(from);
      else timer = setTimeout(check, Math.min(left, RECHECK_MS));
    };
    check();
    return () => clearTimeout(timer);
  }, [from]);
  return from !== null && passedFor === from;
}
