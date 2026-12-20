import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { GameViewStoreContext } from '@/contexts/GameViewStoreContext';
import { createGameViewStore } from '@/lib/gameViewState';
import { CAMERA_MS, useLocalMapAnchor } from './useLocalMapAnchor';

/** The Local Map's hold table, one row per test, over a real Game View Store. */

let store = createGameViewStore();
const wrapper = ({ children }: { children: ReactNode }) => (
  <GameViewStoreContext.Provider value={store}>{children}</GameViewStoreContext.Provider>
);

beforeEach(() => {
  store = createGameViewStore();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const setup = (placeId: string | null = 'dock', past = false) => {
  const view = renderHook((props: { placeId: string | null; past: boolean }) => useLocalMapAnchor(props.placeId, props.past), {
    wrapper, initialProps: { placeId, past },
  });
  const move = (to: string | null, isPast = false) => view.rerender({ placeId: to, past: isPast });
  return { view, move, anchor: () => view.result.current.anchorId };
};

describe('useLocalMapAnchor', () => {
  it('starts at the player\'s place', () => {
    expect(setup('dock').anchor()).toBe('dock');
  });

  it('holds through travel from the map, and again through a second travel', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    expect(t.anchor()).toBe('dock');
    act(() => t.view.result.current.hold('vault'));
    t.move('vault');
    expect(t.anchor()).toBe('dock');
  });

  it('moves to the player\'s place when a turn lands', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    act(() => store.set('landedTurns', (n) => n + 1));
    expect(t.anchor()).toBe('market');
  });

  it('moves to the player\'s place on Recenter', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    act(() => t.view.result.current.recenter());
    expect(t.anchor()).toBe('market');
  });

  it('moves for a change of place the map did not send, as a dialog or a script makes', () => {
    const t = setup('dock');
    t.move('vault');
    expect(t.anchor()).toBe('vault');
  });

  it('moves for a dialog travel to another place during a hold', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    t.move('vault');
    expect(t.anchor()).toBe('vault');
  });

  it('moves when an undo takes a held travel back, also to a place an earlier map travel reached', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    act(() => t.view.result.current.hold('vault'));
    t.move('vault');
    t.move('market');
    expect(t.anchor()).toBe('market');
  });

  it('moves on a save load, even when the place did not change', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    act(() => store.set('saveLoads', (n) => n + 1));
    expect(t.anchor()).toBe('market');
  });

  it('follows the viewed page, and ends the hold on return to the latest', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    t.move('dock', true);
    expect(t.anchor()).toBe('dock');
    t.move('market', false);
    expect(t.anchor()).toBe('market');
  });

  it('leaves the camera alone for a turn that never landed and for a choices re-roll', () => {
    const t = setup('dock');
    act(() => t.view.result.current.hold('market'));
    t.move('market');
    // A re-roll counts a committed turn without landing a sent one; a stopped turn counts neither.
    act(() => store.set('committedTurns', (n) => n + 1));
    expect(t.anchor()).toBe('dock');
  });

  it('is moving for the length of a glide', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const t = setup('dock');
    t.move('vault');
    expect(t.view.result.current.cameraMoving()).toBe(true);
    now.mockReturnValue(1000 + CAMERA_MS + 1);
    expect(t.view.result.current.cameraMoving()).toBe(false);
  });
});
