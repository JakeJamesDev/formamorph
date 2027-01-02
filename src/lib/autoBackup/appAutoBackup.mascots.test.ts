// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';

const worker = vi.hoisted(() => ({ writeAutoBackupInWorker: vi.fn() }));
vi.mock('@capacitor/core', async (importOriginal) => ({
  ...await importOriginal<typeof import('@capacitor/core')>(),
  Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  ...worker,
  probeAutoBackupInWorker: () => Promise.resolve({ hasContent: true, skipped: 0, wiped: false }),
}));
vi.mock('./androidTarget', async () => {
  const { fakeBackupFolder } = await import('@/test/fakeBackupFolder');
  return { androidTarget: () => fakeBackupFolder([]).target };
});

import { changeHelpSettings } from '@/components/formaquestion/useHelpSettings';
import { defaultMascotRig } from '@/lib/formaquestion/mascot';
import { getAutoBackup } from './appAutoBackup';

it('hands each attempt of an auto backup the Mascots of that moment', async () => {
  const save = (name: string) => changeHelpSettings({ mascotPresets: { activeId: 'm', mascots: [{ id: 'm', name, rig: defaultMascotRig() }] } });
  save('Before');
  worker.writeAutoBackupInWorker
    // An image stops reading partway, and the player renames the Mascot before the second attempt.
    .mockImplementationOnce(async () => { save('After'); return { wrote: false, skipped: 0, stoppedAt: 'body' }; })
    .mockResolvedValueOnce({ wrote: true, skipped: 1 });

  await getAutoBackup()!.start(3);

  expect(worker.writeAutoBackupInWorker.mock.calls.map(([, , , mascots]) => (mascots as { name: string }[]).map(({ name }) => name)))
    .toEqual([['Before'], ['After']]);
});
