import { describe, it, expect, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { Entity, MorphBinding, Stat } from '@/types';
import { playedLook, type LookStats } from '@/lib/avatarLook';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import type { EntityStatValues } from '@/types';

const play = vi.hoisted(() => ({
  playerLookStats: { stats: [], authored: [] } as unknown,
}));
vi.mock('@/contexts/GameplayContext', async () => {
  const { seededPlaythroughStore } = await import('@/test/seededPlaythroughStore');
  const { usePlaythroughStore } = seededPlaythroughStore(() => ({}));
  return { usePlaythroughStore };
});
vi.mock('@/contexts/useGameViewSlice', () => ({
  useGameView: (key: string) => ({ userPage: null, viewEntityStatEnabled: {}, viewEntityLookTraits: {}, playerLookStats: play.playerLookStats })[key],
}));

import { useEntityStatMorphs } from './useEntityStatMorphs';

const bind = (...names: string[]): MorphBinding[] => names.map((name) => ({ name }));
const stat = (partial: Partial<Stat> & Pick<Stat, 'id'>): Stat =>
  ({ name: partial.id, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], ...partial }) as Stat;

const globalFat = stat({ id: 'fat', value: 50, morphBindings: bind('Belly') });
const ownBust = stat({ id: 'bust', value: 100, morphBindings: bind('Chest') });
const ownTail = stat({ id: 'tail', value: 100, morphBindings: bind('Tail') });
const hero = { id: 'hero', stats: [ownBust], statGroups: [] } as unknown as Entity;
const bystander = { id: 'npc', stats: [ownBust], statGroups: [] } as unknown as Entity;
const youRow = { id: '__you', name: 'You' } as unknown as Entity;
const heightPin: LookStats['traits'] = { on: [], active: [{ ownerId: null, traitId: 't', morphPins: [{ name: 'Height', value: 0.8 }] }] };

const storeOf = usePlaythroughStore;

/** The sliders a model wears once it reports its keys, with the played look the game builds once. */
function morphsFor(entity: Entity, played: boolean, traits?: LookStats['traits']) {
  // The entity stats of the turn on screen.
  storeOf().set('entityStats', { [hero.id]: [ownBust], [bystander.id]: [ownBust], custom: [ownTail] } as unknown as EntityStatValues);
  const look = playedLook(
    { stats: [globalFat], authored: [globalFat], enabled: { fat: true } },
    [
      { id: hero.id, held: [ownBust], authored: [ownBust], enabled: { bust: true } },
      { id: 'custom', held: [ownTail], authored: [ownTail], enabled: { tail: true } },
    ],
  );
  play.playerLookStats = { ...look, ...(traits && { traits }) };
  const { result } = renderHook(() => useEntityStatMorphs(entity, played));
  act(() => result.current.onCatalog(['Belly', 'Chest', 'Tail', 'Height']));
  return result.current.morphs;
}

describe('useEntityStatMorphs: the played model', () => {
  it('moves for a bound global stat', () => {
    expect(morphsFor(hero, true).Belly).toBe(0.5);
  });
  it('moves for a bound stat the persona owns, and one its other played entity owns', () => {
    const morphs = morphsFor(hero, true);
    expect(morphs.Chest).toBe(1);
    expect(morphs.Tail).toBe(1);
  });
  it('moves for a trait pin', () => {
    expect(morphsFor(hero, true, heightPin).Height).toBe(0.8);
  });
  it('reads one look whether the persona or the You row is shown', () => {
    expect(morphsFor(youRow, true, heightPin)).toEqual(morphsFor(hero, true, heightPin));
  });
});

describe('useEntityStatMorphs: a non-played entity', () => {
  it('reads only its own stats and pins', () => {
    expect(morphsFor(bystander, false, heightPin)).toEqual({ Chest: 1 });
  });
});
