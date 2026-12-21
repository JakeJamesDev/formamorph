import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AutoBackupState } from '@/lib/autoBackup/autoBackup';
import { BACKUP_REMINDER_KEY, resetBackupReminderForTests, restartBackupReminder } from '@/lib/backupReminder';
import { raiseLibraryWrite } from '@/lib/libraryWriteSignal';
import { setMenuCornerSlot } from '@/lib/menuCornerSlot';
import { BackupReminderHost } from './BackupReminder';

const app = vi.hoisted(() => ({
  kept: 2,
  libraryReady: true,
  hasContent: true as boolean | Error,
  /** The auto backup's state, or null on the web. */
  state: null as Partial<AutoBackupState> | null,
}));
vi.mock('@/contexts/SettingsContext', () => ({ useSettings: () => ({ autoBackupsKept: app.kept }) }));
vi.mock('@/contexts/LibraryStoreContext', () => ({ useLibraryStore: () => ({ libraryReady: app.libraryReady }) }));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  probeAutoBackupInWorker: () => (app.hasContent instanceof Error
    ? Promise.reject(app.hasContent)
    : Promise.resolve({ hasContent: app.hasContent, skipped: 0 })),
}));
vi.mock('@/lib/autoBackup/appAutoBackup', () => ({
  useBackupReminderPlace: () => (!app.state ? 'browser' : app.state.kind === 'app' ? 'app' : null),
}));

const DAY = 24 * 60 * 60 * 1000;
const START = new Date('2026-12-01T10:00:00.000Z').getTime();
const onBackUp = vi.fn();
const host = (held = false) => <BackupReminderHost held={held} onBackUp={onBackUp} />;
const card = () => screen.queryByRole('region', { name: 'Backup Reminder' });
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** The app opened again after `ms`: only the stored time remains. */
async function relaunchAfter(ms: number) {
  cleanup();
  resetBackupReminderForTests();
  vi.setSystemTime(Date.now() + ms);
  const view = render(host());
  await pass(0);
  return view;
}

let slot: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ now: START });
  localStorage.clear();
  resetBackupReminderForTests();
  onBackUp.mockClear();
  Object.assign(app, { kept: 2, libraryReady: true, hasContent: true, state: null });
  slot = document.body.appendChild(document.createElement('div'));
  setMenuCornerSlot(slot);
});
afterEach(() => {
  cleanup();
  setMenuCornerSlot(null);
  slot.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the backup reminder', () => {
  it('shows 7 days after the first launch, and not before', async () => {
    render(host());
    await relaunchAfter(7 * DAY - 1000);
    expect(card()).not.toBeInTheDocument();
    await relaunchAfter(1000);
    expect(card()).toHaveTextContent('Your browser can clear your worlds and saves.');
  });

  it('shows once the 7 days pass with the app open', async () => {
    render(host());
    await pass(7 * DAY - 1000);
    expect(card()).not.toBeInTheDocument();
    await pass(1000);
    expect(card()).toBeInTheDocument();
  });

  it('shows after a sleep that stopped the timers', async () => {
    render(host());
    await pass(DAY);
    vi.setSystemTime(START + 8 * DAY);
    await pass(DAY / 24);
    expect(card()).toBeInTheDocument();
  });

  it('hides once another tab restarts the 7 days', async () => {
    render(host());
    await relaunchAfter(8 * DAY);
    localStorage.setItem(BACKUP_REMINDER_KEY, String(Date.now()));
    act(() => { window.dispatchEvent(new StorageEvent('storage', { key: BACKUP_REMINDER_KEY })); });
    expect(card()).not.toBeInTheDocument();
  });

  it('hides for 7 days when the player asks for a later reminder, across launches', async () => {
    render(host());
    await relaunchAfter(9 * DAY);
    fireEvent.click(screen.getByRole('button', { name: 'Remind Me in 7 Days' }));
    expect(card()).not.toBeInTheDocument();
    await relaunchAfter(7 * DAY - 1000);
    expect(card()).not.toBeInTheDocument();
    await relaunchAfter(1000);
    expect(card()).toBeInTheDocument();
  });

  it('stays when Back Up saves no file, and hides for 7 days once a backup is saved', async () => {
    render(host());
    await relaunchAfter(7 * DAY);
    fireEvent.click(screen.getByRole('button', { name: 'Back Up' }));
    expect(onBackUp).toHaveBeenCalledOnce();
    expect(card()).toBeInTheDocument();
    act(() => restartBackupReminder());
    expect(card()).not.toBeInTheDocument();
    await pass(7 * DAY);
    expect(card()).toBeInTheDocument();
  });

  it('never shows while the setting is Off', async () => {
    app.kept = 0;
    render(host());
    const view = await relaunchAfter(8 * DAY);
    expect(card()).not.toBeInTheDocument();
    app.kept = 1;
    view.rerender(host());
    await pass(0);
    expect(card()).toBeInTheDocument();
  });

  it('never shows while there is nothing to back up, and shows once there is', async () => {
    app.hasContent = false;
    render(host());
    await relaunchAfter(8 * DAY);
    expect(card()).not.toBeInTheDocument();
    app.hasContent = true;
    act(() => raiseLibraryWrite());
    await pass(0);
    expect(card()).toBeInTheDocument();
  });

  it('stays hidden when the library cannot be read', async () => {
    app.hasContent = new Error('store failed');
    render(host());
    await relaunchAfter(8 * DAY);
    expect(card()).not.toBeInTheDocument();
  });

  it.each([
    ['shows on Android 10 and older, naming the uninstall', { kind: 'app' as const }, 'Uninstalling the app deletes your worlds'],
    ['stays hidden where auto backups outlive the app', { kind: 'shared' as const }, null],
    ['stays hidden until the backup folder is known', {}, null],
  ])('%s', async (_name, state, text) => {
    app.state = state;
    render(host());
    await relaunchAfter(8 * DAY);
    if (text) expect(card()).toHaveTextContent(text);
    else expect(card()).not.toBeInTheDocument();
  });

  it('waits while it is held, and for the bundled worlds', async () => {
    app.libraryReady = false;
    render(host());
    const view = await relaunchAfter(8 * DAY);
    expect(card()).not.toBeInTheDocument();
    app.libraryReady = true;
    view.rerender(host(true));
    await pass(0);
    expect(card()).not.toBeInTheDocument();
    view.rerender(host());
    await pass(0);
    expect(card()).toBeInTheDocument();
  });

  it('keeps the card away for the page when storage refuses the record', async () => {
    render(host());
    await relaunchAfter(8 * DAY);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); });
    fireEvent.click(screen.getByRole('button', { name: 'Remind Me in 7 Days' }));
    expect(card()).not.toBeInTheDocument();
  });

  it('starts the 7 days again after the clock moves back', async () => {
    localStorage.setItem(BACKUP_REMINDER_KEY, String(START + 300 * DAY));
    render(host());
    await relaunchAfter(7 * DAY);
    expect(card()).toBeInTheDocument();
  });
});
