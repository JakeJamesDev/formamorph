import { useState } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Effect, SkillEffectRow, SkillRow, SkillStatRow, Stat, StatTerm } from '@/types';
import { ModifierWorldContext, type ModifierWorld } from './modifierWorld';
import { SkillResultsField } from './SkillResultsField';

/** A Skill row's amount or power with Stat Terms: the sentence, the popover and its worked-out total. */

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

/** The popover's total, its test numbers and the lines under it. */
const preview = (editor: ReturnType<typeof open>) => editor.getByRole('region', { name: 'Preview' });
const total = (editor: ReturnType<typeof open>) => within(preview(editor)).getByRole('status').textContent!.trim();
/** Opens the test numbers, a second popover, and gives their boxes. */
const testBoxes = (editor: ReturnType<typeof open>) => {
  fireEvent.click(editor.getByRole('button', { name: /^Test Numbers: / }));
  return within(screen.getByText('Test Numbers').parentElement!);
};
const lines = (editor: ReturnType<typeof open>) => editor.getAllByRole('group').filter((line) => line.dataset.line).map((line) => line.textContent);

describe('the terms', () => {
  it('adds the picked stat as the first term of a plain amount, and takes the focus to its number', () => {
    const { row } = renderRow(amountRow({ amount: -20 }));
    pick(open('Amount').getByRole('combobox', { name: 'Add a stat…' }), 'Strength');
    expect(row()).toMatchObject({ amount: 20, scale: { direction: 'lower', terms: [{ of: 'user', statId: 'strength', part: 'value', multiplier: 0.2 }] } });
    expect(sentence()).toContain("−(20 + 0.2 × user's Strength)");
    expect(screen.getByRole('spinbutton', { name: 'Multiplier' })).toHaveFocus();
  });

  it('starts a power’s stat at a smaller number', () => {
    const { row } = renderRow(powerRow());
    pick(open('Power').getByRole('combobox', { name: 'Add a stat…' }), 'Strength');
    expect(row()).toMatchObject({ power: 1, scale: { terms: [{ multiplier: 0.01 }] } });
  });

  it('takes the focus to the line it adds, and back to the add control after a removal', async () => {
    const { row } = renderRow(lowered([term('a')]));
    const editor = open('Amount');
    pick(editor.getByRole('combobox', { name: 'Add a stat…' }), 'Vigor');
    // A closing menu passes the focus on one tick later.
    await waitFor(() => expect(editor.getAllByRole('spinbutton', { name: 'Multiplier' })[1]).toHaveFocus());
    fireEvent.click(editor.getByRole('button', { name: "Remove user's Vigor" }));
    expect(row().scale!.terms).toHaveLength(1);
    expect(editor.getByRole('combobox', { name: 'Add a stat…' })).toHaveFocus();
  });

  it('shows what each stat adds at the test numbers, and 0 for one that is gone', () => {
    renderRow(lowered([term('a'), term('b', { of: 'target', multiplier: -0.25 }), term('c', { statId: 'gone' })]));
    expect(lines(open('Amount'))).toEqual(["+× user's Strength+15", "−× target's Strength−7.5", expect.stringMatching(/^\+× .*user's unknown stat\+0$/)]);
  });

  it('flips a stat between stronger and weaker', () => {
    const { row } = renderRow(lowered([term('a')]));
    const editor = open('Amount');
    fireEvent.click(editor.getByRole('button', { name: 'Change to: Weaker' }));
    expect(row().scale!.terms[0].multiplier).toBe(-0.5);
    expect(editor.getByRole('spinbutton', { name: 'Multiplier' })).toHaveValue(0.5);
    fireEvent.click(editor.getByRole('button', { name: 'Change to: Stronger' }));
    expect(row().scale!.terms[0].multiplier).toBe(0.5);
  });

  it('takes a typed minus as the sign, through the 0 of a fraction', () => {
    const { row } = renderRow(lowered([term('a')]));
    const box = open('Amount').getByRole('spinbutton', { name: 'Multiplier' });
    // The same size as before, so only the sign changes.
    type(box, '-0.5');
    expect(row().scale!.terms[0].multiplier).toBe(-0.5);
    expect(box).toHaveValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Change to: Stronger' }));
    type(box, '-0');
    expect(row().scale!.terms[0].multiplier).toBe(0);
    type(box, '0.3');
    expect(row().scale!.terms[0].multiplier).toBe(-0.3);
  });

  it('gives a box left blank its saved number again', () => {
    const { row } = renderRow(lowered([term('a')]));
    const box = open('Amount').getByRole('spinbutton', { name: 'Multiplier' });
    type(box, '');
    expect(box).toHaveValue(null);
    fireEvent.blur(box);
    expect(box).toHaveValue(0.5);
    expect(row().scale!.terms[0].multiplier).toBe(0.5);
  });

  it('picks whose stat, which stat and which part in the stat’s own popover', () => {
    const { row } = renderRow(lowered([term('a')]));
    fireEvent.click(open('Amount').getByRole('button', { name: "Stat: user's Strength" }));
    fireEvent.click(screen.getByRole('radio', { name: "Target's" }));
    fireEvent.click(screen.getByRole('radio', { name: 'Percent Full' }));
    expect(row().scale!.terms).toEqual([term('a', { of: 'target', part: 'percent' })]);
    expect(sentence()).toContain("0.5 × target's Strength %");
  });

  it('gives back full power when the last term of a base of 0 goes', () => {
    const { row } = renderRow(powerRow({ power: 0, scale: { terms: [term('a')] } }));
    fireEvent.click(open('Power').getByRole('button', { name: "Remove user's Strength" }));
    expect(row()).toEqual(powerRow());
    expect(sentence()).toContain('at full power');
  });

  it('takes a base of 0 and below, and gives a power no direction or rounding', () => {
    const { row } = renderRow(powerRow({ power: 1, scale: { terms: [term('a')] } }));
    const editor = open('Power');
    type(editor.getByRole('spinbutton', { name: 'Starting Number' }), '-2');
    expect(row().power).toBe(-2);
    type(editor.getByRole('spinbutton', { name: 'Starting Number' }), '0');
    expect(row().power).toBe(0);
    expect(editor.getByText(/'s power$/)).toHaveTextContent("Poison's power");
    expect(editor.queryByRole('button', { name: /^Change to: (Raise|Lower|rounded|not rounded)$/ })).toBeNull();
  });

  it('switches an amount between Lower and Raise', () => {
    const { row } = renderRow(lowered([term('a')]));
    const editor = open('Amount');
    expect(total(editor)).toBe('Lowers Vigor by 35');
    fireEvent.click(editor.getByRole('button', { name: 'Change to: Raise' }));
    expect(row().scale!.direction).toBe('raise');
    expect(total(editor)).toBe('Raises Vigor by 35');
    fireEvent.click(editor.getByRole('button', { name: 'Change to: Lower' }));
    expect(row().scale!.direction).toBe('lower');
  });

  it('stores rounding only when it is off', () => {
    const { row } = renderRow(lowered([term('a', { multiplier: 0.25 })]));
    const editor = open('Amount');
    expect(total(editor)).toBe('Lowers Vigor by 28');
    fireEvent.click(editor.getByRole('button', { name: 'Change to: not rounded' }));
    expect(row().scale!.round).toBe(false);
    expect(total(editor)).toBe('Lowers Vigor by 27.5');
    fireEvent.click(editor.getByRole('button', { name: 'Change to: rounded' }));
    expect(row().scale).not.toHaveProperty('round');
  });
});

describe('the limits', () => {
  const addLimit = (name: string) => pick(screen.getByRole('combobox', { name: 'Add a limit…' }), name);

  it('adds each limit where it holds nothing back, with the focus in its box', async () => {
    const { row } = renderRow(lowered([term('a')]));
    const editor = open('Amount');
    expect(editor.queryByRole('spinbutton', { name: /^At / })).toBeNull();
    // The most that the test numbers can reach: 20 + 0.5 × 60.
    addLimit('At Most');
    expect(row().scale).toMatchObject({ atMost: 50 });
    await waitFor(() => expect(editor.getByRole('spinbutton', { name: 'At Most' })).toHaveFocus());
    addLimit('At Least');
    expect(row().scale).toMatchObject({ atLeast: 1, atMost: 50 });
    await waitFor(() => expect(editor.getByRole('spinbutton', { name: 'At Least' })).toHaveFocus());
    expect(editor.getByLabelText('Add a limit…').closest('.hidden')).not.toBeNull();
  });

  it('starts At Least under a small At Most', () => {
    const { row } = renderRow(powerRow({ power: 0.1, scale: { terms: [term('a', { multiplier: 0.01 })], atMost: 0.5 } }));
    open('Power');
    addLimit('At Least');
    expect(row().scale).toMatchObject({ atLeast: 0.5, atMost: 0.5 });
  });

  it('removes one limit and keeps the other', () => {
    const { row } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 2, atMost: 10 } }));
    const editor = open('Amount');
    fireEvent.click(editor.getByRole('button', { name: 'Remove At Most' }));
    expect(row().scale).not.toHaveProperty('atMost');
    expect(row().scale).toMatchObject({ atLeast: 2 });
    expect(editor.getByRole('combobox', { name: 'Add a limit…' })).toHaveFocus();
  });

  it('keeps a limit that breaks the rules in its box, unsaved, until the other makes room', () => {
    const { row, changed } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 1, atMost: 10 } }));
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

  it('keeps the saved limit while its box holds no number, and shows it again on blur', () => {
    const { changed } = renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 5 } }));
    const least = open('Amount').getByRole('spinbutton', { name: 'At Least' });
    type(least, '');
    expect(least).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('At Least must be 0 or more.')).toBeNull();
    fireEvent.blur(least);
    expect(least).toHaveValue(5);
    expect(least).not.toHaveAttribute('aria-invalid');
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([
    ['Held to at most 30', { atMost: 30 }, 'Lowers Vigor by 30', 'at most30'],
    ['Raised to at least 40', { atLeast: 40 }, 'Lowers Vigor by 40', 'at least40'],
  ])('says “%s” when a limit sets the total, and shows the number on its line', (text, limit, shown, line) => {
    renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], ...limit } }));
    const editor = open('Amount');
    expect(preview(editor)).toHaveTextContent(text);
    expect(total(editor)).toBe(shown);
    expect(editor.getByRole('spinbutton', { name: /^At / }).closest('[data-line]')).toHaveTextContent(line);
  });

  it('says nothing of a limit that the total meets by itself', () => {
    renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 35, atMost: 35 } }));
    expect(preview(open('Amount'))).not.toHaveTextContent(/Held|Raised|Stopped/);
  });
});

describe('the preview', () => {
  it('has one box per stat and side, at its starting value, and none for a stat that is gone', () => {
    renderRow(lowered([term('a'), term('b', { part: 'missing' }), term('c', { of: 'target' }), term('d', { statId: 'gone' })]));
    const boxes = testBoxes(open('Amount')).getAllByRole('spinbutton');
    expect(boxes.map((box) => (box as HTMLInputElement).labels![0].textContent)).toEqual(["User's Strength", "Target's Strength"]);
    expect(boxes[0]).toHaveValue(30);
  });

  it('works out the total from the number typed, and never saves it', () => {
    const { changed } = renderRow(lowered([term('a'), term('b', { part: 'percent', multiplier: 0.1 })]));
    const editor = open('Amount');
    // 20 + 0.5 × 30 + 0.1 × 40%
    expect(total(editor)).toBe('Lowers Vigor by 39');
    expect(preview(editor)).toHaveTextContent('at Strength 30 · rounded');
    type(testBoxes(editor).getByRole('spinbutton'), '60');
    expect(preview(editor)).toHaveTextContent('Lowers Vigor by 60');
    expect(preview(editor)).toHaveTextContent('at Strength 60 · rounded');
    expect(changed).not.toHaveBeenCalled();
  });

  it('holds the number to the range of the stat, and corrects the box on blur', () => {
    renderRow(lowered([term('a')]));
    const editor = open('Amount');
    const box = testBoxes(editor).getByRole('spinbutton');
    type(box, '500');
    expect(preview(editor)).toHaveTextContent('Lowers Vigor by 50');
    expect(box).toHaveValue(500);
    fireEvent.blur(box);
    expect(box).toHaveValue(60);
  });

  it('shows a small total of an amount that does not round', () => {
    renderRow(amountRow({ amount: 0, scale: { direction: 'raise', terms: [term('a', { multiplier: 0.00001 })], round: false } }));
    expect(total(open('Amount'))).toBe('Raises Vigor by 0.0003');
  });

  it('asks for the max alone when no term reads another part, with no upper stop', () => {
    renderRow(powerRow({ power: 1, scale: { terms: [term('a', { part: 'max', multiplier: 0.01 })] } }));
    const editor = open('Power');
    expect(total(editor)).toBe('Poison at power 1.6');
    // A max has no range to run through.
    expect(preview(editor)).not.toHaveTextContent('From');
    const box = testBoxes(editor).getByRole('spinbutton', { name: "User's Strength Max" });
    expect(box).toHaveValue(60);
    type(box, '200');
    expect(preview(editor)).toHaveTextContent('Poison at power 3');
  });

  it('says that nothing happens at 0, and that the sum stopped there', () => {
    renderRow(lowered([term('a', { multiplier: -2 })]));
    const editor = open('Amount');
    expect(total(editor)).toBe("Vigor doesn't change");
    expect(preview(editor)).toHaveTextContent('Stopped at 0');
    cleanup();
    renderRow(powerRow({ power: 1, scale: { terms: [term('a', { multiplier: -2 })] } }));
    expect(total(open('Power'))).toBe("Poison doesn't apply");
  });

  it('gives the weakest and the strongest total, with the stats at the ends that make them', () => {
    renderRow(lowered([term('a'), term('b', { of: 'target', statId: 'vigor', multiplier: -0.1 }), term('c', { of: 'target', statId: 'strength', part: 'max', multiplier: 0.1 })]));
    // Low: 20 + 0.5 × 10 − 0.1 × 100 + 6. High: 20 + 0.5 × 60 − 0 + 6.
    expect(preview(open('Amount'))).toHaveTextContent("From 21 at user's Strength 10, Vigor 100 to 56 at user's Strength 60, Vigor 0");
  });

  it('ends the range at the limits, and leaves it out when it is one number', () => {
    renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 30, atMost: 45 } }));
    expect(preview(open('Amount'))).toHaveTextContent('From 30 at Strength 10 to 45 at Strength 60');
    cleanup();
    renderRow(amountRow({ scale: { direction: 'lower', terms: [term('a')], atLeast: 60 } }));
    expect(preview(open('Amount'))).not.toHaveTextContent('From');
  });

  it('counts stats that cancel each other as no range', () => {
    renderRow(lowered([term('a'), term('b', { part: 'missing' })]));
    expect(preview(open('Amount'))).not.toHaveTextContent('From');
  });

  it('says what lands in a Skill with many targets', () => {
    render(
      <ModifierWorldContext.Provider value={WORLD}>
        <SkillResultsField rows={[lowered([term('a', { of: 'target' })], { on: 'user' })]} onChange={vi.fn()} scaling={{ manyTargets: true }} />
      </ModifierWorldContext.Provider>,
    );
    expect(total(open('Amount'))).toBe('Lowers Vigor by 35 for each target');
  });
});
