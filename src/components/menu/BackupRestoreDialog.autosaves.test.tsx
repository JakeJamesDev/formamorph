import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BackupRestoreDialog } from './BackupRestoreDialog';

const backup = vi.hoisted(() => ({ readBackupIndex: vi.fn(), analyzeBackup: vi.fn(), restoreBackup: vi.fn() }));
vi.mock('@/lib/backup', async (importOriginal) => ({ ...(await importOriginal<object>()), ...backup }));
vi.mock('@/lib/autoBackup/appAutoBackup', () => ({ getAutoBackup: () => null }));
// The double-click wait has its own tests in the auto backups file.
vi.mock('@/lib/useLingering', async (importOriginal) => ({ ...(await importOriginal<object>()), DOUBLE_CLICK_GUARD_MS: 0 }));

const entry = (id: string, label: string) => ({ id, label, images: 0, start: 0, end: 0 });

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('restoring a backup with autosaves past Autosaves Kept', () => {
  it('lists each one disabled with the reason, and never restores it', async () => {
    backup.readBackupIndex.mockResolvedValue({});
    backup.analyzeBackup.mockResolvedValue([
      { category: 'saves', fresh: [entry('new', 'Autosave · Turn 9')], conflicts: [], overLimit: [entry('old', 'Autosave · Turn 8')] },
    ]);
    render(
      <TooltipProvider>
        <BackupRestoreDialog open autosavesKept={3} start={{ kind: 'restore', file: new File([], 'b.json') }} onOpenChange={() => {}} />
      </TooltipProvider>,
    );

    const row = (await screen.findByText('Autosave · Turn 8')).closest('label')!;
    expect(backup.analyzeBackup).toHaveBeenCalledWith({}, 3);
    expect(row.querySelector('button')).toBeDisabled();
    expect(row).toHaveAttribute('aria-description', expect.stringContaining('Autosaves Kept'));
    expect(screen.getByText('(1/1)')).toBeInTheDocument();

    // Clearing the group and selecting it again never picks the disabled one up.
    const all = screen.getByText('Saves').closest('label')!.querySelector('button')!;
    fireEvent.click(all);
    fireEvent.click(all);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await waitFor(() => expect(backup.restoreBackup).toHaveBeenCalledTimes(1));
    const [{ plans }] = backup.restoreBackup.mock.calls[0] as [{ plans: unknown }];
    expect(plans).toEqual([{ category: 'saves', fresh: [entry('new', 'Autosave · Turn 9')], conflicts: [] }]);
  });
});
