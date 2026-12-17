import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { harborWorld, renderGameViewer } from '@/test/gameViewer';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { useSettings } from '@/contexts/SettingsContext';
import type { GameViewStore } from '@/lib/gameViewState';

vi.mock('@/hooks/useLoopingAudio', () => ({ useLoopingAudio: () => {} }));
vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));

let view: GameViewStore | null = null;
let setWaiting = (_: boolean) => {};
let setContext = (_: number) => {};
function Probe() {
  view = useGameViewStore();
  const store = usePlaythroughStore();
  setWaiting = (waiting) => store.set('isWaitingForAI', waiting);
  const settings = useSettings();
  setContext = (tokens) => settings.setContextWindowOverride(tokens);
  return null;
}
const reading = () => {
  if (!view) throw new Error('game view not mounted');
  return view.get('memoryReading');
};

describe('the memory bar during a turn', () => {
  // A custom endpoint, whose context window follows the override.
  beforeEach(() => {
    localStorage.clear();
    const custom = { endpointUrl: 'http://127.0.0.1:5190/v1/chat/completions', modelName: 'm', contextWindowOverride: '8000' };
    Object.entries(custom).forEach(([key, value]) => localStorage.setItem(`FORMAMORPH_${key}`, value));
  });
  afterEach(() => { cleanup(); view = null; localStorage.clear(); });

  it('follows a context window change while the turn holds its history numbers', async () => {
    renderGameViewer(harborWorld(), { inGameplay: <Probe /> });
    await screen.findByPlaceholderText(/Type your action/);
    await waitFor(() => expect(reading()?.contextWindow).toBe(8000));
    const held = reading()!;
    act(() => setWaiting(true));
    act(() => setContext(16000));
    await waitFor(() => expect(reading()?.contextWindow).toBe(16000));
    expect(reading()).toEqual({ ...held, contextWindow: 16000 });
  });
});
