import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { Effect, SkillEffectRow, SkillRow, SkillStatRow, Stat, StatTerm } from '@/types';
import { ModifierWorldContext, type ModifierWorld } from './modifierWorld';
import { SkillResultsField } from './SkillResultsField';

/** A Skill row's amount or power with Stat Terms: the sentence, the popover and the preview. */

const stat = (id: string, name: string, over: Partial<Stat> = {}) => ({ id, name, min: 0, max: 100, ...over }) as Stat;
const WORLD: ModifierWorld = {
  statOwners: [{ id: 'hero', name: 'Hero', stats: [stat('vigor', 'Vigor', { starting: 80 }), stat('strength', 'Strength', { min: 10, max: 60, starting: 20, value: 30 })] }],
  traitOwners: [], bodies: [], skills: [],
  effects: [{ id: 'poison', name: 'Poison', description: '', duration: { kind: 'permanent' }, modifiers: [] } satisfies Effect],
  label: (name) => name, traitLabel: (name) => name,
};
const term = (id: string, over: Partial<StatTerm> = {}): StatTerm => ({ id, of: 'user', statId: 'strength', part: 'value', multiplier: 0.5, ...over });
const amountRow = (over: Partial<SkillStatRow> = {}): SkillStatRow => ({ id: 'hit', kind: 'stat', statId: 'vigor', facet: 'value', amount: 20, ...over });
const lowered = (terms: StatTerm[], over: Partial<SkillStatRow> = {}) => amountRow({ scale: { direction: 'lower', terms }, ...over });
const powerRow = (over: Partial<SkillEffectRow> = {}): SkillEffectRow => ({ id: 'venom', kind: 'effect', effectId: 'poison', ...over });

/** Renders one row and gives a reader of what it was last changed to. */
function renderRow<R extends SkillRow>(first: R) {
  const changed = vi.fn();
  let row: SkillRow = first;
  function Host() {
    const [rows, setRows] = useState<SkillRow[]>([first]);
    row = rows[0];
    return (
      <ModifierWorldContext.Provider value={WORLD}>
        <SkillResultsField rows={rows} onChange={(next) => { changed(next); setRows(next); }} scaling={{ manyTargets: false }} />
      </ModifierWorldContext.Provider>
    );
  }
  render(<Host />);
  return { row: () => row as R, changed };
}
const open = (part: 'Amount' | 'Power') => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${part}: `) }));
  return within(screen.getByRole('dialog'));
};
const sentence = () => document.querySelector('p.leading-8')!.textContent;
const pick = (combobox: HTMLElement, option: string) => {
  act(() => { fireEvent.keyDown(combobox, { key: 'Enter' }); });
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};
const type = (box: HTMLElement, value: string) => fireEvent.change(box, { target: { value } });

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
});

describe('the sentence', () => {
  it('shows the equation and its limits', () => {
    renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a'), term('b', { of: 'target', part: 'missing', multiplier: -0.25 })], atLeast: 1, atMost: 40 } }));
    expect(sentence()).toBe("On the target, modify Vigor by −(20 + 0.5 × user's Strength − 0.25 × target's missing Strength), at least 1, at most 40.");
  });

  it('marks the term whose stat is gone, and no other', () => {
    renderRow(lowered([term('a'), term('b', { statId: 'gone' })]));
    const broken = [...document.querySelectorAll('p .text-destructive')].map((el) => el.textContent?.trim()).filter(Boolean);
    expect(broken).toEqual(["+ 0.5 × user's unknown stat"]);
  });

  it('writes a base and a first term below 0 with the same minus as the direction', () => {
    renderRow(lowered([term('a')], { amount: -10 }));
    expect(sentence()).toContain("−(−10 + 0.5 × user's Strength)");
    cleanup();
    renderRow(lowered([term('a', { multiplier: -0.5 })], { amount: 0 }));
    expect(sentence()).toContain("−(−0.5 × user's Strength)");
  });

  it('says what lands only for a user row that reads the target of a Skill with many', () => {
    const endOf = (row: SkillRow, manyTargets: boolean) => {
      const { unmount } = render(
        <ModifierWorldContext.Provider value={WORLD}><SkillResultsField rows={[row]} onChange={vi.fn()} scaling={{ manyTargets }} /></ModifierWorldContext.Provider>,
      );
      const end = / for each target\.$|, using the strongest result\.$/.exec(sentence()!)?.[0];
      unmount();
      return end;
    };
    const readsTarget = [term('a', { of: 'target' })];
    const onUser = lowered(readsTarget, { on: 'user' });
    expect(endOf(onUser, true)).toBe(' for each target.');
    expect(endOf(powerRow({ on: 'user', power: 1, scale: { terms: readsTarget } }), true)).toBe(', using the strongest result.');
    expect(endOf(onUser, false)).toBeUndefined();
    expect(endOf(lowered(readsTarget), true)).toBeUndefined();
    expect(endOf(lowered([term('a')], { on: 'user' }), true)).toBeUndefined();
  });
});

describe('the terms', () => {
  it('adds the picked stat as the first term of a plain amount', () => {
    const { row } = renderRow(amountRow({ amount: -20 }));
    pick(open('Amount').getByRole('combobox', { name: 'Add a stat…' }), 'Strength');
    expect(row()).toMatchObject({ amount: 20, scale: { direction: 'lower', terms: [{ of: 'user', statId: 'strength', part: 'value', multiplier: 1 }] } });
    expect(sentence()).toContain("−(20 + 1 × user's Strength)");
    expect(screen.getByRole('spinbutton', { name: 'Base' })).toHaveFocus();
  });

  it('gives back full power when the last term of a base of 0 goes', () => {
    const { row } = renderRow(powerRow({ power: 0, scale: { terms: [term('a')] } }));
    fireEvent.click(open('Power').getByRole('button', { name: 'Remove Stat' }));
    expect(row()).toEqual(powerRow());
    expect(sentence()).toContain('at full power');
  });

  it('takes a base of 0 and below, and gives a power no direction or rounding', () => {
    const { row } = renderRow(powerRow({ power: 1, scale: { terms: [term('a')] } }));
    const editor = open('Power');
    type(editor.getByRole('spinbutton', { name: 'Base' }), '-2');
    expect(row().power).toBe(-2);
    type(editor.getByRole('spinbutton', { name: 'Base' }), '0');
    expect(row().power).toBe(0);
    expect(editor.queryByRole('radio')).toBeNull();
    expect(editor.queryByRole('checkbox')).toBeNull();
  });

  it('stores rounding only when it is off', () => {
    const { row } = renderRow(lowered([term('a')]));
    const box = open('Amount').getByRole('checkbox', { name: 'Round to a Whole Number' });
    fireEvent.click(box);
    expect(row().scale!.round).toBe(false);
    fireEvent.click(box);
    expect(row().scale).not.toHaveProperty('round');
  });
});

describe('the limits', () => {
  it('keeps a limit that breaks the rules in its box, unsaved, until the other makes room', () => {
    const { row, changed } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atMost: 10 } }));
    const editor = open('Amount');
    const least = editor.getByRole('spinbutton', { name: 'At Least' });
    type(least, '20');
    expect(changed).not.toHaveBeenCalled();
    expect(least).toHaveValue(20);
    expect(least).toHaveAttribute('aria-invalid', 'true');
    expect(least).toHaveAccessibleDescription("At Most can't be lower than At Least.");
    type(editor.getByRole('spinbutton', { name: 'At Most' }), '30');
    expect(row().scale).toMatchObject({ atLeast: 20, atMost: 30 });
    expect(least).not.toHaveAttribute('aria-invalid');
  });

  it('keeps the saved limit while the box holds no readable number', () => {
    const { changed } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 5 } }));
    const least = open('Amount').getByRole('spinbutton', { name: 'At Least' });
    // A browser reports a lone "-" as an empty value with bad input; jsdom has no such state.
    Object.defineProperty(least, 'validity', { value: { badInput: true } });
    type(least, '');
    expect(changed).not.toHaveBeenCalled();
    expect(least).toHaveAttribute('aria-invalid', 'true');
  });

  it('removes a limit when its box is cleared', () => {
    const { row } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atMost: 10 } }));
    type(open('Amount').getByRole('spinbutton', { name: 'At Most' }), '');
    expect(row().scale).not.toHaveProperty('atMost');
  });
});

describe('the preview', () => {
  const preview = (editor: ReturnType<typeof open>) => within(editor.getByRole('region', { name: 'Preview' }));

  it('has one box per stat and side, at its starting value, and none for a stat that is gone', () => {
    renderRow(lowered([term('a'), term('b', { part: 'missing' }), term('c', { of: 'target' }), term('d', { statId: 'gone' })]));
    const boxes = preview(open('Amount')).getAllByRole('spinbutton');
    expect(boxes.map((box) => (box as HTMLInputElement).labels![0].textContent)).toEqual(["User's Strength", "Target's Strength"]);
    expect(boxes[0]).toHaveValue(30);
  });

  it('works out the result from the number typed, and never saves it', () => {
    const { changed } = renderRow(lowered([term('a'), term('b', { part: 'percent', multiplier: 0.1 })]));
    const shown = preview(open('Amount'));
    // 20 + 0.5 × 30 + 0.1 × 40%
    expect(shown.getByRole('status')).toHaveTextContent('Amount: -39');
    type(shown.getByRole('spinbutton'), '60');
    expect(shown.getByRole('status')).toHaveTextContent('Amount: -60');
    expect(changed).not.toHaveBeenCalled();
  });

  it('holds the number to the range of the stat, and corrects the box on blur', () => {
    renderRow(lowered([term('a')]));
    const shown = preview(open('Amount'));
    const box = shown.getByRole('spinbutton');
    type(box, '500');
    expect(shown.getByRole('status')).toHaveTextContent('Amount: -50');
    expect(box).toHaveValue(500);
    fireEvent.blur(box);
    expect(box).toHaveValue(60);
  });

  it('shows a small result of an amount that does not round', () => {
    renderRow(amountRow({ amount: 0, scale: { direction: 'raise', terms: [term('a', { multiplier: 0.00001 })], round: false } }));
    expect(preview(open('Amount')).getByRole('status')).toHaveTextContent('Amount: +0.0003');
  });

  it('asks for the max alone when no term reads another part, with no upper stop', () => {
    renderRow(powerRow({ power: 1, scale: { terms: [term('a', { part: 'max', multiplier: 0.01 })] } }));
    const shown = preview(open('Power'));
    const box = shown.getByRole('spinbutton', { name: "User's Strength Max" });
    expect(box).toHaveValue(60);
    type(box, '200');
    expect(shown.getByRole('status')).toHaveTextContent('Power: 3');
  });
});
