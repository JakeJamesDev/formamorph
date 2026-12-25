// Real in-memory storage; must load before anything touches `indexedDB`.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import { GameplayProvider } from './GameplayContext';
import { GameDataProvider } from './GameDataContext';
import { PlaceholderSessionProvider } from './PlaceholderSessionContext';
import { turnActivity } from '@/lib/turnActivity';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const Expose = ({ expose }: { expose: (g: TestGameplay) => void }) => {
  expose(useTestGameplay());
  return null;
};

describe('the turn activity outside the game view', () => {
  it('follows the turn, and ends when the game view goes', async () => {
    let live: TestGameplay | null = null;
    const view = render(
      <GameDataProvider>
        <PlaceholderSessionProvider>
          <GameplayProvider>
            <Expose expose={(g) => { live = g; }} />
          </GameplayProvider>
        </PlaceholderSessionProvider>
      </GameDataProvider>,
    );
    expect(turnActivity.get()).toBe(false);

    await act(async () => { live!.setIsWaitingForAI(true); });
    expect(turnActivity.get()).toBe(true);
    await act(async () => { live!.setIsWaitingForAI(false); });
    expect(turnActivity.get()).toBe(false);

    await act(async () => { live!.setIsWaitingForAI(true); });
    view.unmount();
    expect(turnActivity.get()).toBe(false);
  });
});
