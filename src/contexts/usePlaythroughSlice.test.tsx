// The world store reads IndexedDB at mount.
import 'fake-indexeddb/auto';
import { useLayoutEffect } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, act, screen, cleanup } from '@testing-library/react';
import { GameplayProvider, usePlaythroughStore } from './GameplayContext';
import { useGameView } from './useGameViewSlice';
import { GameDataProvider } from './GameDataContext';
import { PlaceholderSessionProvider } from './PlaceholderSessionContext';
import { usePlaythroughSelector, usePlaythroughSlice, usePlaythroughSliceOptional } from './usePlaythroughSlice';
import { useViewed } from './usePlayView';
import { stat } from '@/test/scriptLandingFixture';
import type { PlaythroughStore } from '@/lib/playthroughState';

vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

/** Mounts `children` in one game and hands back its store. */
const mount = (children: React.ReactNode) => {
  let store: PlaythroughStore | null = null;
  const Expose = () => { store = usePlaythroughStore(); return null; };
  render(
    <GameDataProvider>
      <PlaceholderSessionProvider>
        <GameplayProvider><Expose />{children}</GameplayProvider>
      </PlaceholderSessionProvider>
    </GameDataProvider>,
  );
  return () => {
    if (!store) throw new Error('store not available');
    return store as PlaythroughStore;
  };
};

describe('usePlaythroughSlice', () => {
  it('shows each write to its slice and ignores writes to the others', () => {
    let renders = 0;
    const Clock = () => {
      renders++;
      return <output>{usePlaythroughSlice('gameTime')}</output>;
    };
    const store = mount(<Clock />);
    act(() => { store().set('gameTime', 7); });
    expect(screen.getByRole('status')).toHaveTextContent('7');
    const settled = renders;
    act(() => { store().set('weather', 'storm'); });
    act(() => { store().set('playerNotes', 'A note.'); });
    expect(renders).toBe(settled);
  });

  it('reads the store in a game and undefined outside one', () => {
    const Clock = () => <output>{usePlaythroughSliceOptional('gameTime') ?? 'no game'}</output>;
    render(<Clock />);
    expect(screen.getByRole('status')).toHaveTextContent('no game');
    cleanup();
    const store = mount(<Clock />);
    act(() => { store().set('gameTime', 3); });
    expect(screen.getByRole('status')).toHaveTextContent('3');
  });

  it('shows a write made before it subscribed', () => {
    const Writer = () => {
      const { gameTime: setGameTime } = usePlaythroughStore().setters;
      useLayoutEffect(() => { setGameTime(5); }, [setGameTime]);
      return null;
    };
    const Clock = () => <><output>{usePlaythroughSlice('gameTime')}</output><Writer /></>;
    mount(<Clock />);
    expect(screen.getByRole('status')).toHaveTextContent('5');
  });
});

describe('the per-value play hooks', () => {
  it('re-render a viewed-stats reader on its slice and its page only', () => {
    let renders = 0;
    const Stats = () => {
      renders++;
      return <output>{useViewed('globalStats').map((s) => s.value).join(',')}</output>;
    };
    const store = mount(<Stats />);
    act(() => { store().set('globalStats', [stat({ id: 'vigor', name: 'Vigor', value: 4 })]); });
    expect(screen.getByRole('status')).toHaveTextContent('4');
    const settled = renders;
    act(() => { store().set('weather', 'storm'); });
    act(() => { store().set('gameTime', 9); });
    act(() => { store().set('playerNotes', 'A note.'); });
    expect(renders).toBe(settled);
  });

  it('re-render a selector reader only when its value changes', () => {
    let renders = 0;
    const Turns = () => {
      renders++;
      return <output>{usePlaythroughSelector((s) => s.fullMessageHistory.length)}</output>;
    };
    const store = mount(<Turns />);
    act(() => { store().set('fullMessageHistory', [{ role: 'user', content: 'Wave.' }]); });
    expect(screen.getByRole('status')).toHaveTextContent('1');
    const settled = renders;
    act(() => { store().set('fullMessageHistory', [{ role: 'user', content: 'Wave again.' }]); });
    act(() => { store().set('weather', 'storm'); });
    expect(renders).toBe(settled);
  });

  it('leave a GameplayContext reader alone on every slice write', () => {
    let renders = 0;
    const Tab = () => {
      renders++;
      return <output>{useGameView('activeTab')}</output>;
    };
    const store = mount(<Tab />);
    const settled = renders;
    act(() => {
      store().set('gameTime', 9);
      store().set('globalStats', [stat({ id: 'vigor', name: 'Vigor', value: 4 })]);
      store().set('fullMessageHistory', [{ role: 'user', content: 'Wave.' }]);
    });
    act(() => { store().set('weather', 'storm'); });
    expect(renders).toBe(settled);
  });
});
