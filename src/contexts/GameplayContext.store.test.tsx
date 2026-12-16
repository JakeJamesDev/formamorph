// The world store reads IndexedDB at mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act, renderHook } from '@testing-library/react';
import { GameplayProvider, useGameplay, usePlaythroughStore } from './GameplayContext';
import { GameDataProvider } from './GameDataContext';
import { PlaceholderSessionProvider } from './PlaceholderSessionContext';
import type { PlaythroughStore } from '@/lib/playthroughState';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** Mounts one game and hands back its context and its store. */
const mount = () => {
  let live: ReturnType<typeof useGameplay> | null = null;
  let store: PlaythroughStore | null = null;
  const Expose = () => { live = useGameplay(); store = usePlaythroughStore(); return null; };
  const view = render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><Expose /></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  const read = () => {
    if (!live || !store) throw new Error('contexts not available');
    return { play: live as ReturnType<typeof useGameplay>, store: store as PlaythroughStore };
  };
  return { read, unmount: view.unmount };
};

describe('GameplayContext over the Playthrough Store', () => {
  it('shows a store write in the context, and a context setter writes the store', () => {
    const { read } = mount();
    act(() => { read().store.set('gameTime', 7); });
    expect(read().play.gameTime).toBe(7);
    act(() => { read().play.setGameTime((t) => t + 1); });
    expect(read().store.get('gameTime')).toBe(8);
    expect(read().play.gameTime).toBe(8);
  });

  it('gives each mounted game its own store', () => {
    const one = mount();
    const two = mount();
    expect(one.read().store).not.toBe(two.read().store);
    act(() => { one.read().play.setWeather('storm'); });
    expect(two.read().play.weather).toBe('clear');
  });

  it('keeps UI state out of the store', () => {
    const { read } = mount();
    const before = read().store.snapshot();
    act(() => {
      read().play.setActiveTab('entities');
      read().play.setPlayerInput('I wait.');
    });
    expect(read().play.activeTab).toBe('entities');
    expect(read().store.snapshot()).toBe(before);
  });

  it('disposes its store when the game unmounts', () => {
    const { read, unmount } = mount();
    const { store } = read();
    const listener = vi.fn();
    store.subscribe(listener);
    const reroll = store.draft();
    unmount();
    store.set('gameTime', 3);
    expect(listener).not.toHaveBeenCalled();
    expect(() => reroll.commit()).toThrow(/closed/);
  });

  it('refuses the store outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => usePlaythroughStore())).toThrow(/GameplayProvider/);
  });
});
