import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BackupRestoreDialog } from './BackupRestoreDialog';

// The worker's own op, run in-process: jsdom has no Worker.
vi.mock('@/lib/jsonFileWorkerUtils', async () => (await import('@/test/inlineJsonWorker')).inlineJsonWorker());
vi.mock('@/lib/autoBackup/appAutoBackup', () => ({ getAutoBackup: () => null }));
// The double-click wait has its own tests in the auto backups file.
vi.mock('@/lib/useLingering', async (importOriginal) => ({ ...(await importOriginal<object>()), DOUBLE_CLICK_GUARD_MS: 0 }));

afterEach(cleanup);

describe('restoring Mascots', () => {
  it('lists one row for each Mascot, and none for their images', async () => {
    const mascot = (id: string, name: string) => ({ id, name, rig: { base: { kind: 'stored', id: 'body' }, layers: [] } });
    const file = new File([JSON.stringify({
      formamorphBackup: 1,
      data: { mascots: [mascot('m1', 'Captain Reed'), mascot('m2', 'Marsh')], mascotImages: [{ id: 'body', type: 'image/png', file: 'AAAA' }] },
    })], 'b.json');
    render(<TooltipProvider><BackupRestoreDialog open autosaveEnabled autosavesKept={1} start={{ kind: 'restore', file }} onOpenChange={() => {}} /></TooltipProvider>);

    expect((await screen.findByText('Mascots')).closest('label')).toHaveTextContent('(2/2)');
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByText('Captain Reed')).toBeInTheDocument();
    expect(screen.getByText('Marsh')).toBeInTheDocument();
    expect(screen.queryByText('body')).toBeNull();
  });
});
