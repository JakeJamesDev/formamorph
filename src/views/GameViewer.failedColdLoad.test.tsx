import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { resetMoveTurnStorage } from '@/test/moveTurns';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import type { PlaythroughStore } from '@/lib/playthroughState';

/** A cold load that fails leaves an empty game. The app keeps the last game's setup picks, and none of them reach it. */

vi.hoisted(() => { vi.stubEnv('VITE_DEFAULT_ENDPOINT', ''); });
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('react-toastify', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn(), warn: vi.fn(), dismiss: vi.fn(), isActive: vi.fn() }),
  ToastContainer: () => null,
}));

let store: PlaythroughStore | null = null;
function Probe() {
  store = usePlaythroughStore();
  return null;
}

beforeEach(resetMoveTurnStorage);

describe('a cold load that fails', () => {
  it('leaves the Avatar on its default look, with the picks of an earlier game still held', async () => {
    renderGameViewer(harborWorld(), {
      inGameplay: <Probe />, initialSaveId: 'gone',
      initialCharacterData: { bodyMorphs: { Height: 0.4 }, hairColor: '#112233', currentHairStyle: 'short', hairLength: 1 },
    });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(store!.get('logEntries').map((entry) => entry.kind)).toEqual(['system']));
    expect(store!.get('characterData')).toBeNull();
    expect(store!.get('currentLocation')).toBeNull();
  });
});
