import { afterEach, describe, it, expect, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  buildBackupInWorker: vi.fn(),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ buildBackupInWorker: mocks.buildBackupInWorker }));
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: mocks.downloadBlob }));

import { saveBackup } from './backup';

afterEach(() => { vi.useRealTimers(); });

describe('saveBackup', () => {
  it('downloads the built file as a .json.gz with the date the bundle carries', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-02T09:30:00.000Z') });
    const file = new Blob(['gz']);
    mocks.buildBackupInWorker.mockResolvedValue(file);
    const selection = { worlds: new Set(['w1']) };

    await saveBackup(selection);

    expect(mocks.buildBackupInWorker).toHaveBeenCalledWith(selection, '2026-10-02T09:30:00.000Z');
    expect(mocks.downloadBlob).toHaveBeenCalledWith(file, 'formamorph-backup-2026-10-02.json.gz');
  });
});
