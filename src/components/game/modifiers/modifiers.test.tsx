import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StatBreakdownList, StatBreakdownPopover } from './StatBreakdown';
import { ModifierCallout, CALLOUT_MS } from './ModifierCallout';
import { BodySourceLine, TraitSourceList } from './SourceLines';
import { EffectRows } from './EffectsTab';
import { ChangeList } from './ChangeList';
import type { StatBreakdownView } from './types';

const VIEW: StatBreakdownView = {
  base: 9,
  facets: {
    value: [
      { key: 'sword', source: { name: 'Greatsword' }, amount: 2, time: { kind: 'held' } },
      { key: 'might', source: { name: 'Potion of Might' }, amount: 5, time: { kind: 'timed', hoursLeft: 7.5 } },
      { key: 'hex', source: { name: 'Hex', hidden: true }, amount: -3, time: { kind: 'permanent' } },
    ],
    regen: [{ key: 'poison', source: { name: 'Poison' }, amount: -1, time: { kind: 'timed', hoursLeft: 1 } }],
    max: [],
  },
};

const lines = (group: HTMLElement) => within(group).getAllByRole('listitem').map((li) => li.textContent);

describe('StatBreakdownList', () => {
  it('prints Base and the value to the amounts\' precision, so fractional lines still add up', () => {
    render(<StatBreakdownList statName="Focus" value={12.5} view={{ base: 10.2, facets: { value: [
      { key: 'a', source: { name: 'Tea' }, amount: 2.3, time: { kind: 'held' } },
      { key: 'z', source: { name: 'Charm' }, amount: 0, time: { kind: 'held' } },
    ] } }} />);
    const group = screen.getByRole('group', { name: 'Focus breakdown' });
    expect(group.textContent).toContain('Focus12.5');
    expect(lines(group)).toEqual(['Base10.2', 'Tea+2.3', 'Charm+0']);
    // A zero amount is neither a gain nor a loss.
    expect(screen.getByText('+0').className).not.toMatch(/text-(success|destructive)/);
  });

  it('lists Base first, then each Modifier with its time left and signed amount', () => {
    render(<StatBreakdownList statName="Strength" value={13} view={VIEW} />);
    const group = screen.getByRole('group', { name: 'Strength breakdown' });
    expect(lines(group)).toEqual([
      'Base9', 'Greatsword+2', 'Potion of Might7 h 30 min left+5', 'Unknown sourceUntil Removed-3', 'Poison1 h left-1 / h',
    ]);
  });

  it("reads Regen lines per the stat's unit, and keeps the first digit of one a tenth would hide", () => {
    const line = (key: string, amount: number) => ({ key, source: { name: key }, amount, time: { kind: 'held' as const } });
    render(<StatBreakdownList statName="Heat" value={50} view={{ base: 50, regenUnit: 'minutes', facets: { regen: [line('Frigid', -300), line('Fur', 1)], max: [line('Coat', 60)] } }} />);
    expect(lines(screen.getByRole('group', { name: 'Heat breakdown' }))).toEqual(['Base50', 'Coat+60', 'Frigid-5 / min', 'Fur+0.02 / min']);
  });

  it('names a Hidden Effect "Unknown source" and never its own name', () => {
    render(<StatBreakdownList statName="Strength" value={13} view={VIEW} />);
    expect(screen.queryByText('Hex')).toBeNull();
    expect(screen.getByText('Unknown source')).toBeTruthy();
  });

  it('draws a facet group only when it has a Modifier', () => {
    render(<StatBreakdownList statName="Strength" value={13} view={VIEW} />);
    expect(screen.getByText('Regen')).toBeTruthy();
    expect(screen.queryByText('Max')).toBeNull();
    expect(screen.queryByText('Min')).toBeNull();
  });
});

describe('StatBreakdownPopover', () => {
  afterEach(() => vi.useRealTimers());

  const setup = () => render(
    <StatBreakdownPopover statName="Strength" value={13} view={VIEW}>
      <button type="button">Strength</button>
    </StatBreakdownPopover>,
  );
  const shown = () => screen.queryByRole('group', { name: 'Strength breakdown' });

  it('opens on a tap and closes on the next', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Strength' }));
    expect(shown()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Strength' }));
    expect(shown()).toBeNull();
  });

  it('opens on mouse hover and closes when the mouse leaves', () => {
    vi.useFakeTimers();
    setup();
    const trigger = screen.getByRole('button', { name: 'Strength' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    expect(shown()).not.toBeNull();
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    expect(shown()).toBeNull();
  });

  it('stays open after a click on a hover-opened breakdown, though the mouse leaves', () => {
    vi.useFakeTimers();
    setup();
    const trigger = screen.getByRole('button', { name: 'Strength' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.click(trigger);
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    expect(shown()).not.toBeNull();
  });

  it('lets the pointer through while unpinned, and catches it once pinned', () => {
    vi.useFakeTimers();
    setup();
    const trigger = screen.getByRole('button', { name: 'Strength' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    const content = () => shown()!.closest('[data-radix-popper-content-wrapper] > *') as HTMLElement;
    // The wrapper's pass-through rule in index.css keys on this attribute.
    expect(content().hasAttribute('data-pass-through')).toBe(true);
    expect(content().className).toContain('pointer-events-none');
    fireEvent.click(trigger);
    expect(content().hasAttribute('data-pass-through')).toBe(false);
    expect(content().className).not.toContain('pointer-events-none');
  });

  it('opens the next row at once while one is open, so the mouse can run down the list', () => {
    vi.useFakeTimers();
    render(
      <>
        <StatBreakdownPopover statName="Strength" value={13} view={VIEW}><button type="button">Strength</button></StatBreakdownPopover>
        <StatBreakdownPopover statName="Health" value={13} view={VIEW}><button type="button">Health</button></StatBreakdownPopover>
      </>,
    );
    const strength = screen.getByRole('button', { name: 'Strength' });
    const health = screen.getByRole('button', { name: 'Health' });
    fireEvent.pointerEnter(strength, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.pointerLeave(strength, { pointerType: 'mouse' });
    fireEvent.pointerEnter(health, { pointerType: 'mouse' });
    expect(screen.queryByRole('group', { name: 'Health breakdown' })).not.toBeNull();
    act(() => { vi.advanceTimersByTime(500); });
    expect(shown()).toBeNull();
    // The previous one closing must not take the next one with it.
    expect(screen.queryByRole('group', { name: 'Health breakdown' })).not.toBeNull();
  });

  it('ignores touch hover, so a tap opens it once', () => {
    vi.useFakeTimers();
    setup();
    const trigger = screen.getByRole('button', { name: 'Strength' });
    fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(500); });
    expect(shown()).toBeNull();
  });
});

describe('ModifierCallout', () => {
  afterEach(() => vi.useRealTimers());

  it('fades on time though the caller rebuilds the same callout every render', () => {
    vi.useFakeTimers();
    const view = () => ({ key: 'a', source: { name: 'Healing Tonic' }, change: '+12 Health' });
    const { rerender } = render(<ModifierCallout callout={view()}><div>row</div></ModifierCallout>);
    for (let i = 0; i < 5; i++) {
      act(() => { vi.advanceTimersByTime(CALLOUT_MS / 4); });
      rerender(<ModifierCallout callout={view()}><div>row</div></ModifierCallout>);
    }
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('names the cause and the change, then fades on its own', () => {
    vi.useFakeTimers();
    render(<ModifierCallout callout={{ key: 'a', source: { name: 'Healing Tonic' }, change: '+12 Health' }}><div>row</div></ModifierCallout>);
    expect(screen.getByRole('status').textContent).toContain('Healing Tonic+12 Health');
    act(() => { vi.advanceTimersByTime(CALLOUT_MS + 10); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows no source for a world-level script and "Unknown source" for a Hidden Effect', () => {
    const { rerender } = render(<ModifierCallout callout={{ key: 'a', source: { name: null }, change: '-3 Morale' }} hold><div>row</div></ModifierCallout>);
    expect(screen.getByRole('status').textContent).toBe('-3 Morale');
    rerender(<ModifierCallout callout={{ key: 'b', source: { name: 'Hex', hidden: true }, change: '-3 Morale' }} hold><div>row</div></ModifierCallout>);
    expect(screen.getByRole('status').textContent).toBe('Unknown source-3 Morale');
  });
});

describe('source lines', () => {
  it('lists what grants a trait, with time left only for a timed source', () => {
    render(<TraitSourceList traitName="Lycanthropy" sources={[
      { key: 'pelt', source: { name: 'Wolf Pelt' }, time: { kind: 'held' } },
      { key: 'curse', source: { name: 'Moonlit Curse' }, time: { kind: 'timed', hoursLeft: 6 } },
    ]} />);
    expect(lines(screen.getByRole('list', { name: 'Lycanthropy sources' }))).toEqual(['Wolf Pelt', 'Moonlit Curse6 h left']);
  });

  it('draws nothing for a trait with no source', () => {
    const { container } = render(<TraitSourceList traitName="Stubborn" sources={[]} />);
    expect(container.textContent).toBe('');
  });

  it('names the Body, what set it and its time left', () => {
    render(<BodySourceLine view={{ bodyName: 'Wolf Form', source: { name: 'Moonlit Curse' }, time: { kind: 'timed', hoursLeft: 6 } }} />);
    expect(screen.getByText('Wolf Form · Moonlit Curse · 6 h left')).toBeTruthy();
  });
});

describe('EffectRows', () => {
  it('shows copies, what each Effect changes, its description and time left, and Until Removed for an untimed one', () => {
    render(<EffectRows rows={[
      { key: 'poison', name: 'Poison', description: 'Venom drains you.', time: { kind: 'timed', hoursLeft: 1 }, copies: 2,
        changes: [{ key: 'regen', kind: 'stat', statName: 'Health', facet: 'regen', amount: -2 }] },
      { key: 'dawn', name: 'Blessing of Dawn', time: { kind: 'permanent' }, copies: 1, changes: [
        { key: 'max', kind: 'stat', statName: 'Health', facet: 'max', amount: 10 },
        { key: 'warded', kind: 'trait', traitName: 'Warded' },
        { key: 'body', kind: 'body', bodyName: 'Stone Form' },
      ] },
    ]} />);
    // Collapsed at first: the changes open under the description.
    expect(screen.queryByRole('list', { name: 'Poison changes' })).toBeNull();
    for (const name of ['Poison', 'Blessing of Dawn']) fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${name}`) }));
    expect(lines(screen.getByRole('list', { name: 'Poison changes' }))).toEqual(['Health -2 / h']);
    expect(lines(screen.getByRole('list', { name: 'Blessing of Dawn changes' }))).toEqual(['Max Health +10', 'Trait: Warded', 'Body: Stone Form']);
    expect(screen.getByText('Venom drains you.')).toBeTruthy();
    expect(screen.getByText('1 h left')).toBeTruthy();
    expect(screen.getByText('Until Removed')).toBeTruthy();
    expect(screen.getByLabelText('2 copies')).toBeTruthy();
  });

  it('says so when the holder has no Effects', () => {
    render(<EffectRows rows={[]} />);
    expect(screen.getByRole('status').textContent).toBe('No effects to show.');
  });
});

describe('ChangeList', () => {
  const affection = (owner: string, amount = 70) => ({ key: owner, kind: 'stat' as const, statName: 'Affection', facet: 'value' as const, amount, owner });
  const names = ['Roxanne', 'Coco', 'Clementine', 'Mira', 'Sol', 'Dawn', 'Ivy', 'Fern'];

  it("reads a Regen change per its stat's unit, and keeps owners on different units apart", () => {
    const regen = (owner: string, per?: 'minutes') => ({ key: owner, kind: 'stat' as const, statName: 'Heat', facet: 'regen' as const, amount: -300, owner, ...(per && { per }) });
    render(<ChangeList label="Frigid changes" changes={[regen('Wolf', 'minutes'), regen('Bear', 'minutes'), regen('Owl')]} />);
    expect(lines(screen.getByRole('list', { name: 'Frigid changes' }))).toEqual(['Heat -5 / min · Wolf, Bear', 'Heat -300 / h · Owl']);
  });

  it('folds identical changes into one line naming their owners in list order', () => {
    render(<ChangeList label="Pokémon Master changes" changes={[
      affection('Roxanne'), affection('Coco'), affection('Wren', 40), affection('Clementine'),
      { key: 'gold', kind: 'stat', statName: 'Gold', facet: 'value', amount: 5 },
    ]} />);
    expect(lines(screen.getByRole('list', { name: 'Pokémon Master changes' }))).toEqual([
      'Affection +70 · Roxanne, Coco, Clementine', 'Affection +40 · Wren', 'Gold +5',
    ]);
  });

  it('names the first six owners and opens the rest in place from the keyboard', () => {
    render(<ChangeList label="changes" changes={names.map((name) => affection(name))} />);
    const list = screen.getByRole('list', { name: 'changes' });
    expect(lines(list)).toEqual(['Affection +70 · Roxanne, Coco, Clementine, Mira, Sol, Dawn +2 more']);
    const more = within(list).getByRole('button', { name: '+2 more' });
    more.focus();
    expect(more).toHaveFocus();
    fireEvent.click(more);
    expect(lines(list)).toEqual([`Affection +70 · ${names.join(', ')}`]);
    expect(within(list).queryByRole('button')).toBeNull();
  });
});
