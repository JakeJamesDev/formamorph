import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { bodyFixture } from '@/test/bodyFixture';
import type { Effect, Item, ItemModifierRow, Skill, Stat, Trait } from '@/types';
import { ItemModifiersField } from './ItemModifiersField';
import { ModifierWorldContext, type ModifierWorld } from './modifierWorld';

const vigor = { id: 'vigor', name: 'Vigor' } as Stat;
const brave = { id: 'brave', name: 'Brave' } as Trait;
const poison = { id: 'poison', name: 'Poison' } as Effect;
const spark = { id: 'spark', name: 'Spark' } as Skill;
const wolf = bodyFixture({ id: 'wolf', name: 'Wolf', entries: [] });

const worldOf = (over: Partial<ModifierWorld> = {}): ModifierWorld => ({
  statOwners: [{ id: 'hero', name: 'Hero', stats: [vigor] }],
  traitOwners: [{ id: 'hero', name: 'Hero', traits: [brave] }],
  effects: [poison],
  bodies: [wolf],
  skills: [spark],
  label: (name) => name,
  traitLabel: (name) => name,
  ...over,
});

const owned: ItemModifierRow = { id: 'a', kind: 'stat', statId: 'vigor', facet: 'value', when: 'owned', amount: 2 };
const used: ItemModifierRow = { id: 'b', kind: 'stat', statId: 'vigor', facet: 'value', when: 'used', amount: 3 };
const item = (modifiers: ItemModifierRow[] = [owned, used]): Item => ({ id: 'i', name: 'Potion', modifiers, equipRequires: [] });

const renderField = (it: Item, world = worldOf(), onOpenEffects?: () => void, onOpenSkills?: () => void) => {
  const apply = vi.fn();
  render(
    <ModifierWorldContext.Provider value={world}>
      <ItemModifiersField item={it} apply={apply} onOpenEffects={onOpenEffects} onOpenSkills={onOpenSkills} />
    </ModifierWorldContext.Provider>,
  );
  return apply;
};
const written = (apply: ReturnType<typeof vi.fn>): ItemModifierRow[] => apply.mock.calls.at(-1)![0].modifiers;
/** Each sentence's text, top to bottom. */
const sentences = () => screen.getAllByRole('paragraph').map((p) => p.textContent);
const group = (name: string) => screen.getByRole('region', { name });
const openAdd = () => fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
const pickWhen = (label: string) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
const token = (name: RegExp, scope: HTMLElement = document.body) => within(scope).getByRole('button', { name });

describe('ItemModifiersField', () => {
  it('reads each kind as a sentence led by its When', () => {
    renderField(item([
      { id: 's', kind: 'stat', statId: 'vigor', facet: 'max', when: 'equipped', amount: -1 },
      { id: 't', kind: 'trait', traitId: 'brave', when: 'owned' },
      { id: 'e', kind: 'effect', effectId: 'poison', when: 'used', power: 2, duration: { kind: 'time', hours: 1 } },
      { id: 'f', kind: 'effect', effectId: 'poison', when: 'used' },
      { id: 'g', kind: 'effect', effectId: 'poison', when: 'used', duration: { kind: 'permanent' } },
      { id: 'd', kind: 'body', pick: { kind: 'body', id: 'wolf' }, when: 'firstObtain' },
      { id: 'u', kind: 'stat', statId: 'vigor', facet: 'value', when: 'firstObtain', amount: 4 },
    ]));
    expect(sentences()).toEqual([
      'While equipped, modify Vigor Max by -1.',
      'While owned, give Brave.',
      'On first obtain, set the Body to Wolf permanently.',
      'On first obtain, modify Vigor by +4 permanently.',
      'After use, apply Poison at power 2 for 1 hour.',
      "After use, apply Poison at full power for the Effect's duration.",
      'After use, apply Poison at full power until removed.',
    ]);
  });

  it('reads an unset token as its noun', () => {
    renderField(item([
      { id: 's', kind: 'stat', statId: '', facet: 'value', when: 'owned', amount: 0 },
      { id: 't', kind: 'trait', traitId: '', when: 'owned' },
      { id: 'e', kind: 'effect', effectId: '', when: 'owned' },
      { id: 'd', kind: 'body', when: 'owned' },
    ]));
    expect(sentences()).toEqual([
      'While owned, modify a stat by +0.', 'While owned, give a trait.', 'While owned, apply an Effect at full power.', 'While owned, set the Body to a Body.',
    ]);
  });

  it('sorts rows by When, keeping stored order within one, in a region per When', () => {
    renderField(item([used, owned, { ...owned, id: 'c', amount: 5 }, { ...used, id: 'e', when: 'equipped' }]));
    expect(sentences()).toEqual([
      'While equipped, modify Vigor by +3.', 'While owned, modify Vigor by +2.', 'While owned, modify Vigor by +5.', 'After use, modify Vigor by +3 permanently.',
    ]);
    expect(within(group('While Owned')).getAllByRole('paragraph')).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'On First Obtain' })).toBeNull();
  });

  it('shows "No modifiers yet" only on an empty item', () => {
    renderField(item([]));
    expect(screen.getByText('No modifiers yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a modifier…' })).toBeInTheDocument();
  });

  it('moves a row by its When token to the end of the new When, dropping a duration where the row acts all the time', () => {
    const timed: ItemModifierRow = { ...used, duration: { kind: 'time', hours: 2 } };
    const equipped: ItemModifierRow = { ...owned, id: 'q', when: 'equipped' };
    const apply = renderField(item([timed, equipped, owned]));
    fireEvent.click(token(/^When: After use/));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['While Equipped', 'While Owned', 'On First Obtain', 'After Use']);
    fireEvent.click(screen.getByRole('option', { name: 'While Equipped' }));
    expect(written(apply)).toEqual([equipped, owned, { ...used, when: 'equipped' }]);
  });

  it('keeps a duration when a row moves between Whens that act once', () => {
    const timed: ItemModifierRow = { ...used, duration: { kind: 'time', hours: 2 } };
    const apply = renderField(item([timed]));
    fireEvent.click(token(/^When: After use/));
    fireEvent.click(screen.getByRole('option', { name: 'On First Obtain' }));
    expect(written(apply)).toEqual([{ ...timed, when: 'firstObtain' }]);
  });

  it('adds a row of the picked kind in the picked When, after the Whens and their hints', () => {
    const apply = renderField(item());
    openAdd();
    expect(screen.getByRole('button', { name: /^While Equipped/ })).toHaveTextContent('Changes the owner while the item is equipped');
    pickWhen('On First Obtain');
    fireEvent.click(screen.getByRole('button', { name: 'Add Trait' }));
    expect(written(apply)).toEqual([owned, used, { id: expect.any(String), kind: 'trait', traitId: '', when: 'firstObtain' }]);
    expect(screen.queryByRole('button', { name: 'Add Stat' })).toBeNull();
  });

  it('goes back from the kinds to the Whens', () => {
    renderField(item());
    openAdd();
    pickWhen('After Use');
    fireEvent.click(screen.getByRole('button', { name: 'After Use' }));
    expect(screen.getByRole('button', { name: /^While Owned/ })).toBeInTheDocument();
  });

  it('adds an Apply Effect row on the first Effect', () => {
    const apply = renderField(item([]));
    openAdd();
    pickWhen('After Use');
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    expect(written(apply)).toEqual([{ id: expect.any(String), kind: 'effect', effectId: 'poison', when: 'used' }]);
  });

  it('disables Add Effect with no Effects and links to the Effects tab', () => {
    const onOpenEffects = vi.fn();
    renderField(item(), worldOf({ effects: [] }), onOpenEffects);
    openAdd();
    pickWhen('While Owned');
    const addEffect = screen.getByRole('button', { name: /^Add Effect/ });
    expect(addEffect).toBeDisabled();
    expect(addEffect).toHaveTextContent('No Effects yet');
    fireEvent.click(screen.getByRole('button', { name: 'Effects' }));
    expect(onOpenEffects).toHaveBeenCalledOnce();
  });

  it('offers Add Body only with a Body, and refuses a second Body row in one When', () => {
    renderField(item([{ id: 'd', kind: 'body', when: 'owned' }]));
    openAdd();
    pickWhen('While Owned');
    const addBody = screen.getByRole('button', { name: /^Add Body/ });
    expect(addBody).toBeDisabled();
    expect(addBody).toHaveTextContent('Has a Body');
    fireEvent.click(screen.getByRole('button', { name: 'While Owned' }));
    pickWhen('While Equipped');
    expect(screen.getByRole('button', { name: 'Add Body' })).toBeEnabled();
  });

  it('refuses to move a Body row into a When that already holds one', () => {
    const apply = renderField(item([{ id: 'd', kind: 'body', when: 'owned' }, { id: 'e', kind: 'body', when: 'used' }]));
    fireEvent.click(token(/^When: While owned/));
    const full = screen.getByRole('option', { name: /After Use/ });
    expect(full).toHaveAttribute('aria-disabled', 'true');
    expect(full).toHaveTextContent('Has a Body');
    fireEvent.click(full);
    expect(apply).not.toHaveBeenCalled();
  });

  it('offers Add Skill under the Whens that hold, and never under those that act once', () => {
    const apply = renderField(item([]));
    openAdd();
    for (const label of ['On First Obtain', 'After Use']) {
      pickWhen(label);
      expect(screen.getByRole('button', { name: 'Add Trait' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Add Skill/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: label }));
    }
    pickWhen('While Owned');
    expect(screen.getByRole('button', { name: 'Add Skill' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'While Owned' }));
    pickWhen('While Equipped');
    fireEvent.click(screen.getByRole('button', { name: 'Add Skill' }));
    expect(written(apply)).toEqual([{ id: expect.any(String), kind: 'skill', skillId: '', when: 'equipped' }]);
  });

  it('moves a Skill row between the Whens that hold, and refuses the others', () => {
    const row: ItemModifierRow = { id: 'k', kind: 'skill', skillId: 'spark', when: 'equipped' };
    const apply = renderField(item([row]));
    expect(sentences()).toEqual(['While equipped, give Spark.']);
    fireEvent.click(token(/^When: While equipped/));
    for (const name of [/On First Obtain/, /After Use/]) {
      const refused = screen.getByRole('option', { name });
      expect(refused).toHaveAttribute('aria-disabled', 'true');
      expect(refused).toHaveTextContent('Not for Skills');
      fireEvent.click(refused);
    }
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('option', { name: 'While Owned' }));
    expect(written(apply)).toEqual([{ ...row, when: 'owned' }]);
  });

  it('disables Add Skill with no Skills and links to the Skills tab', () => {
    const onOpenSkills = vi.fn();
    renderField(item(), worldOf({ skills: [] }), undefined, onOpenSkills);
    openAdd();
    pickWhen('While Owned');
    const addSkill = screen.getByRole('button', { name: /^Add Skill/ });
    expect(addSkill).toBeDisabled();
    expect(addSkill).toHaveTextContent('No Skills yet');
    fireEvent.click(screen.getByRole('button', { name: 'Skills' }));
    expect(onOpenSkills).toHaveBeenCalledOnce();
  });

  it('leaves Add Body out of a world with no Body', () => {
    renderField(item(), worldOf({ bodies: [] }));
    openAdd();
    pickWhen('While Owned');
    expect(screen.queryByRole('button', { name: /Add Body/ })).toBeNull();
  });

  it('sets a duration only where a row acts once, with Permanent and no Until Removed', () => {
    const apply = renderField(item());
    expect(within(group('While Owned')).queryByRole('button', { name: /^Duration/ })).toBeNull();
    fireEvent.click(token(/^Duration: permanently/, group('After Use')));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Duration' }), { key: 'Enter' });
    const options = screen.getAllByRole('option').map((option) => option.textContent);
    expect(options).toContain('Permanent');
    expect(options).not.toContain('Instant');
    expect(options).not.toContain('Until Removed');
    fireEvent.click(screen.getByRole('option', { name: 'Hour' }));
    expect(written(apply).find((row) => row.id === 'b')).toEqual({ ...used, duration: { kind: 'time', hours: 1 } });
  });

  it('edits the facet from the stat token and only the amount from the amount token', () => {
    renderField(item([owned]));
    fireEvent.click(token(/^Stat: /));
    expect(screen.getByRole('combobox', { name: 'Facet' })).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    fireEvent.click(token(/^Amount: \+2/));
    expect(screen.queryByRole('combobox', { name: 'Facet' })).toBeNull();
  });

  it('lets the amount go blank while typing, and saves the next number, negatives included', () => {
    const apply = renderField(item([owned]));
    fireEvent.click(token(/^Amount: \+2/));
    const input = screen.getByRole('spinbutton', { name: 'Amount' });
    fireEvent.change(input, { target: { value: '' } });
    expect(input).toHaveValue(null);
    expect(apply).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '-3' } });
    expect(input).toHaveValue(-3);
    expect(written(apply)).toEqual([{ ...owned, amount: -3 }]);
  });

  it('removes one row and keeps the rest', () => {
    const apply = renderField(item());
    fireEvent.click(within(group('While Owned')).getByRole('button', { name: 'Remove Stat' }));
    expect(written(apply)).toEqual([used]);
  });

  it('frames each token under its row field, so undo and Reveal Origin find it', () => {
    renderField(item([
      { ...used, duration: { kind: 'time', hours: 1 } },
      { id: 'e', kind: 'effect', effectId: 'poison', when: 'owned' },
    ]));
    const frames = [...document.querySelectorAll('[data-history-field]')].map((el) => el.getAttribute('data-history-field'));
    expect(frames).toEqual([
      'modifiers/e/when', 'modifiers/e/effectId', 'modifiers/e/power',
      'modifiers/b/when', 'modifiers/b/statId', 'modifiers/b/facet', 'modifiers/b/amount', 'modifiers/b/duration',
    ]);
  });
});
