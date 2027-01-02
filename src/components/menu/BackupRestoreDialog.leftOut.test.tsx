// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { refuseReads } from '@/test/idbRefusal';
import { loseFile } from '@/test/loseFile';
import type { BackupSelection } from '@/lib/backupWrite';
import type { MascotPreset } from '@/lib/formaquestion/mascotPresets';

const download = vi.hoisted(() => ({ downloadBlob: vi.fn(async (_file: Blob, _name: string) => true) }));
vi.mock('@/lib/downloadBlob', () => download);
// The worker's own op, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    buildBackupInWorker: (selection: BackupSelection, exportedAt: string, mascots: readonly MascotPreset[]) => runJsonFileOp({ op: 'buildBackup', selection, exportedAt, mascots }),
  };
});
const toasts = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('@/lib/linkToast', () => toasts);

import { TooltipProvider } from '@/components/ui/tooltip';
import { STORE_NAME, copySaveRecord, initDB } from '@/components/modals/dbUtils';
import { BACKUP_REMINDER_KEY, resetBackupReminderForTests } from '@/lib/backupReminder';
import { STORE_TARGETS } from '@/lib/backupRestore';
import { transactionDone } from '@/lib/idb';
import { WORLD_STORE } from '@/lib/worldLibrary';
import type { SaveRecord } from '@/types';
import { BackupRestoreDialog } from './BackupRestoreDialog';

const SAVED = 'Backup saved. Keep the file somewhere safe.';

async function clear(db: IDBDatabase, stores: string[]) {
  const transaction = db.transaction(stores, 'readwrite');
  for (const store of stores) transaction.objectStore(store).clear();
  await transactionDone(transaction);
}

/** The length of each seeded Avatar's file: more than one chunk of the build's reads. A Node `Blob` survives the store's clone; jsdom's does not. */
const AVATAR_BYTES = 2_000_003;

async function seed(library: { worlds?: string[]; saves?: string[]; avatars?: string[] }) {
  const db = await STORE_TARGETS.worlds.open();
  await clear(db, [...db.objectStoreNames]);
  await STORE_TARGETS.worlds.write(db, (library.worlds ?? []).map((id) => ({ id, name: id, data: {} })));
  db.close();
  const models = await STORE_TARGETS.avatars.open();
  await clear(models, [STORE_TARGETS.avatars.store]);
  await STORE_TARGETS.avatars.write(models, (library.avatars ?? []).map((id) => ({
    id, name: id, data: { type: 'model/vrm', blob: new NodeBlob([new Uint8Array(AVATAR_BYTES)]) },
  })));
  models.close();
  await clear(await initDB(), [STORE_NAME]);
  for (const id of library.saves ?? []) await copySaveRecord({ id, name: id } as unknown as SaveRecord);
}

const openBackup = () =>
  render(<TooltipProvider><BackupRestoreDialog open autosaveEnabled autosavesKept={1} start={{ kind: 'backup' }} onOpenChange={() => {}} /></TooltipProvider>);
const saveButton = () => screen.getByRole('button', { name: 'Save backup' });

let restoreReads = () => {};
beforeEach(() => {
  localStorage.clear();
  resetBackupReminderForTests();
});
afterEach(() => {
  restoreReads();
  restoreReads = () => {};
  cleanup();
  vi.clearAllMocks();
});

describe('backing up a library with items the app can’t read', () => {
  it('counts an unreadable save before the backup, and again after it with a world that fails', async () => {
    await seed({ worlds: ['Harbor Town', 'Lost Fen'], saves: ['Turn 8', 'lost'] });
    restoreReads = refuseReads({ [STORE_NAME]: ['lost'], [WORLD_STORE]: ['Lost Fen'] });
    openBackup();

    // The world's data has not been read yet, so only the save is known.
    await screen.findByText(/can't read 1 item in your library/);
    expect(screen.getByText('Lost Fen')).toBeInTheDocument();

    fireEvent.click(saveButton());
    await screen.findByText(/^Backup saved without 2 items/);
    expect(screen.queryByText(SAVED)).toBeNull();
    expect(download.downloadBlob).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(localStorage.getItem(BACKUP_REMINDER_KEY)).not.toBeNull());
  });

  it('says the library cannot be read, and never that it is empty, when a store fails to list', async () => {
    await seed({ worlds: ['Harbor Town'] });
    const failed = vi.spyOn(STORE_TARGETS.worlds, 'open').mockRejectedValue(new Error('Connection lost'));
    const entities = vi.spyOn(STORE_TARGETS.entities, 'open').mockRejectedValue(new Error('Connection lost'));
    try {
      openBackup();
      expect(await screen.findByText("The app can't read your library. Restart the app and try again.")).toBeInTheDocument();
      expect(screen.queryByText('Nothing to back up yet')).toBeNull();
      expect(saveButton()).toBeDisabled();
    } finally {
      failed.mockRestore();
      entities.mockRestore();
    }
  });

  it('shows the plain success message and no count when everything reads', async () => {
    await seed({ worlds: ['Harbor Town'], saves: ['Turn 8'] });
    openBackup();
    await screen.findByText('Harbor Town');
    expect(screen.queryByText(/can't read/)).toBeNull();

    fireEvent.click(saveButton());
    await screen.findByText(SAVED);
  });

  it('saves no file when none of the selected items can be read, and stays on the list', async () => {
    await seed({ worlds: ['Lost Fen'] });
    restoreReads = refuseReads({ [WORLD_STORE]: ['Lost Fen'] });
    openBackup();
    await screen.findByText('Lost Fen');

    fireEvent.click(saveButton());
    await waitFor(() => expect(toasts.toastError).toHaveBeenCalledWith(
      expect.anything(),
      { headline: "Backup failed: The app can't back up any of the items you selected." },
    ));
    expect(download.downloadBlob).not.toHaveBeenCalled();
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)).toBeNull();
    expect(screen.getByText('Lost Fen')).toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toBeEnabled());
  });

  it('counts an Avatar that stops reading partway, and saves the rest', async () => {
    await seed({ worlds: ['Harbor Town'], avatars: ['Torn Coat'] });
    restoreReads = loseFile([AVATAR_BYTES], 1, NodeBlob as unknown as typeof Blob);
    openBackup();
    await screen.findByText('Torn Coat');

    fireEvent.click(saveButton());
    await screen.findByText(/^Backup saved without 1 item/);
    expect(download.downloadBlob).toHaveBeenCalledTimes(1);
  });

  it('saves no file when an Avatar that stops reading partway is all there is', async () => {
    await seed({ avatars: ['Torn Coat'] });
    restoreReads = loseFile([AVATAR_BYTES], 1, NodeBlob as unknown as typeof Blob);
    openBackup();
    await screen.findByText('Torn Coat');

    fireEvent.click(saveButton());
    await waitFor(() => expect(toasts.toastError).toHaveBeenCalledWith(
      expect.anything(),
      { headline: "Backup failed: The app can't back up any of the items you selected." },
    ));
    expect(download.downloadBlob).not.toHaveBeenCalled();
  });

  it('saves no file when the only save does not serialize', async () => {
    await seed({});
    await copySaveRecord({ id: 'huge', name: 'Turn 9000', currentState: { gameTime: 1n }, stateHistory: [] } as unknown as SaveRecord);
    openBackup();
    await screen.findByText('Turn 9000');

    fireEvent.click(saveButton());
    await waitFor(() => expect(toasts.toastError).toHaveBeenCalledWith(
      expect.anything(),
      { headline: "Backup failed: The app can't back up any of the items you selected." },
    ));
    expect(download.downloadBlob).not.toHaveBeenCalled();
  });

  it('shows the count, never an empty library, when nothing in it can be read', async () => {
    await seed({ saves: ['lost'] });
    restoreReads = refuseReads({ [STORE_NAME]: ['lost'] });
    openBackup();
    await screen.findByText(/can't read 1 item in your library/);
    expect(screen.queryByText('Nothing to back up yet')).toBeNull();
    expect(saveButton()).toBeDisabled();
  });
});
