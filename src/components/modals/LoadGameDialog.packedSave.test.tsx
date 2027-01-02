// Must load before importing anything that opens IndexedDB.
import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toastTexts } from '@/test/toastText';

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn(), warning: vi.fn() }));
vi.mock('react-toastify', () => ({ toast, ToastContainer: () => null }));
// The worker's own ops, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => ({ ...await (await import('@/test/inlineJsonWorker')).inlineJsonWorker(), terminateWorker: vi.fn() }));
const downloadBlob = vi.hoisted(() => vi.fn<(blob: Blob, name: string) => void>());
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob }));
vi.mock('../../services/WorldStorageService', () => ({
  default: { getWorldMetadata: () => Promise.resolve([{ id: 'fixture-world', name: 'Fixture World' }]) },
}));

import { deleteSaveRecord, getAllSaveRecords, putSaveRecord } from './dbUtils';
import { LoadGameDialog } from './LoadGameDialog';
import { decode, storedText } from '@/test/saveFixtures/stored';
import { APP_VERSION } from '@/lib/version';
import type { SaveRecord } from '@/types';

/** A save with every field set: two rollback states, an Action List and an Opening Record. */
const save = { ...decode<SaveRecord>(storedText('written/full.json')), id: 's1', name: 'Harbor Night', worldId: 'fixture-world', version: APP_VERSION };

beforeEach(async () => {
  Object.values(toast).forEach((f) => f.mockClear());
  downloadBlob.mockClear();
  for (const { id } of await getAllSaveRecords()) await deleteSaveRecord(id);
  await putSaveRecord(save);
});

/** Export the stored save from the dialog, and give back the file's text. */
async function exportSave(): Promise<string> {
  render(<LoadGameDialog open onOpenChange={() => {}} current={{ id: 'fixture-world', name: 'Fixture World' }} onLoad={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Export save “Harbor Night”' }));
  await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(1));
  const [blob, name] = downloadBlob.mock.calls[0];
  expect(name).toBe('Harbor Night.json');
  return blob.text();
}

const importText = (text: string) => fireEvent.change(document.getElementById('save-upload')!, {
  target: { files: [new File([text], 'harbor.json', { type: 'application/json' })] },
});

describe('a save file', () => {
  it('holds a packed save, and imports as the playthrough it was exported from', async () => {
    const text = await exportSave();
    expect(JSON.parse(text)).toMatchObject({ formamorphKind: 'save', stateHistory: null, packedHistory: expect.any(Array) as unknown });

    importText(text);
    await waitFor(async () => expect(await getAllSaveRecords()).toHaveLength(2));

    const records = await getAllSaveRecords();
    const stored = records.find(({ id }) => id === 's1')!;
    const imported = records.find(({ id }) => id !== 's1')!;
    expect(stored.stateHistory).toHaveLength(2);
    expect({ ...imported, id: 's1' }).toEqual(stored);
  });

  it('with a damaged history is an invalid save file, and nothing is stored', async () => {
    const file = JSON.parse(await exportSave()) as Record<string, unknown>;
    importText(JSON.stringify({ ...file, packedHistory: [{ n: 3 }] }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't import harbor.json.This isn't a valid save file.View Details →"]);
    expect((await getAllSaveRecords()).map(({ id }) => id)).toEqual(['s1']);
  });
});
