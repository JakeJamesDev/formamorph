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

  describe('travel from the list', () => {
    it('moves the map\'s anchor to the new place and holds the list\'s anchor, counting a reframe', () => {
      const t = setup('dock');
      const before = t.view.result.current.reframes;
      act(() => t.view.result.current.hold('market', true));
      t.move('market');
      expect(t.anchor()).toBe('market');
      expect(t.view.result.current.listAnchorId).toBe('dock');
      expect(t.view.result.current.reframes).toBe(before + 1);
    });

    it('holds both anchors for travel from the map', () => {
      const t = setup('dock');
      const before = t.view.result.current.reframes;
      act(() => t.view.result.current.hold('market', false));
      t.move('market');
      expect(t.anchor()).toBe('dock');
      expect(t.view.result.current.listAnchorId).toBe('dock');
      expect(t.view.result.current.reframes).toBe(before);
    });

    it('keeps the list held through a second list travel, and brings it along on Recenter', () => {
      const t = setup('dock');
      act(() => t.view.result.current.hold('market', true));
      t.move('market');
      act(() => t.view.result.current.hold('vault', true));
      t.move('vault');
      expect(t.anchor()).toBe('vault');
      expect(t.view.result.current.listAnchorId).toBe('dock');
      act(() => t.view.result.current.recenter());
      expect(t.view.result.current.listAnchorId).toBe('vault');
    });

    it('moves the list too when a turn lands, and when a dialog moves the player', () => {
      const t = setup('dock');
      act(() => t.view.result.current.hold('market', true));
      t.move('market');
      act(() => store.set('landedTurns', (n) => n + 1));
      expect(t.view.result.current.listAnchorId).toBe('market');
      act(() => t.view.result.current.hold('vault', true));
      t.move('vault');
      t.move('dock');
      expect(t.anchor()).toBe('dock');
      expect(t.view.result.current.listAnchorId).toBe('dock');
    });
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

  describe('asks the camera to reframe, so a pan clears', () => {
    const reframes = (t: ReturnType<typeof setup>) => t.view.result.current.reframes;

    it('on a landed turn at the same place', () => {
      const t = setup('dock');
      const before = reframes(t);
      act(() => store.set('landedTurns', (n) => n + 1));
      expect(reframes(t)).toBe(before + 1);
      expect(t.anchor()).toBe('dock');
    });

    it('on Recenter at the player\'s own place', () => {
      const t = setup('dock');
      const before = reframes(t);
      act(() => t.view.result.current.recenter());
      expect(reframes(t)).toBe(before + 1);
    });

    it('on a save load at the same place', () => {
      const t = setup('dock');
      const before = reframes(t);
      act(() => store.set('saveLoads', (n) => n + 1));
      expect(reframes(t)).toBe(before + 1);
    });

    it('on a move the map did not send, and on an undo of a held travel', () => {
      const t = setup('dock');
      const before = reframes(t);
      t.move('vault');
      expect(reframes(t)).toBe(before + 1);
      act(() => t.view.result.current.hold('market'));
      t.move('market');
      t.move('vault');
      expect(reframes(t)).toBe(before + 2);
    });

    it('on the viewed page changing, both ways', () => {
      const t = setup('dock');
      const before = reframes(t);
      t.move('dock', true);
      expect(reframes(t)).toBe(before + 1);
      t.move('dock', false);
      expect(reframes(t)).toBe(before + 2);
    });

    it('on paging between two earlier turns at one place, and not on a new page at the latest turn', () => {
      const view = renderHook((props: { past: boolean; page: number }) => useLocalMapAnchor('dock', props.past, props.page), {
        wrapper, initialProps: { past: true, page: 2 },
      });
      const before = view.result.current.reframes;
      view.rerender({ past: true, page: 1 });
      expect(view.result.current.reframes).toBe(before + 1);
      view.rerender({ past: false, page: 3 });
      const live = view.result.current.reframes;
      view.rerender({ past: false, page: 4 });
      expect(view.result.current.reframes).toBe(live);
    });

    it('not on travel from the map, and not on a turn that never landed', () => {
      const t = setup('dock');
      const before = reframes(t);
      act(() => t.view.result.current.hold('market'));
      t.move('market');
      act(() => store.set('committedTurns', (n) => n + 1));
      expect(reframes(t)).toBe(before);
    });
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
