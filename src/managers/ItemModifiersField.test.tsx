import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { ItemModifiersField } from './ItemModifiersField';
import type { Item, ItemModifierRow } from '@/types';

// The provider initializes IndexedDB storage on mount; these tests read only the store.
vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]) },
}));

const owned: ItemModifierRow = { id: 'a', kind: 'stat', statId: 'strength', facet: 'value', when: 'owned', amount: 2 };
const used: ItemModifierRow = { id: 'b', kind: 'stat', statId: 'strength', facet: 'value', when: 'used', amount: 3 };
const item = (over: Partial<Item> = {}): Item => ({ id: 'i', name: 'Potion', modifiers: [owned, used], equipRequires: [], ...over });
const renderField = (it: Item, apply = vi.fn()) => {
  render(<GameDataProvider><ItemModifiersField item={it} apply={apply} /></GameDataProvider>);
  return apply;
};
const group = (name: string) => screen.getByRole('region', { name });
const written = (apply: ReturnType<typeof vi.fn>): ItemModifierRow[] => apply.mock.calls.at(-1)![0].modifiers;

describe('ItemModifiersField', () => {
  it('lists each row under its When', () => {
    renderField(item());
    expect(within(group('While Owned')).getAllByRole('spinbutton', { name: 'Amount' }).map((input) => (input as HTMLInputElement).value)).toEqual(['2']);
    expect(within(group('After Use')).getAllByRole('spinbutton', { name: 'Amount' }).map((input) => (input as HTMLInputElement).value)).toEqual(['3']);
    expect(within(group('While Equipped')).queryByRole('spinbutton', { name: 'Amount' })).toBeNull();
  });

  it('adds a stat or trait row under the group it was added in, keeping every other row', () => {
    const apply = renderField(item());
    fireEvent.click(within(group('While Equipped')).getByRole('button', { name: 'Add Stat' }));
    expect(written(apply)).toEqual([owned, used, { id: expect.any(String), kind: 'stat', statId: '', facet: 'value', amount: 0, when: 'equipped' }]);
    fireEvent.click(within(group('On First Obtain')).getByRole('button', { name: 'Add Trait' }));
    expect(written(apply).at(-1)).toEqual({ id: expect.any(String), kind: 'trait', traitId: '', when: 'firstObtain' });
  });

  it('sets a duration only where a row acts once, with Instant and no Permanent', () => {
    const apply = renderField(item());
    expect(within(group('While Owned')).queryByRole('combobox', { name: 'Duration' })).toBeNull();
    const duration = within(group('After Use')).getByRole('combobox', { name: 'Duration' });
    expect(duration).toHaveTextContent('Instant');
    fireEvent.keyDown(duration, { key: 'Enter' });
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toContain('Instant');
    expect(options).not.toContain('Permanent');
    fireEvent.click(screen.getByRole('option', { name: 'Hour' }));
    expect(written(apply).find((row) => row.id === 'b')).toEqual({ ...used, duration: { kind: 'time', hours: 1 } });
  });

  it('writes a timed row back to Instant by dropping its duration', () => {
    const apply = renderField(item({ modifiers: [owned, { ...used, duration: { kind: 'time', hours: 8 } }] }));
    fireEvent.keyDown(within(group('After Use')).getByRole('combobox', { name: 'Duration' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('option', { name: 'Instant' }));
    expect(written(apply).find((row) => row.id === 'b')).toEqual(used);
  });

  it('removes one row and keeps the rest', () => {
    const apply = renderField(item());
    fireEvent.click(within(group('While Owned')).getByRole('button', { name: 'Remove Stat' }));
    expect(written(apply)).toEqual([used]);
  });
});
