import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { BackupBundle } from '@/lib/backup';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { SaveRecord } from '@/types';
import { toastTexts, openLatestDetails } from '@/test/toastText';

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn(), warning: vi.fn() }));
vi.mock('react-toastify', () => ({ toast, ToastContainer: () => null }));

const db = vi.hoisted(() => ({
  getAllSaveRecords: vi.fn(), deleteSaveRecord: vi.fn(), putSaveRecord: vi.fn(), copySaveRecord: vi.fn(),
  migrateLegacySaves: vi.fn(), getOrder: vi.fn(), setOrder: vi.fn(),
}));
vi.mock('./dbUtils', () => db);

const serializeJsonBlob = vi.hoisted(() => vi.fn());
vi.mock('../../lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob, terminateWorker: vi.fn() }));
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: vi.fn() }));
const worldMeta = vi.hoisted(() => ({ rows: [] as { id: string; name: string; supporterCopy?: unknown }[] }));
vi.mock('../../services/WorldStorageService', () => ({
  default: { getWorldMetadata: () => Promise.resolve(worldMeta.rows) },
}));

import { LoadGameDialog } from './LoadGameDialog';
import { SAVE_FORMAT } from '@/lib/saveFormat';
import { APP_VERSION } from '@/lib/version';

const save: SaveRecord = {
  id: 's1', name: 'Harbor Night', worldId: 'w1',
  currentState: { worldName: 'Sedge Landing', timestamp: '2026-10-01T12:00:00Z', gameTime: 0 },
} as unknown as SaveRecord;

beforeEach(() => {
  Object.values(toast).forEach((f) => f.mockClear());
  Object.values(db).forEach((f) => f.mockReset());
  serializeJsonBlob.mockReset();
  db.getAllSaveRecords.mockResolvedValue([save]);
  db.getOrder.mockResolvedValue([]);
  db.migrateLegacySaves.mockResolvedValue(undefined);
  worldMeta.rows = [{ id: 'w1', name: 'Sedge Landing' }];
});

const renderDialog = (onLoad = vi.fn()) => {
  render(<LoadGameDialog open onOpenChange={() => {}} current={{ id: 'w1', name: 'Sedge Landing' }} onLoad={onLoad} />);
  return screen.findByText('Harbor Night');
};

const expectToast = (headline: string, cause: string) => {
  expect(toastTexts(toast.error)).toEqual([`${headline}View Details →`]);
  expect(openLatestDetails(toast.error)?.details).toContain(cause);
};

describe('the folder list', () => {
  it('shows a folder of 1,000 saves with the count in the region format', async () => {
    db.getAllSaveRecords.mockResolvedValue(Array.from({ length: 1000 }, (_, index) => ({ ...save, id: `s${index}` })));
    render(<LoadGameDialog open onOpenChange={() => {}} onLoad={vi.fn()} />);

    expect(await screen.findByText(/^1,000 saves · Last played /)).toBeInTheDocument();
  });
});

describe('importing saves', () => {
  const importSave = async (...files: File[]) => {
    await renderDialog();
    fireEvent.change(document.getElementById('save-upload')!, { target: { files } });
  };

  it('points a backup to Restore', async () => {
    const backup: BackupBundle = { formamorphBackup: 1, appVersion: '3.11.1', exportedAt: '2026-09-10T12:00:00.000Z', data: { worlds: [], saves: [], entities: [], dictionaries: [], avatars: [], statTemplates: [], mascots: [], mascotImages: [] } };
    await importSave(new File([JSON.stringify(backup)], 'formamorph-backup-2026-09-10.json', { type: 'application/json' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't import formamorph-backup-2026-09-10.json.That's a backup file. Restore it in Settings, on the Data tab.View Details →"]);
  });

  it('names a file that is not JSON, and keeps the parser text in View Details', async () => {
    await importSave(new File(['{"currentState":'], 'cut.json', { type: 'application/json' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't import cut.json.This isn't a valid save file.View Details →"]);
    expect(openLatestDetails(toast.error)?.details).toMatch(/JSON/);
    expect(db.putSaveRecord).not.toHaveBeenCalled();
  });

  it('names the file when storage is full', async () => {
    db.putSaveRecord.mockRejectedValue(Object.assign(new Error('Encountered full disk'), { name: 'QuotaExceededError' }));
    await importSave(new File([JSON.stringify(save)], 'harbor.json', { type: 'application/json' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't import harbor.json.The storage is full.View Details →"]);
    expect(openLatestDetails(toast.error)?.details).toContain('Encountered full disk');
  });

  it('stores a released save’s memory changes as the text edit layer only', async () => {
    db.putSaveRecord.mockResolvedValue(undefined);
    const released = {
      name: 'Harbor Night', version: '3.7.0', stateHistory: [],
      currentState: { worldName: 'Sedge Landing', timestamp: '2026-10-01T12:00:00Z', gameTime: 0 },
      memoryEdits: { t1: { text: 'Rewritten.', source: 'player' } },
      memoryDeleted: ['t2'],
    };
    await importSave(new File([JSON.stringify(released)], 'harbor.json', { type: 'application/json' }));

    await waitFor(() => expect(db.putSaveRecord).toHaveBeenCalledTimes(1));
    const stored = db.putSaveRecord.mock.calls[0][0] as Record<string, unknown>;
    expect(stored.turnTextEdits).toEqual({
      t1: { memory: { text: 'Rewritten.', source: 'player' } },
      t2: { memory: { source: 'player', deleted: true } },
    });
    expect('memoryEdits' in stored).toBe(false);
    expect('memoryDeleted' in stored).toBe(false);
    expect(stored.name).toBe('Harbor Night');
  });
});

describe('saves in a newer format', () => {
  const newer = { ...save, format: SAVE_FORMAT + 1 } as SaveRecord;
  const fileOf = (content: object) => new File([JSON.stringify(content)], 'harbor.json', { type: 'application/json' });

  it('refuses a file a newer Formamorph wrote in a newer format, and stores nothing', async () => {
    await renderDialog();
    const { id: _id, ...file } = newer;
    fireEvent.change(document.getElementById('save-upload')!, { target: { files: [fileOf({ formamorphKind: 'save', ...file })] } });

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expect(toastTexts(toast.error)).toEqual(["Couldn't import harbor.json.This save requires a Formamorph update.View Details →"]);
    expect(db.putSaveRecord).not.toHaveBeenCalled();
  });

  it('imports a file a newer Formamorph wrote in a format this app reads, with its app version as the stored version', async () => {
    db.putSaveRecord.mockResolvedValue(undefined);
    await renderDialog();
    const { id: _id, ...file } = save;
    fireEvent.change(document.getElementById('save-upload')!, {
      target: { files: [fileOf({ formamorphKind: 'save', format: SAVE_FORMAT, appVersion: '9.9.9', ...file, stateHistory: [] })] },
    });

    await waitFor(() => expect(db.putSaveRecord).toHaveBeenCalledTimes(1));
    const stored = db.putSaveRecord.mock.calls[0][0] as Record<string, unknown>;
    expect(stored).toMatchObject({ name: 'Harbor Night', version: APP_VERSION });
    expect(['format', 'formamorphKind', 'appVersion'].filter((key) => key in stored)).toEqual([]);
  });

  it('still imports a legacy numeric-version save', async () => {
    db.putSaveRecord.mockResolvedValue(undefined);
    await renderDialog();
    const legacy = { name: 'Old Pier', version: 2, stateHistory: [], currentState: { ...save.currentState, playerStats: [], playerTraits: [] } };
    fireEvent.change(document.getElementById('save-upload')!, { target: { files: [fileOf(legacy)] } });

    await waitFor(() => expect(db.putSaveRecord).toHaveBeenCalledTimes(1));
    expect(db.putSaveRecord.mock.calls[0][0]).toMatchObject({ name: 'Old Pier', version: APP_VERSION });
  });

  it('lists a stored newer-format save as locked: no load, with Update, Export and Delete', async () => {
    db.getAllSaveRecords.mockResolvedValue([newer]);
    const onLoad = vi.fn();
    await renderDialog(onLoad);

    fireEvent.click(screen.getByText('Harbor Night'));
    expect(screen.queryByRole('button', { name: 'Load save “Harbor Night”' })).toBeNull();
    expect(screen.getByText('Update Required')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Export save “Harbor Night”' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete save “Harbor Night”' })).toBeTruthy();
    expect(screen.queryByText('Loading the save…')).toBeNull();
    expect(onLoad).not.toHaveBeenCalled();
  });

  it('exports a locked save with the format it needs, so it stays refused', async () => {
    db.getAllSaveRecords.mockResolvedValue([newer]);
    serializeJsonBlob.mockResolvedValue(new Blob());
    await renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Export save “Harbor Night”' }));

    await waitFor(() => expect(serializeJsonBlob).toHaveBeenCalledTimes(1));
    expect(serializeJsonBlob.mock.calls[0][0]).toMatchObject({ formamorphKind: 'save', format: SAVE_FORMAT + 1 });
  });

  it('exports a save with the three standard fields and no stored version', async () => {
    serializeJsonBlob.mockResolvedValue(new Blob());
    await renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Export save “Harbor Night”' }));

    await waitFor(() => expect(serializeJsonBlob).toHaveBeenCalledTimes(1));
    const written = serializeJsonBlob.mock.calls[0][0] as Record<string, unknown>;
    expect(written).toMatchObject({ formamorphKind: 'save', format: 1, appVersion: APP_VERSION, name: 'Harbor Night' });
    expect('version' in written).toBe(false);
    expect('id' in written).toBe(false);
  });
});

describe('saves moved from another device', () => {
  const moved = { ...save, worldId: 'uploaded-other-device' } as SaveRecord;

  it('stores an imported save under the installed world with its name', async () => {
    db.putSaveRecord.mockResolvedValue(undefined);
    await renderDialog();
    const { id: _id, ...file } = moved;
    fireEvent.change(document.getElementById('save-upload')!, {
      target: { files: [new File([JSON.stringify(file)], 'harbor.json', { type: 'application/json' })] },
    });

    await waitFor(() => expect(db.putSaveRecord).toHaveBeenCalledTimes(1));
    expect(db.putSaveRecord.mock.calls[0][0]).toMatchObject({ worldId: 'w1' });
  });

  it('rebinds a stored save to the installed world and cold-loads it there', async () => {
    db.getAllSaveRecords.mockResolvedValue([moved]);
    db.copySaveRecord.mockResolvedValue(undefined);
    const onLoad = vi.fn();
    render(<LoadGameDialog open onOpenChange={() => {}} onLoad={onLoad} />);

    fireEvent.click(await screen.findByText('Sedge Landing'));
    fireEvent.click(await screen.findByText('Harbor Night'));

    await waitFor(() => expect(onLoad).toHaveBeenCalledWith('s1', 'w1'));
    expect(db.copySaveRecord).toHaveBeenCalledWith(expect.objectContaining({ id: 's1', worldId: 'w1' }));
  });
});

describe('save failures', () => {
  it('toasts a failed load and ends the busy state', async () => {
    const onLoad = vi.fn().mockRejectedValue(new Error('save store closed'));
    fireEvent.click(await renderDialog(onLoad));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expectToast("Couldn't load the save. Try again.", 'save store closed');
    await waitFor(() => expect(screen.queryByText('Loading the save…')).toBeNull());
  });

  it('toasts a failed export and ends the busy state', async () => {
    serializeJsonBlob.mockRejectedValue(new Error('worker crashed'));
    await renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Export save “Harbor Night”' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expectToast("Couldn't export the save. Try again.", 'worker crashed');
    await waitFor(() => expect(screen.queryByText(/for export…/)).toBeNull());
  });

  it('toasts a failed delete and keeps the save listed', async () => {
    db.deleteSaveRecord.mockRejectedValue(new Error('quota exceeded'));
    await renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Delete save “Harbor Night”' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1));
    expectToast("Couldn't delete the save. Try again.", 'quota exceeded');
    expect(screen.getByText('Harbor Night')).toBeInTheDocument();
  });
});

describe('Supporter Copy saves', () => {
  const exportButton = () => screen.getByRole('button', { name: 'Export save “Harbor Night”' });

  it('exports a save of a plain world', async () => {
    serializeJsonBlob.mockResolvedValue(new Blob(['{}']));
    await renderDialog();
    fireEvent.click(exportButton());
    await waitFor(() => expect(serializeJsonBlob).toHaveBeenCalledTimes(1));
  });

  it('shows Export disabled with the reason for a save of a Supporter Copy', async () => {
    worldMeta.rows = [{ id: 'w1', name: 'Sedge Landing', supporterCopy: { listingId: 'l1', accountId: 'a1', revision: 1 } }];
    await renderDialog();

    await waitFor(() => expect(exportButton()).toHaveAttribute('aria-disabled', 'true'));
    fireEvent.click(exportButton());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(serializeJsonBlob).not.toHaveBeenCalled();
  });

  it('keeps Export disabled for a stamped save after its world is removed', async () => {
    worldMeta.rows = [];
    db.getAllSaveRecords.mockResolvedValue([{ ...save, supporterCopy: { listingId: 'l1', accountId: 'a1', revision: 1 } }]);
    render(<LoadGameDialog open onOpenChange={() => {}} onLoad={vi.fn()} />);

    await waitFor(() => expect(screen.getAllByRole('button').length).toBeGreaterThan(0));
    const folder = screen.queryByText('Harbor Night') ?? (await screen.findByText(/Sedge Landing/));
    if (!screen.queryByText('Harbor Night')) fireEvent.click(folder);
    await waitFor(() => expect(exportButton()).toHaveAttribute('aria-disabled', 'true'));
    fireEvent.click(exportButton());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(serializeJsonBlob).not.toHaveBeenCalled();
  });
});
