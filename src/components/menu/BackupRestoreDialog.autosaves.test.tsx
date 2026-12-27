import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { MAX_AUTOSAVE_SLOTS } from '@/lib/autosave';
import { BackupRestoreDialog } from './BackupRestoreDialog';

const backup = vi.hoisted(() => ({ readBackupIndex: vi.fn(), analyzeBackup: vi.fn(), restoreBackup: vi.fn() }));
vi.mock('@/lib/backup', async (importOriginal) => ({ ...(await importOriginal<object>()), ...backup }));
vi.mock('@/lib/autoBackup/appAutoBackup', () => ({ getAutoBackup: () => null }));
// The double-click wait has its own tests in the auto backups file.
vi.mock('@/lib/useLingering', async (importOriginal) => ({ ...(await importOriginal<object>()), DOUBLE_CLICK_GUARD_MS: 0 }));

const entry = (id: string, label: string) => ({ id, label, images: 0, start: 0, end: 0 });

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('restoring a backup with autosaves past Autosaves Kept', () => {
  const overLimitRow = async (autosaveEnabled: boolean, autosavesKept: number) => {
    backup.readBackupIndex.mockResolvedValue({});
    backup.analyzeBackup.mockResolvedValue([
      { category: 'saves', fresh: [entry('new', 'Autosave · Turn 9')], conflicts: [], overLimit: [entry('old', 'Autosave · Turn 8')] },
    ]);
    render(
      <TooltipProvider>
        <BackupRestoreDialog open autosaveEnabled={autosaveEnabled} autosavesKept={autosavesKept} start={{ kind: 'restore', file: new File([], 'b.json') }} onOpenChange={() => {}} />
      </TooltipProvider>,
    );

    return (await screen.findByText('Autosave · Turn 8')).closest('label')!;
  };

  it.each([
    ['how to restore it', true, 3, 'This world keeps only its newest autosaves. To restore this one, raise "Autosaves Kept" in Settings, then open the backup again.'],
    ['to turn on Autosave first while Settings hides Autosaves Kept', false, 3, 'This world keeps only its newest autosaves. To restore this one, turn on "Autosave" in Settings and raise "Autosaves Kept", then open the backup again.'],
    ['no advice at the highest setting', true, MAX_AUTOSAVE_SLOTS, 'This world keeps only its newest autosaves.'],
    ['no advice at the highest setting with Autosave off', false, MAX_AUTOSAVE_SLOTS, 'This world keeps only its newest autosaves.'],
  ])('gives the reason and %s', async (_, enabled, kept, reason) => {
    expect(await overLimitRow(enabled, kept)).toHaveAttribute('aria-description', reason);
  });

  it('lists each one disabled, and never restores it', async () => {
    const row = await overLimitRow(true, 3);
    expect(backup.analyzeBackup).toHaveBeenCalledWith({}, 3);
    expect(row.querySelector('button')).toBeDisabled();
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
