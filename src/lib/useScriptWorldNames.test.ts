// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Connection, GameLocation } from '@/types';
import { useScriptWorldNames } from './useScriptWorldNames';

const locations: GameLocation[] = [{ id: 'mill', name: 'Old Mill' }, { id: 'inn', name: 'Inn' }];
const connections: Connection[] = [{ id: 'c', a: 'mill', b: 'inn', aToB: { hint: 'a trapdoor' } }];

// The list holds Calm first; the tree shows Venom, in a group, above it.
const effects = [{ id: 'calm', name: 'Calm', order: 1 }, { id: 'venom', name: 'Venom', groupId: 'poisons', order: 5 }];
const effectGroups = [{ id: 'poisons', name: 'Poisons', parentId: null, order: 0 }];

vi.mock('@/contexts/GameDataContext', () => ({
  useGameDataOptional: () => ({ locations, connections, effects, effectGroups, playStats: [], stats: [], statGroups: [], entities: [], worldPlaceholders: [] }),
}));
vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'));
vi.mock('./useStatEditorWorld', () => ({
  useStatEditorWorld: () => ({
    placeholders: [], placeholderGroups: [], placeholderOwners: undefined, traits: [], traitGroups: [], playEntities: [], entityGroups: [], dictionaries: [],
  }),
}));

describe('useScriptWorldNames', () => {
  it('names Effects to script boxes in Effects-tab order', () => {
    const { result } = renderHook(() => useScriptWorldNames());
    expect(result.current.names.effects.map((effect) => effect.name)).toEqual(['Venom', 'Calm']);
  });

  it('reads an open world’s places and records as known', () => {
    const { result } = renderHook(() => useScriptWorldNames());
    expect(result.current.names.offWorld).toBeUndefined();
  });

  it('opens Test Code’s world with the editor’s Connections, so exits read as the router does', () => {
    const { result } = renderHook(() => useScriptWorldNames());
    expect(result.current.world).toMatchObject({ locations, connections });
  });
});
