// The harness mocks the main menu, so it is imported before anything that imports the App.
import { renderAppShell, type AppShellOptions } from '@/test/appShell';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackupFile, BackupTarget } from '@/lib/autoBackup/target';
import type { StoredEntityRecord } from '@/services/EntityStorageService';
import { backupName } from '../electron/backupName.cjs';

// WebGL rendering is outside what jsdom runs.
vi.mock('@/views/VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

// The intro animates a canvas jsdom cannot draw; this stand-in ends when the test says, once the library is ready.
vi.mock('@/components/IntroSequence', () => ({
  IntroSequence: ({ ready, onComplete }: { ready?: boolean; onComplete: () => void }) => (
    <button type="button" data-testid="intro" disabled={!ready} onClick={onComplete}>End Intro</button>
  ),
}));

// The real module over a folder in memory. The probe runs here, since jsdom has no worker.
const folder = vi.hoisted(() => ({ files: [] as BackupFile[], list: null as (() => Promise<BackupFile[]>) | null, current: null as unknown }));
vi.mock('@/lib/autoBackup/appAutoBackup', async (original) => {
  const { useSyncExternalStore } = await import('react');
  const { createAutoBackup } = await import('@/lib/autoBackup/autoBackup');
  const { probeAutoBackup } = await import('@/lib/backupWrite');
  const make = () => createAutoBackup({
    target: {
      info: async () => ({ folder: 'C:\\Backups', installId: 'aaaaaaaaaaaa', kind: 'shared' }),
      list: () => folder.list?.() ?? Promise.resolve(folder.files),
      write: async () => true,
      read: async () => new Blob(),
      remove: async () => {},
      clearTemps: async () => {},
      marks: async () => ({ held: null, partials: [], releaseDue: false }),
      setMarks: async () => {},
    } satisfies BackupTarget,
    build: async () => ({ wrote: true, skipped: 0 }),
    probe: probeAutoBackup,
    now: Date.now,
    failures: { read: () => null, write: () => {} },
    unstored: { read: () => null, write: () => {} },
    onFirstFailure: () => {},
  });
  const get = () => (folder.current ??= make()) as ReturnType<typeof make>;
  return {
    ...await original<object>(),
    getAutoBackup: get,
    useAutoBackupState: () => useSyncExternalStore(get().subscribe, get().getState),
  };
});
const backup = vi.hoisted(() => ({ readBackupIndex: vi.fn(async () => ({ data: {} })), analyzeBackup: vi.fn(async () => [
  { category: 'entities', fresh: [{ id: 'mara', label: 'Mara', images: 0 }], conflicts: [], overLimit: [] },
]) }));
vi.mock('@/lib/backup', async (original) => ({ ...await original<object>(), ...backup }));

const NEWEST = Date.UTC(2026, 11, 18, 12);
const backupAt = (time: number): BackupFile => ({ name: backupName('aaaaaaaaaaaa', time), time, size: 5_000_000 });

afterEach(() => {
  cleanup();
  folder.current = null;
  folder.list = null;
});

const launch = (options: AppShellOptions = {}) => {
  folder.files = [backupAt(NEWEST - 1000), backupAt(NEWEST)];
  return renderAppShell(options);
};
const OFFER = 'Restore Your Data?';
const firstStep = () => screen.queryByRole('button', { name: 'Browse Worlds' });

/** A first launch, with the intro played through. */
const firstLaunch = async () => {
  const shell = await launch({ intro: true, firstRun: true });
  const intro = await screen.findByTestId('intro');
  await waitFor(() => expect(intro).toBeEnabled());
  await shell.settle();
  expect(screen.queryByText(OFFER)).not.toBeInTheDocument();
  fireEvent.click(intro);
  return shell;
};

describe('the restore offer', () => {
  it('opens the newest backup’s choose step, and the first-run step waits until that closes', async () => {
    const shell = await firstLaunch();
    expect(await screen.findByText(OFFER)).toBeInTheDocument();
    await shell.settle();
    expect(firstStep()).toBeNull();
    const read = vi.spyOn(folder.current as { read: (name: string) => Promise<Blob> }, 'read');

    fireEvent.click(screen.getByRole('button', { name: 'Restore Backup' }));
    expect(await screen.findByText('Mara')).toBeInTheDocument();
    expect(read).toHaveBeenCalledExactlyOnceWith(backupAt(NEWEST).name);
    await shell.settle();
    expect(firstStep()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(firstStep()).not.toBeNull());
    expect(screen.queryByText(OFFER)).not.toBeInTheDocument();
  }, 20000);

  it('closes for this launch when declined', async () => {
    const shell = await launch();
    await screen.findByText(OFFER);
    fireEvent.click(screen.getByRole('button', { name: 'Not Now' }));
    await waitFor(() => expect(screen.queryByText(OFFER)).not.toBeInTheDocument());
    await shell.settle();
    expect(shell.surfaces().dialog).toBeNull();
  }, 20000);

  it('stays away from a library with anything in it', async () => {
    const shell = await launch({ entities: [{ id: 'mara', name: 'Mara', data: { name: 'Mara' } } as unknown as StoredEntityRecord] });
    await waitFor(() => expect((folder.current as { getState: () => { startChecked: boolean } }).getState().startChecked).toBe(true));
    await shell.settle();
    expect(screen.queryByText(OFFER)).not.toBeInTheDocument();
  }, 20000);

  it('lets the other startup steps go on when the backup folder cannot be read', async () => {
    folder.list = () => Promise.reject(new Error('EPERM'));
    await firstLaunch();
    await waitFor(() => expect(firstStep()).not.toBeNull());
    expect(screen.queryByText(OFFER)).not.toBeInTheDocument();
  }, 20000);
});
