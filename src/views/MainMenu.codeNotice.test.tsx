import { screen, fireEvent, cleanup } from '@testing-library/react';
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { renderMainMenu } from '@/test/mainMenu';
import WorldStorageService, { type StoredWorldRecord } from '@/services/WorldStorageService';
import { DEFAULT_WORLDS, tombstoneDefaultWorld } from '@/lib/defaultWorlds';
import { bundledWorlds } from '@/lib/bundledWorldText';
import { acceptAgeGate } from '@/lib/ageGate';

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn() },
  ToastContainer: () => null,
}));
vi.mock('./VRMViewer', async () => {
  const { forwardRef } = await import('react');
  return { default: forwardRef(() => null) };
});

/** Store a scripted world under a bundled id, at the hash the launch sync compares, and open its details. */
const openScriptedRampage = async (wrapper: Partial<StoredWorldRecord> = {}) => {
  await WorldStorageService.storeWorld({
    id: 'rampage', name: 'Scripted Rampage', sourceHash: await bundledWorlds.hashOf('rampage'), ...wrapper,
    data: {
      version: __APP_VERSION__,
      worldOverview: { name: 'Scripted Rampage', description: '', author: '', systemPrompt: '', tags: [] },
      stats: [{ id: 'dread', name: 'Dread', type: 'number', min: 0, max: 10, starting: 0, regen: 0, code: 'return 1;', descriptors: [] }],
      statUpdates: [], traits: [], dictionaries: [], entities: [],
      locations: [{ id: 'harbor', name: 'Harbor', isStarting: true }],
    },
  // The world payload is loose; the full World type asks for fields these tests never read.
  } as unknown as StoredWorldRecord);
  renderMainMenu();
  fireEvent.click(await screen.findByText('Scripted Rampage'));
  await screen.findByRole('button', { name: /Enter World/ });
};

beforeEach(async () => {
  localStorage.clear();
  DEFAULT_WORLDS.forEach(({ id }) => tombstoneDefaultWorld(id));
  acceptAgeGate();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  })));
});
afterEach(async () => {
  cleanup();
  await WorldStorageService.deleteWorld('rampage').catch(() => {});
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the script warning on a bundled world', () => {
  it('shows once a community download replaced the world', async () => {
    await openScriptedRampage({ sourceId: 'srv-1', dirty: false, downloadedAt: '2026-12-02T00:00:00.000Z' });

    expect(await screen.findByRole('button', { name: 'Examine Code' })).toBeInTheDocument();
  });

  it('stays away from the untouched bundled world', async () => {
    await openScriptedRampage();

    expect(screen.queryByRole('button', { name: 'Examine Code' })).toBeNull();
  });
});
