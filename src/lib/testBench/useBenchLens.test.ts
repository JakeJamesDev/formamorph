// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { GameLocation, Trait, TraitGroup } from '@/types';
import type { LensWorld } from './lens';
import { readLensState } from './lensStore';
import { useBenchLens } from './useBenchLens';

const traitGroups: TraitGroup[] = [{ id: 'g-origin', name: 'Origin', parentId: null, maxPicks: 1 }];
const traits: Trait[] = [
  { id: 't-sedge', name: 'Sedge-Born', groupId: 'g-origin', modifiers: [], order: 0 },
  { id: 't-reach', name: 'Reach-Born', groupId: 'g-origin', modifiers: [], order: 1 },
];
const locations: GameLocation[] = [
  { id: 'loc-market', name: 'The Long Market' },
  { id: 'loc-harbor', name: 'Harbor Steps', isStarting: true },
];

const world: LensWorld = {
  traits, traitGroups, locations, placeholders: [], stats: [],
  entities: [{ id: 'e-wren', name: 'Wren', persona: true, locations: ['loc-market'] }],
};

const mount = (props: { open: boolean; selectedLocationId: string | null }) =>
  renderHook(({ open, selectedLocationId }) => useBenchLens('w1', world, { open, selectedLocationId }), {
    initialProps: props,
  });

beforeEach(() => sessionStorage.clear());

describe('useBenchLens', () => {
  it('seeds from the editor’s selected location the moment the Bench opens', () => {
    const { result, rerender } = mount({ open: false, selectedLocationId: 'loc-market' });
    expect(result.current.lens.location).toBeNull();
    rerender({ open: true, selectedLocationId: 'loc-market' });
    expect(result.current.lens.location?.id).toBe('loc-market');
  });

  it('seeds to the starting location when the editor has no location selected', () => {
    const { result } = mount({ open: true, selectedLocationId: null });
    expect(result.current.lens.location?.id).toBe('loc-harbor');
  });

  it('holds its own once open — moving the editor’s selection does not re-aim it', () => {
    const { result, rerender } = mount({ open: true, selectedLocationId: 'loc-market' });
    rerender({ open: true, selectedLocationId: 'loc-harbor' });
    expect(result.current.lens.location?.id).toBe('loc-market');
  });

  it('survives an edit to the world — a keystroke in the editor is not a re-seed', () => {
    const { result, rerender } = renderHook(
      ({ w }) => useBenchLens('w1', w, { open: true, selectedLocationId: null }),
      { initialProps: { w: world } },
    );
    act(() => { result.current.setLocation('loc-market'); });
    rerender({ w: { ...world, locations: [...locations] } });
    expect(result.current.lens.location?.id).toBe('loc-market');
  });

  it('carries a selection across a close and re-open, over the editor’s own', () => {
    const first = mount({ open: true, selectedLocationId: 'loc-market' });
    act(() => { first.result.current.setPersona('e-wren'); });
    act(() => { first.result.current.setLocation('loc-harbor'); });
    first.unmount();

    const second = mount({ open: true, selectedLocationId: 'loc-market' });
    expect(second.result.current.lens.persona?.id).toBe('e-wren');
    expect(second.result.current.lens.location?.id).toBe('loc-harbor');
  });

  it('moves the location with a persona pick until the author picks a location', () => {
    const { result } = mount({ open: true, selectedLocationId: 'loc-harbor' });
    act(() => { result.current.setPersona('e-wren'); });
    expect(result.current.lens.location?.id).toBe('loc-market');
    act(() => { result.current.setPersona(null); });
    act(() => { result.current.setLocation('loc-harbor'); });
    act(() => { result.current.setPersona('e-wren'); });
    expect(result.current.lens.location?.id).toBe('loc-harbor');
  });

  it('records nothing until the author picks something, so a seed is not a choice', () => {
    mount({ open: true, selectedLocationId: 'loc-market' });
    expect(readLensState('w1')).toBeNull();
  });

  it('re-seeds rather than restoring a selection the world no longer has', () => {
    const first = mount({ open: true, selectedLocationId: null });
    act(() => { first.result.current.setLocation('loc-market'); });
    first.unmount();

    const shrunk: LensWorld = { ...world, locations: [locations[1]] };
    const { result } = renderHook(() =>
      useBenchLens('w1', shrunk, { open: true, selectedLocationId: null }));
    expect(result.current.lens.location?.id).toBe('loc-harbor');
  });

  describe('a requested location', () => {
    type Props = { open: boolean; requestedLocationId?: string; requestKey?: string };
    const mountRequested = (props: Props) => renderHook(
      ({ open, requestedLocationId, requestKey }: Props) =>
        useBenchLens('w1', world, { open, selectedLocationId: null, requestedLocationId, requestKey }),
      { initialProps: props },
    );

    it('aims the next open at it, over a stored pick, keeping the stored persona and storing nothing new', () => {
      const first = mount({ open: true, selectedLocationId: null });
      act(() => { first.result.current.setPersona('e-wren'); });
      act(() => { first.result.current.setLocation('loc-harbor'); });
      first.unmount();
      const stored = readLensState('w1');

      const { result, rerender } = mountRequested({ open: false, requestedLocationId: 'loc-market', requestKey: 'k1' });
      rerender({ open: true });
      expect(result.current.lens.location?.id).toBe('loc-market');
      expect(result.current.lens.persona?.id).toBe('e-wren');
      expect(readLensState('w1')).toEqual(stored);
    });

    it('aims an open lens at once', () => {
      const { result, rerender } = mountRequested({ open: true });
      expect(result.current.lens.location?.id).toBe('loc-harbor');
      rerender({ open: true, requestedLocationId: 'loc-market', requestKey: 'k1' });
      expect(result.current.lens.location?.id).toBe('loc-market');
    });

    it('wins one open only', () => {
      const { result, rerender } = mountRequested({ open: false, requestedLocationId: 'loc-market', requestKey: 'k1' });
      rerender({ open: true });
      rerender({ open: false });
      rerender({ open: true });
      expect(result.current.lens.location?.id).toBe('loc-harbor');
    });

    it('leaves the seed alone for a place the world does not author', () => {
      const { result, rerender } = mountRequested({ open: false, requestedLocationId: 'loc-found-in-play', requestKey: 'k1' });
      rerender({ open: true });
      expect(result.current.lens.location?.id).toBe('loc-harbor');
    });
  });

  it('never writes the world it reads', () => {
    const snapshot = JSON.stringify(world);
    const { result } = mount({ open: true, selectedLocationId: 'loc-market' });
    act(() => { result.current.setPersona('e-wren'); });
    expect(JSON.stringify(world)).toBe(snapshot);
  });
});
