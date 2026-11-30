import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GameDataProvider } from '@/contexts/GameDataContext';
import { RuleSourceContext, type RuleSource } from '@/contexts/RuleSourceContext';
import type { GateInput } from '@/lib/traitGates';
import { ModifierRowsEditor } from './ModifierRowsEditor';
import type { ModifierRow, TraitRow } from '@/types';

// The provider initializes IndexedDB storage on mount; these tests read only the store.
vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]) },
}));

const owners = [
  { id: 'hero', name: 'Hero', traits: [{ id: 'brave', name: 'Brave', modifiers: [] }] },
  { id: 'wolf', name: 'Wolf', traits: [{ id: 'howl', name: 'Howl', modifiers: [] }, { id: 'brave', name: 'Brave', modifiers: [] }] },
];
const source = (): RuleSource => ({ gateInput: { owners } as unknown as GateInput, placeholders: [], offWorld: false });

const renderRows = (rows: TraitRow[], traitOwnerId?: string) => {
  const onChange = vi.fn();
  render(
    <GameDataProvider>
      <RuleSourceContext.Provider value={source}>
        <ModifierRowsEditor<TraitRow>
          rows={rows} onChange={onChange} once={false} kinds={['stat', 'trait', 'effect']} adopt={(row: ModifierRow) => row as TraitRow}
          traitOwnerId={traitOwnerId}
        />
      </RuleSourceContext.Provider>
    </GameDataProvider>,
  );
  return onChange;
};

describe("a trait's row list", () => {
  it('offers Add Trait and Add Effect beside Add Stat, and Add Trait writes a trait row', () => {
    const onChange = renderRows([]);
    expect(screen.getByRole('button', { name: 'Add Stat' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Effect' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Trait' }));
    expect(onChange).toHaveBeenLastCalledWith([{ id: expect.any(String), kind: 'trait', traitId: '' }]);
  });

  it("lists only the owner's own tree on an entity's trait", () => {
    renderRows([{ id: 'r', kind: 'trait', traitId: '' }], 'wolf');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Trait' }), { key: 'Enter' });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Howl', 'Brave']);
  });

  it('lists every owner on a world trait, and shows no duration on either row', () => {
    renderRows([{ id: 'r', kind: 'trait', traitId: '' }, { id: 'e', kind: 'effect', effectId: '' }]);
    expect(screen.queryByText(/Duration/)).toBeNull();
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Trait' }), { key: 'Enter' });
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Brave', 'Howl']);
  });
});
