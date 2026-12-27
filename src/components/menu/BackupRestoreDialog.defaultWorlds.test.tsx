// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { openWorldLibrary, putWorldRecords } from '@/lib/worldLibrary';
import { BackupRestoreDialog } from './BackupRestoreDialog';

const results = vi.hoisted(() => [] as unknown[]);
vi.mock('@/lib/jsonFileWorkerUtils', async (importOriginal) => {
  const worker = await (await import('@/test/inlineJsonWorker')).inlineJsonWorker();
  return {
    ...(await importOriginal<object>()),
    ...worker,
    restoreBackupInWorker: async (...args: Parameters<typeof worker.restoreBackupInWorker>) => {
      const counts = await worker.restoreBackupInWorker(...args);
      results.push(counts);
      return counts;
    },
  };
});

beforeEach(() => { vi.stubGlobal('Blob', NodeBlob); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('shows no "exists" mark on the player’s copy of an unchanged default world, and adds it', async () => {
  const db = await openWorldLibrary();
  await putWorldRecords(db, [
    { id: 'rampage', name: 'City Rampage', sourceHash: 'h1' },
    { id: 'slime', name: 'Slime Outbreak', sourceHash: 'h2' },
  ]);
  db.close();
  const file = new Blob([JSON.stringify({
    formamorphBackup: 1,
    data: { worlds: [
      { id: 'rampage', name: 'My Rampage', sourceHash: 'h1', dirty: true },
      { id: 'slime', name: 'Old Slime', sourceHash: 'h0' },
    ] },
  })]) as File;
  render(<TooltipProvider><BackupRestoreDialog open autosaveEnabled autosavesKept={1} start={{ kind: 'restore', file }} onOpenChange={() => {}} /></TooltipProvider>);

  expect((await screen.findByText('My Rampage')).closest('label')).not.toHaveTextContent(/exists/i);
  expect(screen.getByText('Old Slime').closest('label')).toHaveTextContent(/exists/i);

  fireEvent.click(screen.getByRole('button', { name: /^restore/i }));
  await waitFor(() => expect(results).toEqual([
    expect.objectContaining({ worlds: { added: 1, overwritten: 0, skipped: 1 } }),
  ]));
});
