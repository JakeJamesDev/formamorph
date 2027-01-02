import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { backupName } from '../../../electron/backupName.cjs';
import { createAutoBackup } from '@/lib/autoBackup/autoBackup';
import { fakeBackupFolder } from '@/test/fakeBackupFolder';
import { BackupRestoreButtons, BackupRestoreDialog, type BackupStart, type RestoreSource } from './BackupRestoreDialog';

const backup = vi.hoisted(() => ({ readBackupIndex: vi.fn(), analyzeBackup: vi.fn(), restoreBackup: vi.fn() }));
vi.mock('@/lib/backup', async (importOriginal) => ({ ...(await importOriginal<object>()), ...backup }));
const auto = vi.hoisted(() => ({ source: null as unknown }));
vi.mock('@/lib/autoBackup/appAutoBackup', () => ({ getAutoBackup: () => auto.source }));
// No wait in the tests of other behavior. The two double-click tests put the real one back.
const guard = vi.hoisted(() => ({ ms: 0, real: 0 }));
vi.mock('@/lib/useLingering', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/useLingering')>();
  guard.real = real.DOUBLE_CLICK_GUARD_MS;
  return { ...real, get DOUBLE_CLICK_GUARD_MS() { return guard.ms; } };
});
const toasts = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('@/lib/linkToast', () => toasts);

const FOLDER = 'C:\\Users\\user\\Documents\\Formamorph\\Backups';
const fileAt = (day: number, size: number) => {
  const time = Date.UTC(2026, 11, day, 12);
  return { name: backupName('aaaaaaaaaaaa', time), time, size };
};
const [NEW, OLD] = [fileAt(20, 311_000_000), fileAt(18, 1_240_000_000)];

let source: { [K in keyof RestoreSource]: ReturnType<typeof vi.fn> };
beforeEach(() => {
  guard.ms = 0;
  source = {
    restoreList: vi.fn(async () => ({ backups: [NEW, OLD], folder: FOLDER })),
    read: vi.fn(async (name: string) => new Blob([name])),
    undisturbed: vi.fn((task: () => unknown) => task()),
    restore: vi.fn((run: () => unknown) => run()),
  };
  auto.source = source;
  backup.readBackupIndex.mockResolvedValue({ data: {} });
  backup.analyzeBackup.mockResolvedValue([{ category: 'entities', fresh: [{ id: 'mara', label: 'Mara', images: 0 }], conflicts: [], overLimit: [] }]);
  backup.restoreBackup.mockResolvedValue({});
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const open = (start: BackupStart) => {
  const onOpenChange = vi.fn();
  render(<TooltipProvider><BackupRestoreDialog open autosaveEnabled autosavesKept={1} start={start} onOpenChange={onOpenChange} /></TooltipProvider>);
  return onOpenChange;
};
const rows = () => screen.getAllByRole('button').map((button) => button.textContent ?? '').filter((text) => text.includes('2026'));
const pickFile = (name: string) => {
  const input = document.querySelector('input[type="file"]')!;
  fireEvent.change(input, { target: { files: [new File(['{}'], name)] } });
};

describe('restoring an auto backup', () => {
  it('lists them in order with date and size, and names the folder', async () => {
    open({ kind: 'restoreList' });
    await screen.findByText('311 MB');
    expect(rows()).toEqual([expect.stringMatching(/^Dec 20, 2026.*311 MB$/), expect.stringMatching(/^Dec 18, 2026.*1\.2 GB$/)]);
    expect(screen.getByText(/^Auto backups are in/)).toHaveTextContent(FOLDER);
    expect(screen.getByRole('button', { name: 'Restore' })).toBeDisabled();
  });

  it('gives the double click that opened it no row to land on', async () => {
    guard.ms = guard.real;
    open({ kind: 'restoreList' });
    // The longest gap Windows counts as a double click, at its default setting.
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    expect(source.restoreList).toHaveBeenCalledTimes(1);
    expect(rows()).toEqual([]);
    expect(await screen.findByText('311 MB')).toBeInTheDocument();
  });

  it('restores the picked one through the choose step, with auto backups held off', async () => {
    let inside = false;
    source.restore.mockImplementation(async (run: () => Promise<unknown>) => { inside = true; await run(); inside = false; });
    backup.restoreBackup.mockImplementation(async () => { expect(inside).toBe(true); });
    open({ kind: 'restoreList' });
    fireEvent.click((await screen.findByText('1.2 GB')).closest('button')!);

    expect(await screen.findByText('Mara')).toBeInTheDocument();
    expect(source.read).toHaveBeenCalledExactlyOnceWith(OLD.name);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(await screen.findByText('Backup restored. Reloading…')).toBeInTheDocument();
    expect(backup.restoreBackup).toHaveBeenCalledTimes(1);
  });

  it('says why a backup could not be read, then shows the list again', async () => {
    const damaged = new Error('This backup file is damaged or incomplete.');
    backup.readBackupIndex.mockRejectedValueOnce(damaged);
    const onOpenChange = open({ kind: 'restoreAuto', name: NEW.name });
    fireEvent.click((await screen.findByText('1.2 GB')).closest('button')!);
    expect(toasts.toastError).toHaveBeenCalledExactlyOnceWith(damaged, 'Failed to read the backup');
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(await screen.findByText('Mara')).toBeInTheDocument();
  });

  it('gives a double click nothing to land on when a read fails at once', async () => {
    guard.ms = guard.real;
    backup.readBackupIndex.mockRejectedValueOnce(new Error('damaged'));
    const onOpenChange = open({ kind: 'restoreAuto', name: NEW.name });
    await waitFor(() => expect(backup.readBackupIndex).toHaveBeenCalledTimes(1));
    // The longest gap Windows counts as a double click, at its default setting.
    await new Promise((resolve) => { setTimeout(resolve, 500); });
    expect(source.restoreList).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(await screen.findByText('311 MB')).toBeInTheDocument();
  });

  it('keeps the file picker when the folder is empty or cannot be read', async () => {
    source.restoreList.mockResolvedValueOnce({ backups: [], folder: null });
    open({ kind: 'restoreList' });
    expect(await screen.findByText('No auto backups found')).toBeInTheDocument();
    expect(screen.getByText(/^Auto backups are in/)).not.toBeVisible();
    cleanup();

    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    source.restoreList.mockRejectedValueOnce(new Error('EPERM'));
    open({ kind: 'restoreList' });
    expect(await screen.findByText(/can't read the backup folder/)).toBeInTheDocument();
    pickFile('formamorph-backup-2026-12-01.json.gz');
    expect(await screen.findByText('Mara')).toBeInTheDocument();
    expect(source.undisturbed).not.toHaveBeenCalled();
  });

  it('holds rotation off an auto backup picked as a file', async () => {
    open({ kind: 'restoreList' });
    await screen.findByText('311 MB');
    pickFile(OLD.name);
    expect(await screen.findByText('Mara')).toBeInTheDocument();
    expect(source.undisturbed).toHaveBeenCalledTimes(1);
  });
});

describe('the held backup', () => {
  it('stays after a restore while the newest backup is partial', async () => {
    const folder = fakeBackupFolder([OLD.name, NEW.name]);
    Object.assign(folder.marks, { held: OLD.name, partials: [NEW.name] });
    auto.source = createAutoBackup({
      target: folder.target,
      build: async () => ({ wrote: true, skipped: 0 }),
      probe: async () => ({ hasContent: true, skipped: 0, wiped: false }),
      now: () => NEW.time,
      failures: { read: () => null, write: () => {} },
      unstored: { read: () => null, write: () => {} },
      onFirstFailure: () => {},
    });
    open({ kind: 'restoreList' });
    fireEvent.click((await screen.findByText(/^Dec 18, 2026/)).closest('button')!);
    await screen.findByText('Mara');
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await screen.findByText('Backup restored. Reloading…');
    expect(folder.marks).toEqual({ held: OLD.name, partials: [NEW.name], releaseDue: true });
  });
});

describe('the Restore button', () => {
  it('opens the list where there are auto backups, and the file picker elsewhere', () => {
    const picker = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    const onStart = vi.fn();
    render(<BackupRestoreButtons onStart={onStart} backUpLabel="Back Up" restoreLabel="Restore" />);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(onStart).toHaveBeenCalledExactlyOnceWith({ kind: 'restoreList' });
    expect(picker).not.toHaveBeenCalled();

    auto.source = null;
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(picker).toHaveBeenCalledTimes(1);
    picker.mockRestore();
  });
});
