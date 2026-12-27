import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BackupRestoreDialog } from './BackupRestoreDialog';

const backup = vi.hoisted(() => ({
  listBackupItems: vi.fn(),
  saveBackup: vi.fn(async () => 0),
}));
vi.mock('@/lib/backup', async (importOriginal) => ({ ...(await importOriginal<object>()), ...backup }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('backing up Avatars', () => {
  it('lists them as a group and saves the ones left selected', async () => {
    backup.listBackupItems.mockResolvedValue({
      items: {
        worlds: [], saves: [], entities: [], dictionaries: [],
        avatars: [{ id: 'a1', label: 'Marsh Coat' }, { id: 'a2', label: 'Reed Hood' }],
        statTemplates: [], mascots: [],
      },
      unreadable: 0,
    });
    render(<TooltipProvider><BackupRestoreDialog open autosaveEnabled autosavesKept={1} start={{ kind: 'backup' }} onOpenChange={() => {}} /></TooltipProvider>);

    const row = (await screen.findByText('Reed Hood')).closest('label')!;
    expect(screen.getByText('Avatars').closest('label')).toHaveTextContent('(2/2)');
    fireEvent.click(row.querySelector('button')!);
    fireEvent.click(screen.getByRole('button', { name: 'Save backup' }));

    await waitFor(() => expect(backup.saveBackup).toHaveBeenCalledTimes(1));
    expect([...(backup.saveBackup.mock.calls[0] as unknown as [{ avatars: Set<string> }])[0].avatars]).toEqual(['a1']);
  });
});
