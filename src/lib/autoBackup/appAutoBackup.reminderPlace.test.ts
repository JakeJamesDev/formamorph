// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ platform: 'android', kind: 'app' as 'app' | 'shared' }));
vi.mock('@capacitor/core', async (importOriginal) => ({
  ...await importOriginal<typeof import('@capacitor/core')>(),
  Capacitor: { getPlatform: () => device.platform, isNativePlatform: () => device.platform === 'android' },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  writeAutoBackupInWorker: vi.fn(),
  probeAutoBackupInWorker: () => Promise.resolve({ hasContent: true, skipped: 0 }),
}));
vi.mock('./androidTarget', () => ({
  androidTarget: () => ({
    info: async () => ({ folder: 'backups', installId: 'aaaaaaaaaaaa', kind: device.kind }),
    list: async () => [],
    marks: async () => ({ held: null, partials: [], releaseDue: false }),
    clearTemps: async () => {},
  }),
}));

/** A new launch: the module keeps the auto backup for the life of the page. */
async function launch(platform: string, kind: 'app' | 'shared' = 'app') {
  Object.assign(device, { platform, kind });
  const { getAutoBackup, useBackupReminderPlace } = await import('./appAutoBackup');
  const { result } = renderHook(() => useBackupReminderPlace());
  return { place: () => result.current, start: () => act(async () => { await getAutoBackup()?.start(0); }) };
}

beforeEach(() => { vi.resetModules(); });

describe('where the backup reminder applies', () => {
  it('is the browser on the web', async () => {
    expect((await launch('web')).place()).toBe('browser');
  });

  it.each([['app', 'app'], ['shared', null]] as const)('on Android with %s storage is %s, once the folder is known', async (kind, place) => {
    const app = await launch('android', kind);
    expect(app.place()).toBeNull();
    await app.start();
    expect(app.place()).toBe(place);
  });
});
