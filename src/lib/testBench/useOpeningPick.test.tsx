import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useOpeningPick } from './useOpeningPick';
import type { LensWorld } from './lens';

const world = (name: string, opening: string) => ({
  worldOverview: { name, openings: [{ id: 'o1', name: opening, text: 'You wake.' }] },
  entities: [], locations: [], placeholders: [],
}) as unknown as LensWorld;

describe('useOpeningPick', () => {
  // The Bench publishes the groups, so a new identity would draw every reader of them a second time.
  it('keeps the groups through a world edit that leaves them alone, and renews them for one that does not', () => {
    const { result, rerender } = renderHook((w: LensWorld) => useOpeningPick('w1', w), { initialProps: world('Fen', 'Dawn') });
    const first = result.current.groups;
    rerender(world('Fen Renamed', 'Dawn'));
    expect(result.current.groups).toBe(first);
    rerender(world('Fen Renamed', 'Dusk'));
    expect(result.current.groups[0].options[0].label).toBe('Dusk');
  });
});
