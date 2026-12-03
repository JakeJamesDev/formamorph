import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { bodyFixture } from '@/test/bodyFixture';
import type { Effect, Trait, TraitRow } from '@/types';
import { MODIFIER_KINDS, type StatTokenOverride } from './ModifierSentence';
import { ModifierWorldContext, type ModifierWorld } from './modifierWorld';
import { ModifiersField } from './ModifiersField';

const brave = { id: 'brave', name: 'Brave' } as Trait;
const howl = { id: 'howl', name: 'Howl' } as Trait;
const poison = { id: 'poison', name: 'Poison' } as Effect;
const wolf = bodyFixture({ id: 'wolf', name: 'Wolf', entries: [] });

const WORLD: ModifierWorld = {
  statOwners: [],
  traitOwners: [{ id: 'hero', name: 'Hero', traits: [brave] }, { id: 'pack', name: 'Pack', traits: [howl, brave] }],
  effects: [poison],
  bodies: [wolf],
  label: (name) => name,
  traitLabel: (name) => name,
};

const statToken: StatTokenOverride<TraitRow> = {
  text: (row) => (row.statId === 'vigor' ? 'Vigor' : 'a stat'),
  editor: () => <p>stat picker</p>,
};

const rows: TraitRow[] = [
  { id: 's', kind: 'stat', statId: 'vigor', facet: 'value', amount: 2 },
  { id: 't', kind: 'trait', traitId: 'howl' },
  { id: 'e', kind: 'effect', effectId: 'poison', power: 2 },
  { id: 'd', kind: 'body', pick: { kind: 'body', id: 'wolf' } },
];

const renderField = (list: TraitRow[], traitOwnerId?: string, world = WORLD, onOpenEffects?: () => void) => {
  const onChange = vi.fn();
  render(
    <ModifierWorldContext.Provider value={world}>
      <ModifiersField
        rows={list} kinds={MODIFIER_KINDS} onChange={onChange} statToken={statToken} traitOwnerId={traitOwnerId} onOpenEffects={onOpenEffects}
      />
    </ModifierWorldContext.Provider>,
  );
  return onChange;
};
const sentences = () => screen.getAllByRole('paragraph').map((p) => p.textContent);
const openAdd = () => fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
const traitOptions = () => {
  fireEvent.click(screen.getByRole('button', { name: /^Trait:/ }));
  fireEvent.keyDown(screen.getByRole('combobox', { name: 'Trait' }), { key: 'Enter' });
  return screen.getAllByRole('option').map((option) => option.textContent);
};

describe("a trait's Modifiers field", () => {
  it('reads each kind as a capitalized sentence with no When token and no duration', () => {
    renderField(rows);
    expect(sentences()).toEqual([
      'Modify Vigor by +2.', 'Give Howl.', 'Apply Poison at power 2.', 'Set the Body to Wolf.',
    ]);
    expect(screen.queryByRole('button', { name: /^When:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Duration:/ })).toBeNull();
  });

  it("edits a stat row through the host's stat token", () => {
    renderField(rows);
    fireEvent.click(screen.getByRole('button', { name: 'Stat: Vigor' }));
    expect(screen.getByText('stat picker')).toBeInTheDocument();
  });

  it('shows "No modifiers yet" only on an empty list', () => {
    renderField([]);
    expect(screen.getByText('No modifiers yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a modifier…' })).toBeInTheDocument();
  });

  it('opens the kinds directly from "Add a modifier…" and adds a row of the picked kind with no When', () => {
    const onChange = renderField(rows.slice(0, 1));
    openAdd();
    expect(screen.queryByRole('button', { name: /^While/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add Stat' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Trait' }));
    expect(onChange).toHaveBeenLastCalledWith([rows[0], { id: expect.any(String), kind: 'trait', traitId: '' }]);
  });

  it('refuses a second Body row', () => {
    renderField(rows);
    openAdd();
    const addBody = screen.getByRole('button', { name: /^Add Body/ });
    expect(addBody).toBeDisabled();
    expect(addBody).toHaveTextContent('Has a Body');
  });

  it('links to the Effects tab while the world has no Effects', () => {
    const onOpenEffects = vi.fn();
    renderField([], undefined, { ...WORLD, effects: [] }, onOpenEffects);
    openAdd();
    expect(screen.getByRole('button', { name: /^Add Effect/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Effects' }));
    expect(onOpenEffects).toHaveBeenCalledOnce();
  });

  it("lists only the owner's tree in the trait token on an entity's trait", () => {
    renderField([{ id: 't', kind: 'trait', traitId: '' }], 'pack');
    expect(traitOptions()).toEqual(['Howl', 'Brave']);
  });

  it('lists every owner in the trait token on a world trait', () => {
    renderField([{ id: 't', kind: 'trait', traitId: '' }]);
    expect(traitOptions()).toEqual(['Brave', 'Howl']);
  });

  it('removes one row and keeps the rest', () => {
    const onChange = renderField(rows);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Trait' }));
    expect(onChange).toHaveBeenLastCalledWith([rows[0], rows[2], rows[3]]);
  });
});
