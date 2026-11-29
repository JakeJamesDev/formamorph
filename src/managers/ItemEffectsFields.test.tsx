import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { ItemEffectsFields } from './ItemEffectsFields';
import type { Item, ItemStatEffect } from '@/types';

// The provider initializes IndexedDB storage on mount; these tests read only the store.
vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]) },
}));

const row = (id: string, timing: ItemStatEffect['timing'], over: Partial<ItemStatEffect> = {}): ItemStatEffect =>
  ({ id, statId: 'strength', facet: 'value', timing, amount: 2, op: 'add', ...over });
const item = (over: Partial<Item>): Item => ({
  id: 'i', name: 'Potion', traitEffects: [], equipRequires: [],
  statEffects: [row('a', 'owned'), row('b', 'used')], ...over,
});
const renderFields = (it: Item, apply = vi.fn()) => {
  render(<GameDataProvider><ItemEffectsFields item={it} apply={apply} /></GameDataProvider>);
  return apply;
};

describe('ItemEffectsFields — After Use', () => {
  it('shows an After Use row with no Duration, since timed work is an Effect', () => {
    renderFields(item({ uses: 1 }));
    expect(screen.getAllByRole('combobox', { name: 'Timing' })).toHaveLength(2);
    expect(screen.queryByRole('combobox', { name: 'Duration' })).toBeNull();
  });

  it('shows it, and offers After Use, on an item with no Uses (Q25)', () => {
    renderFields(item({}));
    expect(screen.getAllByRole('combobox', { name: 'Timing' })).toHaveLength(2);
    fireEvent.keyDown(screen.getAllByRole('combobox', { name: 'Timing' })[0], { key: 'Enter' });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toContain('After Use');
  });

  it('writes a row turned After Use with no duration', () => {
    const apply = renderFields(item({ uses: 1 }));
    fireEvent.keyDown(screen.getAllByRole('combobox', { name: 'Timing' })[0], { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: 'After Use' }));
    expect(apply.mock.calls[0][0].statEffects[0]).toEqual(row('a', 'used'));
  });
});
