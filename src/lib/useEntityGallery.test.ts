// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useEntityGallery } from './useEntityGallery';
import type { GateInput } from './traitGates';
import type { Picture } from './layeredImages';
import { usePlaythroughStoreOptional } from '@/contexts/GameplayContext';
import type { PlaythroughStore } from './playthroughState';
import type { GalleryImage, GameLocation, GenericStates, MediaOverrides, StatRequirement } from '@/types';

type IndexMap = Record<string, number>;
const state = vi.hoisted(() => ({
  index: {} as IndexMap, health: 50,
}));

vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  const { usePlaythroughStore } = seededPlaythroughStore(() => ({ personaRef: { source: 'none' } }));
  return { usePlaythroughStoreOptional: usePlaythroughStore };
});
vi.mock('@/contexts/useGameViewSlice', () => ({
  useGameView: () => state.index,
  useGameViewOptional: () => null,
  useGameViewSetter: () => (update: IndexMap | ((prev: IndexMap) => IndexMap)) => {
    state.index = typeof update === 'function' ? update(state.index) : update;
  },
}));

// The world's Media List: the pictures a script can name.
vi.mock('./useMediaList', () => ({
  useMediaList: () => ({
    'm-captain': { id: 'm-captain', name: 'Captain', kind: 'image', data: 'captain' },
    'm-scout': { id: 'm-scout', name: 'Scout', kind: 'image', data: 'scout' },
  }),
}));

// The turn on screen: Sedge's Health is the one stat the rules below read.
vi.mock('./useViewedGates', () => ({
  useViewedGates: (): { gateInput: GateInput } => ({ gateInput: {
    global: { traits: [], groups: [] },
    owners: [],
    active: { global: [], owners: {} },
    stats: { global: {}, owners: { sedge: { health: { name: 'Health', value: state.health, min: 0, max: 100 } } } },
    entities: [{ id: 'sedge', name: 'Sedge' }],
    persona: { source: 'none' },
  } }),
}));

/** The live playthrough the gallery reads its overrides from: the store a game holds. */
const storeOf = usePlaythroughStoreOptional as () => PlaythroughStore;
function livePlay(play: { overrides?: MediaOverrides; generics?: GenericStates; here?: string | undefined }) {
  act(() => {
    const store = storeOf();
    if (play.overrides) store.set('mediaOverrides', play.overrides);
    if (play.generics) store.set('genericStates', play.generics);
    if ('here' in play) store.set('currentLocation', play.here ? ({ id: play.here } as GameLocation) : null);
  });
}

beforeEach(() => { state.index = {}; state.health = 50; livePlay({ overrides: {}, generics: {}, here: undefined }); });

const three = { id: 'sedge', images: [{ data: 'a' }, { data: 'b' }, { data: 'c' }] };
const hurt: StatRequirement = { kind: 'stat', id: 'health', operator: '<', value: 20, unit: 'raw' };
const whenHurt = (data: string): GalleryImage => ({ data, requires: [{ all: [hurt] }] });
/** The middle image shows only while Sedge is hurt. */
const gated = { id: 'sedge', images: [{ data: 'a' }, whenHurt('wounded'), { data: 'c' }] };

const shownOf = (current: { images: readonly Picture[]; imageIndex: number }) => current.images[current.imageIndex];

describe('useEntityGallery', () => {
  it('starts on the primary and steps forward', () => {
    const { result, rerender } = renderHook(() => useEntityGallery(three));
    expect(result.current.imageIndex).toBe(0);

    act(() => result.current.onImageStep(1));
    rerender();
    expect(result.current.imageIndex).toBe(1);
  });

  it('wraps past the end', () => {
    state.index = { sedge: 2 };
    const { result, rerender } = renderHook(() => useEntityGallery(three));
    act(() => result.current.onImageStep(1));
    rerender();
    expect(result.current.imageIndex).toBe(0);
  });

  it('wraps backwards off the front, where a bare modulo would go negative', () => {
    const { result, rerender } = renderHook(() => useEntityGallery(three));
    act(() => result.current.onImageStep(-1));
    rerender();
    expect(result.current.imageIndex).toBe(2);
  });

  it('reads a stale index from a shrunk gallery as the primary, and steps from there', () => {
    state.index = { sedge: 7 };
    const { result } = renderHook(() => useEntityGallery(three));
    expect(shownOf(result.current)).toBe('a');
    act(() => result.current.onImageStep(1));
    expect(state.index.sedge).toBe(1);
  });

  it('does nothing for an entity with a single picture', () => {
    const { result } = renderHook(() => useEntityGallery({ id: 'lone', images: [{ data: 'a' }] }));
    act(() => result.current.onImageStep(1));
    expect(state.index).toEqual({});
  });

  it('leaves other entities alone', () => {
    state.index = { other: 3 };
    const { result } = renderHook(() => useEntityGallery(three));
    act(() => result.current.onImageStep(1));
    expect(state.index).toEqual({ other: 3, sedge: 1 });
  });

  it('is inert without an entity', () => {
    const { result } = renderHook(() => useEntityGallery(undefined));
    expect(result.current.imageIndex).toBe(0);
    expect(result.current.images).toEqual([]);
    act(() => result.current.onImageStep(1));
    expect(state.index).toEqual({});
  });
});

describe('useEntityGallery — visibility rules', () => {
  it('lists only the visible images, in author order', () => {
    const { result, rerender } = renderHook(() => useEntityGallery(gated));
    expect(result.current.images).toEqual(['a', 'c']);
    state.health = 10;
    rerender();
    expect(result.current.images).toEqual(['a', 'wounded', 'c']);
  });

  it('keeps the player’s image when it stays visible as the list changes', () => {
    // A fourth image, so the player's image moves position as the wounded one comes and goes.
    const four = { ...gated, images: [...gated.images, { data: 'd' }] };
    state.health = 10;
    state.index = { sedge: 2 };
    const { result, rerender } = renderHook(() => useEntityGallery(four));
    expect(result.current.imageIndex).toBe(2);
    expect(shownOf(result.current)).toBe('c');
    state.health = 90;
    rerender();
    expect(result.current.imageIndex).toBe(1);
    expect(shownOf(result.current)).toBe('c');
  });

  it('lands on the primary when the player’s image hides, and returns to it when it shows again', () => {
    state.health = 10;
    state.index = { sedge: 1 };
    const { result, rerender } = renderHook(() => useEntityGallery(gated));
    expect(shownOf(result.current)).toBe('wounded');

    state.health = 90;
    rerender();
    expect(shownOf(result.current)).toBe('a');
    // Viewing a turn never writes gallery state (Q35).
    expect(state.index).toEqual({ sedge: 1 });

    state.health = 10;
    rerender();
    expect(shownOf(result.current)).toBe('wounded');
  });

  it('pages over the visible images only, wrapping both ways', () => {
    const { result, rerender } = renderHook(() => useEntityGallery(gated));
    act(() => result.current.onImageStep(1));
    rerender();
    expect(shownOf(result.current)).toBe('c');
    act(() => result.current.onImageStep(1));
    rerender();
    expect(shownOf(result.current)).toBe('a');
    act(() => result.current.onImageStep(-1));
    rerender();
    expect(shownOf(result.current)).toBe('c');
  });

  it('steps from the primary when the player’s image is hidden', () => {
    state.index = { sedge: 1 };
    const { result } = renderHook(() => useEntityGallery(gated));
    act(() => result.current.onImageStep(1));
    expect(state.index.sedge).toBe(2);
  });

  it('shows a script’s override first, over a rule that picks another image, until it clears', () => {
    state.health = 10;
    livePlay({ overrides: { entities: { sedge: { image: 'm-captain' } } } });
    const { result, rerender } = renderHook(() => useEntityGallery(gated));
    expect(result.current.images).toEqual(['captain', 'a', 'wounded', 'c']);
    expect(shownOf(result.current)).toBe('captain');
    livePlay({ overrides: {} });
    rerender();
    expect(result.current.images).toEqual(['a', 'wounded', 'c']);
  });

  it('shows each Generic Entity Instance’s own override, for the one standing where the player is', () => {
    livePlay({
      generics: { sedge: { north: { position: 'gate', lastRun: 0 }, south: { position: 'hall', lastRun: 0 } } },
      overrides: { instances: { sedge: { north: { image: 'm-captain' }, south: { image: 'm-scout' } } } },
      here: 'gate',
    });
    const { result, rerender } = renderHook(() => useEntityGallery(three));
    expect(shownOf(result.current)).toBe('captain');
    livePlay({ here: 'hall' });
    rerender();
    expect(shownOf(result.current)).toBe('scout');
  });

  it('shows nothing when every image hides', () => {
    const { result } = renderHook(() => useEntityGallery({ id: 'sedge', images: [whenHurt('x'), whenHurt('y')] }));
    expect(result.current.images).toEqual([]);
    act(() => result.current.onImageStep(1));
    expect(state.index).toEqual({});
  });
});
