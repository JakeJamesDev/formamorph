// The world store reads IndexedDB at mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { render, act, renderHook } from '@testing-library/react';
import { GameplayProvider, usePlaythroughStore } from '@/contexts/GameplayContext';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { PlaceholderSessionProvider } from '@/contexts/PlaceholderSessionContext';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import { KEPT_ON_TURN_RESTORE } from '@/lib/saveCodec';
import { useTestGameplay, type TestGameplay } from '@/test/testGameplay';
import { SaveActionsHost } from '@/test/saveActionsHost';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** Mounts one game and hands back its context and its store. */
const mount = () => {
  let live: TestGameplay | null = null;
  let store: PlaythroughStore | null = null;
  const Expose = () => { live = useTestGameplay(); store = usePlaythroughStore(); return null; };
  const view = render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><SaveActionsHost><Expose /></SaveActionsHost></GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  const read = () => {
    if (!live || !store) throw new Error('contexts not available');
    return { play: live as TestGameplay, store: store as PlaythroughStore };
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

  it('a turn restore writes the snapshot back and keeps what the player wrote since; a load writes it all', () => {
    const { read } = mount();
    const snapshot = read().play.saveCurrentGameState();
    // What the player wrote after the snapshot froze, one value per kept slice, plus a slice the restore owns.
    const later: Partial<PlaythroughState> = {
      discoveredEntities: [{ entity: { id: 'wren', name: 'Wren' } }] as PlaythroughState['discoveredEntities'],
      suppressedCharacterNames: ['Moss'],
      fullMessageHistory: [{ role: 'user', content: 'I wait.' }],
      playerNotes: 'Later.',
      characterData: { bodyMorphs: { height: 0.5 }, currentHairStyle: 'short', hairLength: 1 },
    };
    const writeLater = () => act(() => {
      for (const [key, value] of Object.entries(later)) read().store.set(key as keyof PlaythroughState, value as never);
      read().store.set('gameTime', 9);
    });
    const slicesNow = () => Object.fromEntries(KEPT_ON_TURN_RESTORE.map((key) => [key, read().store.get(key)]));

    writeLater();
    act(() => { expect(read().play.loadGameState(snapshot, [], { keepLiveHistory: true })).toBe(true); });
    expect(Object.keys(later).sort()).toEqual([...KEPT_ON_TURN_RESTORE].sort());
    expect(slicesNow()).toEqual(later);
    expect(read().store.get('gameTime')).toBe(0);

    writeLater();
    act(() => { expect(read().play.loadGameState(snapshot, [])).toBe(true); });
    expect(slicesNow()).toEqual({ discoveredEntities: [], suppressedCharacterNames: [], fullMessageHistory: [], playerNotes: '', characterData: null });
    expect(read().store.get('gameTime')).toBe(0);
  });

  it('drops on a load the writes a run held for the turn that was running, so none lands on the loaded game', async () => {
    const { read } = mount();
    await act(async () => { await read().play.saveGame('slot', { overwriteId: 'held-load' }); });
    // A run between turns held its pin while a turn ran; the player loads before that turn ends.
    act(() => {
      read().store.set('heldWrites', { pins: ['a pin from the old game'] });
      read().store.set('heldChanges', { pins: [], untouched: [], names: ['oath'], rows: [] });
    });
    await act(async () => { expect(await read().play.loadGame('held-load', { locations: [] })).toBe(true); });
    expect(read().store.get('heldWrites')).toBeUndefined();
    expect(read().store.get('heldChanges')).toBeUndefined();
  });

  it('refuses the store outside a provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => usePlaythroughStore())).toThrow(/GameplayProvider/);
  });
});
