// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  buildBackupInWorker: vi.fn(),
  downloadBlob: vi.fn(),
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ buildBackupInWorker: mocks.buildBackupInWorker }));
vi.mock('@/lib/downloadBlob', () => ({ downloadBlob: mocks.downloadBlob }));

import { saveBackup } from './backup';
import { BACKUP_REMINDER_KEY, resetBackupReminderForTests } from './backupReminder';

beforeEach(() => {
  localStorage.clear();
  resetBackupReminderForTests();
  mocks.downloadBlob.mockResolvedValue(true);
});
afterEach(() => { vi.useRealTimers(); });

describe('saveBackup', () => {
  it('downloads the built file as a .json.gz with the date the bundle carries', async () => {
    vi.useFakeTimers({ now: new Date('2026-10-02T09:30:00.000Z') });
    const file = new Blob(['gz']);
    mocks.buildBackupInWorker.mockResolvedValue({ file, leftOut: 0 });
    const selection = { worlds: new Set(['w1']) };

    await saveBackup(selection);

    expect(mocks.buildBackupInWorker).toHaveBeenCalledWith(selection, '2026-10-02T09:30:00.000Z', []);
    expect(mocks.downloadBlob).toHaveBeenCalledWith(file, 'formamorph-backup-2026-10-02.json.gz');
  });

  it.each([
    ['restarts the reminder once the file is saved', true, String(Date.parse('2026-10-02T09:30:00.000Z'))],
    ['leaves the reminder alone when the player cancels the save', false, null],
  ])('%s', async (_name, saved, stored) => {
    vi.useFakeTimers({ now: new Date('2026-10-02T09:30:00.000Z') });
    mocks.buildBackupInWorker.mockResolvedValue({ file: new Blob(['gz']), leftOut: 0 });
    mocks.downloadBlob.mockResolvedValue(saved);
    await saveBackup({});
    await vi.advanceTimersByTimeAsync(0);
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)).toBe(stored);
  });
});
