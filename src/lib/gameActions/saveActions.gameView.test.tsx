// The world store reads IndexedDB at mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act, renderHook } from '@testing-library/react';
import { GameplayProvider, useGameplay, usePlaythroughStore } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider, usePlaceholderSession } from '@/contexts/PlaceholderSessionContext';
import { useGameViewStore } from '@/contexts/GameViewStoreContext';
import { useGameView, useGameViewOptional } from '@/contexts/useGameViewSlice';
import type { PlaythroughStore } from '@/lib/playthroughState';
import type { GameViewStore } from '@/lib/gameViewState';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** Mounts one game and hands back what a reader of each context sees. */
const mount = () => {
  const seen = { plays: [] as ReturnType<typeof useGameplay>[] };
  let store: PlaythroughStore | null = null;
  let view: GameViewStore | null = null;
  let session: ReturnType<typeof usePlaceholderSession> | null = null;
  const Expose = () => {
    seen.plays.push(useGameplay());
    store = usePlaythroughStore();
    view = useGameViewStore();
    session = usePlaceholderSession();
    return null;
  };
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost><Expose /></SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return { seen, store: () => store!, view: () => view!, session: () => session! };
};

describe('GameplayContext over the Game View Store', () => {
  it('keeps one value identity across every UI and playthrough write', () => {
    const game = mount();
    const first = game.seen.plays[0];
    act(() => {
      game.view().set('playerInput', 'I wait.');
      game.view().set('activeTab', 'entities');
      game.view().set('isRevealingNarration', true);
      game.store().set('gameTime', 9);
    });
    expect(game.seen.plays.every((play) => play === first)).toBe(true);
  });

  it('keeps the restore and snapshot calls on one identity when the values they read change', () => {
    const game = mount();
    const { loadGameState, saveCurrentGameState, restoreFailed } = game.seen.plays[0];
    act(() => { game.session().setRolls({}); });
    act(() => { game.store().set('logEntries', []); });
    const now = game.seen.plays[game.seen.plays.length - 1];
    expect(now.loadGameState).toBe(loadGameState);
    expect(now.saveCurrentGameState).toBe(saveCurrentGameState);
    expect(now.restoreFailed).toBe(restoreFailed);
  });

  it('reads a UI field through its hook and re-renders only for that field', () => {
    let renders = 0;
    const Tab = () => { renders++; return <output>{useGameView('activeTab')}</output>; };
    let view: GameViewStore | null = null;
    const Grab = () => { view = useGameViewStore(); return null; };
    const { getByRole } = render(
      <GameDataProvider><PlaceholderSessionProvider><GameplayProvider><SaveActionsHost><Tab /><Grab /></SaveActionsHost></GameplayProvider></PlaceholderSessionProvider></GameDataProvider>,
    );
    const settled = renders;
    act(() => { view!.set('playerInput', 'a'); view!.set('playerInput', 'ab'); });
    expect(renders).toBe(settled);
    act(() => { view!.set('activeTab', 'traits'); });
    expect(getByRole('status')).toHaveTextContent('traits');
    expect(renders).toBe(settled + 1);
  });

  it('gives each mounted game its own Game View Store', () => {
    const one = mount();
    const two = mount();
    expect(one.view()).not.toBe(two.view());
    act(() => { one.view().set('playerInput', 'one'); });
    expect(two.view().get('playerInput')).toBe('');
  });

  it('returns nothing from the optional hook outside a game, and throws from the required one', () => {
    expect(renderHook(() => useGameViewOptional('activeTab')).result.current).toBeUndefined();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useGameView('activeTab'))).toThrow(/GameplayProvider/);
    quiet.mockRestore();
  });
});
