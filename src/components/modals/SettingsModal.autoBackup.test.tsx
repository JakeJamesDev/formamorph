// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SettingsProvider } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { AutoBackupStarter } from '@/components/AutoBackupStarter';
import type { BackupBridge } from '@/lib/imageGen/desktop';
import { backupName, parseBackupName } from '../../../electron/backupName.cjs';
import { SettingsModal } from './SettingsModal';

const library = vi.hoisted(() => ({ libraryReady: true }));
vi.mock('@/contexts/LibraryStoreContext', () => ({ useLibraryStore: () => library }));
vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/embeddingWorkerClient')>(),
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));

// The probe reads IndexedDB in a worker, which jsdom has none of. Every backup here is fresh, so none is written.
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/lib/jsonFileWorkerUtils')>(),
  probeAutoBackupInWorker: () => Promise.resolve({ hasContent: true, skipped: 0, wiped: false }),
}));

const toasts = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('@/lib/linkToast', async (importOriginal) => ({ ...await importOriginal<typeof import('@/lib/linkToast')>(), ...toasts }));

const OWN = 'aaaaaaaaaaaa';
const HOUR = 60 * 60 * 1000;
const FOLDER = 'C:\\Users\\user\\Documents\\Formamorph\\Backups';
const desktop = window as unknown as { formamorphDesktop?: { backups: BackupBridge } };

/** The desktop shell with this many backups, the newest an hour old, so none is due. */
function withBackups(count: number) {
  const files = new Set(Array.from({ length: count }, (_, n) => backupName(OWN, Date.now() - (n * 24 + 1) * HOUR)));
  const bridge: BackupBridge = {
    info: async () => ({ folder: FOLDER, installId: OWN }),
    list: async () => [...files].map((name) => ({ name, time: parseBackupName(name)!.time, size: 1 })),
    begin: async () => 1,
    write: async () => {},
    commit: async () => {},
    discard: async () => {},
    clearTemps: async () => {},
    marks: async () => ({ held: null, partials: [], releaseDue: false }),
    setMarks: async () => {},
    read: async () => new Uint8Array(),
    remove: async (name) => { files.delete(name); },
  };
  desktop.formamorphDesktop = { backups: bridge };
  return files;
}

const app = (isOpen: boolean) => (
  <ThemeProvider>
    <SettingsProvider>
      <AutoBackupStarter />
      {/* As in play: no Backup & Restore row. */}
      <SettingsModal isOpen={isOpen} onOpenChange={() => {}} forcedMode="simple" initialTab="data" />
    </SettingsProvider>
  </ThemeProvider>
);

const slider = () => within(document.getElementById('autoBackupsKept')!).getByRole('slider');
const press = (key: string, times: number) => { for (let n = 0; n < times; n += 1) fireEvent.keyDown(slider(), { key }); };

beforeEach(() => {
  localStorage.clear();
  library.libraryReady = true;
});
afterEach(() => {
  delete desktop.formamorphDesktop;
  vi.restoreAllMocks();
  toasts.toastError.mockClear();
});

describe('Auto Backups Kept in Settings', () => {
  it('shows the folder and the last backup during a game, with no Backup & Restore row', async () => {
    withBackups(1);
    render(app(true));
    expect(await screen.findByText(`Backup folder: ${FOLDER}`)).toBeInTheDocument();
    expect(screen.getByText(/^Last auto backup: /)).toBeInTheDocument();
    expect(slider()).toHaveAttribute('aria-valuenow', '2');
    expect(screen.queryByText('Backup & Restore')).not.toBeInTheDocument();
  });

  it('is the reminder checkbox on the web: Off stores 0, on stores the default count, any count reads as on', () => {
    localStorage.setItem('FORMAMORPH_autoBackupsKept', '7');
    render(app(true));
    const checkbox = screen.getByRole('checkbox', { name: 'Backup Reminder' });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(localStorage.getItem('FORMAMORPH_autoBackupsKept')).toBe('0');
    fireEvent.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(localStorage.getItem('FORMAMORPH_autoBackupsKept')).toBe('2');
    expect(document.getElementById('autoBackupsKept')).toBeNull();
    expect(screen.queryByText(/^Backup folder: /)).not.toBeInTheDocument();
    expect(screen.queryByText('No auto backups yet')).not.toBeInTheDocument();
    expect(screen.queryByText(/when you close Settings/)).not.toBeInTheDocument();
  });

  it('waits for the bundled worlds before it reads or writes', async () => {
    withBackups(1);
    library.libraryReady = false;
    const { rerender } = render(app(true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText(/^Backup folder: /)).not.toBeInTheDocument();
    library.libraryReady = true;
    rerender(app(true));
    expect(await screen.findByText(/^Backup folder: /)).toBeInTheDocument();
  });

  it('warns while the count is lower, and deletes only once Settings closes', async () => {
    localStorage.setItem('FORMAMORPH_autoBackupsKept', '7');
    const files = withBackups(5);
    const { rerender } = render(app(true));
    await screen.findByText(/^Last auto backup: /);
    press('ArrowLeft', 4);
    expect(await screen.findByText('Deletes your 2 oldest auto backups when you close Settings')).toBeInTheDocument();
    press('ArrowLeft', 3);
    expect(slider()).toHaveAttribute('aria-valuenow', '0');
    expect(screen.queryByText(/when you close Settings/)).not.toBeInTheDocument();
    press('ArrowRight', 3);
    expect(files.size).toBe(5);

    rerender(app(false));
    await waitFor(() => expect(files.size).toBe(3));
  });

  it('deletes nothing when Settings closes on an untouched count', async () => {
    const files = withBackups(7);
    const { rerender } = render(app(true));
    await screen.findByText(/^Last auto backup: /);
    expect(screen.queryByText(/when you close Settings/)).not.toBeInTheDocument();
    rerender(app(false));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(files.size).toBe(7);
  });

  it.each([
    ["Error invoking remote method 'backup-write': Error: ENOSPC: no space left on device, write", /failed on .*: the disk is full$/],
    ["Error invoking remote method 'backup-list': Error: EPERM: operation not permitted, scandir", /failed on .*: the app can't save to this folder$/],
    ["Error invoking remote method 'backup-write': Error: Something else", /failed on .*: Something else$/],
  ])('says why the last backup failed: %s', async (message, shown) => {
    localStorage.setItem('FORMAMORPH_autoBackupFailure', JSON.stringify({ at: Date.now(), message }));
    withBackups(1);
    render(app(true));
    expect(await screen.findByText(shown)).toBeInTheDocument();
  });

  it('says that the app closed before the last backup ended', async () => {
    localStorage.setItem('FORMAMORPH_autoBackupFailure', JSON.stringify({ at: Date.now(), message: '', interrupted: 1 }));
    withBackups(1);
    render(app(true));
    expect(await screen.findByText(/^Auto backup on .* didn't finish because the app closed$/)).toBeInTheDocument();
  });

  it('toasts a failed startup backup once, and not again after a restart', async () => {
    const denied = () => {
      withBackups(1);
      desktop.formamorphDesktop!.backups.list = () => Promise.reject(new Error('EPERM: operation not permitted, scandir'));
    };
    denied();
    const first = render(app(true));
    expect(await screen.findByText(/: the app can't save to this folder$/)).toBeInTheDocument();
    expect(toasts.toastError).toHaveBeenCalledExactlyOnceWith(
      expect.any(Error), { headline: "The auto backup of your data failed because the app can't save to the backup folder." },
    );
    first.unmount();

    // A new bridge is a new launch.
    denied();
    const before = localStorage.getItem('FORMAMORPH_autoBackupFailure');
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + HOUR);
    render(app(true));
    await waitFor(() => expect(localStorage.getItem('FORMAMORPH_autoBackupFailure')).not.toBe(before));
    expect(toasts.toastError).toHaveBeenCalledTimes(1);
  });
});
