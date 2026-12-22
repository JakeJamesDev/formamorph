import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { bodyFixture } from '@/test/bodyFixture';
import type { Effect, Skill, Stat, Trait, TraitRow } from '@/types';
import { MODIFIER_KINDS, type StatTokenOverride } from './ModifierSentence';
import { ModifierWorldContext, type ModifierWorld } from './modifierWorld';
import { ModifiersField } from './ModifiersField';

const brave = { id: 'brave', name: 'Brave' } as Trait;
const howl = { id: 'howl', name: 'Howl' } as Trait;
const poison = { id: 'poison', name: 'Poison' } as Effect;
const spark = { id: 'spark', name: 'Spark' } as Skill;
const wolf = bodyFixture({ id: 'wolf', name: 'Wolf', entries: [] });

const WORLD: ModifierWorld = {
  statOwners: [],
  traitOwners: [{ id: 'hero', name: 'Hero', traits: [brave] }, { id: 'pack', name: 'Pack', traits: [howl, brave] }],
  effects: [poison],
  bodies: [wolf],
  skills: [spark],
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

  it('reads a Skill row by name, by its noun while blank, and as unknown when the world lacks it, and picks another', () => {
    const grant = (id: string, skillId: string): TraitRow => ({ id, kind: 'skill', skillId });
    const onChange = renderField([grant('a', 'spark'), grant('b', ''), grant('c', 'gone')]);
    expect(sentences()).toEqual(['Give Spark.', 'Give a Skill.', 'Give Unknown Skill.']);
    fireEvent.click(screen.getByRole('button', { name: 'Skill: Unknown Skill' }));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Skill' }), { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Spark' }), { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith([grant('a', 'spark'), grant('b', ''), grant('c', 'spark')]);
  });

  it("lists only the owner's tree in the trait token on an entity's trait", () => {
    renderField([{ id: 't', kind: 'trait', traitId: '' }], 'pack');
    expect(traitOptions()).toEqual(['Howl', 'Brave']);
  });

  it('lists every owner in the trait token on a world trait', () => {
    renderField([{ id: 't', kind: 'trait', traitId: '' }]);
    expect(traitOptions()).toEqual(['Brave', 'Howl']);
  });

  describe('a Regen row', () => {
    const regen: TraitRow = { id: 's', kind: 'stat', statId: 'vigor', facet: 'regen', amount: -300, regenUnit: 'minutes' };
    const pick = (box: string, option: string) => {
      fireEvent.keyDown(screen.getByRole('combobox', { name: box }), { key: 'Enter' });
      fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
    };

    it('reads its amount per its own unit, and per hour with no unit', () => {
      renderField([regen, { id: 'h', kind: 'stat', statId: 'vigor', facet: 'regen', amount: -50 }]);
      expect(sentences()).toEqual(['Modify Vigor Regen by -5 per minute.', 'Modify Vigor Regen by -50 per hour.']);
    });

    it('stores a typed amount per hour', () => {
      const onChange = renderField([regen]);
      fireEvent.click(screen.getByRole('button', { name: 'Amount: -5 per minute' }));
      fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '-2' } });
      expect(onChange).toHaveBeenLastCalledWith([{ ...regen, amount: -120 }]);
    });

    it('keeps the number shown when the unit changes', () => {
      const onChange = renderField([regen]);
      fireEvent.click(screen.getByRole('button', { name: 'Amount: -5 per minute' }));
      pick('Regen Unit', 'Day');
      expect(onChange).toHaveBeenLastCalledWith([{ ...regen, amount: -5 / 24, regenUnit: 'days' }]);
    });

    it("takes its stat's unit when a row turns to Regen, and offers no unit on another facet", () => {
      const perMinute = { ...statToken, stat: () => ({ regenUnit: 'minutes' }) as Stat };
      const onChange = vi.fn();
      const max: TraitRow = { id: 's', kind: 'stat', statId: 'vigor', facet: 'max', amount: 5 };
      render(
        <ModifierWorldContext.Provider value={WORLD}>
          <ModifiersField<TraitRow> rows={[max]} kinds={MODIFIER_KINDS} onChange={onChange} statToken={perMinute} />
        </ModifierWorldContext.Provider>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Amount: +5' }));
      expect(screen.queryByRole('combobox', { name: 'Regen Unit' })).toBeNull();
      fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Amount' }), { key: 'Escape' });
      fireEvent.click(screen.getByRole('button', { name: 'Stat: Vigor Max' }));
      pick('Facet', 'Regen');
      expect(onChange).toHaveBeenLastCalledWith([{ ...max, facet: 'regen', amount: 300, regenUnit: 'minutes' }]);
    });
  });

  it('removes one row and keeps the rest', () => {
    const onChange = renderField(rows);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Trait' }));
    expect(onChange).toHaveBeenLastCalledWith([rows[0], rows[2], rows[3]]);
  });
});
