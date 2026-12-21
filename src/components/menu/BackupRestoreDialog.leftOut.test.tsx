// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { refuseReads } from '@/test/idbRefusal';
import type { BackupSelection } from '@/lib/backupWrite';

const download = vi.hoisted(() => ({ downloadBlob: vi.fn(async (_file: Blob, _name: string) => true) }));
vi.mock('@/lib/downloadBlob', () => download);
// The worker's own op, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => {
  const { runJsonFileOp } = await import('@/lib/jsonFileOps');
  return {
    buildBackupInWorker: (selection: BackupSelection, exportedAt: string) => runJsonFileOp({ op: 'buildBackup', selection, exportedAt }),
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

async function seed(library: { worlds?: string[]; saves?: string[] }) {
  const db = await STORE_TARGETS.worlds.open();
  await clear(db, [...db.objectStoreNames]);
  await STORE_TARGETS.worlds.write(db, (library.worlds ?? []).map((id) => ({ id, name: id, data: {} })));
  db.close();
  await clear(await initDB(), [STORE_NAME]);
  for (const id of library.saves ?? []) await copySaveRecord({ id, name: id } as unknown as SaveRecord);
}

const openBackup = () =>
  render(<TooltipProvider><BackupRestoreDialog open start={{ kind: 'backup' }} onOpenChange={() => {}} /></TooltipProvider>);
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
      { headline: "Backup failed: The app can't read any of the items you selected." },
    ));
    expect(download.downloadBlob).not.toHaveBeenCalled();
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)).toBeNull();
    expect(screen.getByText('Lost Fen')).toBeInTheDocument();
    await waitFor(() => expect(saveButton()).toBeEnabled());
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
