import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ChipVocabulary } from '@/lib/chipVocabulary';
import { placeholderAccent } from '@/lib/highlightUtils';
import { accentAtChance, BENCHED, chanceChipStyle, type ChanceStyle } from '@/lib/chanceColor';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { tintMarkStyle } from '@/lib/previewTint';
import { EditorModeContext } from '@/lib/editorMode';
import type { GameLocation, Placeholder, PlaceholderGroup, Stat, Trait, TraitGroup, WorldOption } from '@/types';
import type { PinsWorld } from '@/components/editor/PlaceholderPinsSection';
import LibraryPlaceholdersEditor from './LibraryPlaceholdersEditor';
import PlaceholderManager from './PlaceholderManager';
import { phValueId, phValues } from '@/test/placeholderValues';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { PlaceholderPanelTab } from '@/views/placeholderPanelTabs';

/** A color as jsdom stores it once set inline — `hsl(…)` comes back as `rgb(…)`, a `var()` form verbatim. */
const cssColor = (value: string) => {
  const el = document.createElement('span');
  el.style.backgroundColor = value;
  return el.style.backgroundColor;
};

const updatePlaceholder = vi.fn();
const addPlaceholder = vi.fn();
// The other placeholders in the same store — what a value's chips may point at. Set per test.
let siblings: Placeholder[] = [];
vi.mock('@/contexts/placeholderStoreHooks', () => ({
  usePlaceholders: () => siblings,
  usePlaceholderCalls: () => ({
    setPlaceholders: vi.fn(),
    addPlaceholder,
    updatePlaceholder,
    removePlaceholder: vi.fn(),
  }),
  usePlaceholderCallsOptional: () => null,
  usePlaceholdersOptional: () => null,
  usePlaceholderStoreOwners: () => undefined,
  usePlaceholderLists: () => undefined,
  usePlaceholderCopiesInUse: () => undefined,
  usePlaceholderScope: () => undefined,
  usePlaceholderStoreOwner: () => undefined,
  useHasPlaceholderLists: () => false,
  usePlaceholderListsSelect: () => undefined,
}));
// The world behind the editor, as the Pins section reads it. Null, the default, is a library modal: an
// editor with no world at all.
interface TestWorld {
  traits: Trait[]; traitGroups: TraitGroup[]; locations: GameLocation[]; stats: Stat[]; placeholders: Placeholder[];
  placeholderGroups?: PlaceholderGroup[]; options?: WorldOption[];
}
let gameData: PinsWorld | null = null;
/** The world as the host last rendered it — what a test reads a write back from. */
let latest: TestWorld;
vi.mock('@/contexts/GameDataContext', () => ({
  useGameDataOptional: () => gameData,
}));
vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'));
// Radix Select never opens its listbox in jsdom, so the Pins section's source pickers stand in as native
// selects — the options stay genuinely under test. The trigger's own aria-label names the select and its
// focus handlers ride on it; text the trigger shows in place of the picked item shows as the picked option.
vi.mock('@/components/ui/select', async () => {
  const { Children, isValidElement } = await import('react');
  type TriggerProps = { 'aria-label'?: string; onFocus?: () => void; onBlur?: () => void; children?: React.ReactNode };
  const SelectTrigger = (_props: TriggerProps) => null;
  const SelectValue = (_props: { children?: React.ReactNode }) => null;
  return {
    Select: ({ value, onValueChange, children }: {
      value: string; onValueChange: (v: string) => void; children: React.ReactNode;
    }) => {
      const trigger = Children.toArray(children).find((c) => isValidElement(c) && c.type === SelectTrigger);
      const props: TriggerProps = isValidElement<TriggerProps>(trigger) ? trigger.props : {};
      const shown = Children.toArray(props.children).find((c) => isValidElement(c) && c.type === SelectValue);
      const display = isValidElement<{ children?: React.ReactNode }>(shown) ? shown.props.children : undefined;
      return (
        <select
          aria-label={props['aria-label'] || 'Select placeholder'}
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          onFocus={props.onFocus}
          onBlur={props.onBlur}
        >
          <option value="" />
          {display !== undefined && value && <option value={value} hidden>{display}</option>}
          {children}
        </select>
      );
    },
    SelectTrigger,
    SelectValue,
    SelectContent: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
      <option value={value}>{children}</option>
    ),
  };
});
// The value boxes are Lexical editors, which jsdom can't drive. Stubbed to a real controlled textarea, so
// the typing these tests do — newlines included — is genuine right up to the manager's own seam. The
// vocabulary it was handed is reported as an attribute: the chips themselves are out of jsdom's reach, so
// how many the field can insert is the one observable fact about them left here.
vi.mock('@/components/prompt/PromptField', () => ({
  default: ({ value, onChange, ariaLabel, placeholder, vocabulary }: {
    value: string; onChange: (v: string) => void; ariaLabel?: string; placeholder?: string;
    vocabulary?: ChipVocabulary;
  }) => (
    <textarea
      aria-label={ariaLabel}
      placeholder={placeholder}
      data-palette={vocabulary?.palette().length ?? 0}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const PARA = 'A weathered lighthouse.\n\nIts beam sweeps the bay.';

const ph = (over: Partial<Placeholder> = {}): Placeholder => ({
  id: 'p1',
  name: 'Scene',
  values: phValues(['Red', 'Blue']),
  ...over,
});

// Through the real codec, never a hand-written token: a test that spells the wire format itself keeps
// passing after that format moves.
/** A chip pointing at `id`, optionally drilled by slot name. */
const chip = (id: string, ...slots: string[]) =>
  encodePlaceholderToken({ id, mode: 'world', placementId: 'pl1', path: slots.map((name) => ({ kind: 'slot', name })) });

/** A chip drilled by an explicit pick — the other segment kind, which names a placeholder by id. */
const pickChip = (id: string, targetId: string) =>
  encodePlaceholderToken({ id, mode: 'world', placementId: 'pl1', path: [{ kind: 'val', ref: targetId }] });

/** The whole placeholder the manager last wrote through. */
const stored = () => updatePlaceholder.mock.calls.at(-1)?.at(-1) as Placeholder;
/** Its value list as the author reads it. Use `stored().values` where the assertion is about identity. */
const storedTexts = () => stored().values.map((v) => v.text);

const styleToggle = () => screen.getByRole('radiogroup', { name: 'Value editor style' });
const pickStyle = (name: 'Chips' | 'Multiline') =>
  fireEvent.click(within(styleToggle()).getByRole('radio', { name }));
const kindToggle = () => screen.getByRole('radiogroup', { name: 'Placeholder kind' });
const kindOption = (name: 'Wildcard' | 'Object') => within(kindToggle()).getByRole('radio', { name });
const pickKind = (name: 'Wildcard' | 'Object') => fireEvent.click(kindOption(name));
const box = (n: number) => screen.getByLabelText(`Value ${n}`) as HTMLTextAreaElement;
const type = (n: number, text: string) => fireEvent.change(box(n), { target: { value: text } });

beforeEach(() => {
  updatePlaceholder.mockClear();
  addPlaceholder.mockClear();
  // No world behind the editor unless a test mounts one — the library modal's case, and the default.
  gameData = null;
  // The placeholder being edited is itself in the store, always — so the values field is never the
  // literal-only form. A test that needs targets to point at adds them.
  siblings = [ph()];
});

/**
 * The placeholder editor's two value-editing styles. The chip row is the short-value case it has always
 * been; the multiline view is one markdown box per value, for the paragraph-length values authors write.
 * Both write the same `values: string[]` — the toggle is a lens, not a shape.
 */
describe('PlaceholderManager — chips vs multiline', () => {
  describe('which style opens', () => {
    it('opens in multiline when any value holds a newline', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Dusk']) })} />);
      expect(within(styleToggle()).getByRole('radio', { name: 'Multiline' })).toBeChecked();
      expect(box(1)).toHaveValue(PARA);
    });

    it('keeps the chip row for short values', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      expect(within(styleToggle()).getByRole('radio', { name: 'Chips' })).toBeChecked();
      expect(screen.queryByLabelText('Value 1')).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Add keyword' })).toBeInTheDocument();
    });

    it('changes nothing in the store on a round trip through both styles', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      expect(box(1)).toHaveValue('Red');
      pickStyle('Chips');
      expect(updatePlaceholder).not.toHaveBeenCalled();
    });

    it('shows a multiline value in the chip row as its first line', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Dusk']) })} />);
      pickStyle('Chips');
      expect(screen.getByText('A weathered lighthouse. …')).toBeInTheDocument();
      expect(screen.queryByText(/beam sweeps/)).not.toBeInTheDocument();
    });
  });

  describe('editing values', () => {
    it('stores a paragraph with its newlines, trimmed only at the ends', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']) })} />);
      pickStyle('Multiline');
      type(1, `  \n${PARA}\n  `);
      expect(storedTexts()).toEqual([PARA]);
    });

    it('drops a value that has been emptied', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      type(1, '   ');
      expect(storedTexts()).toEqual(['Blue']);
      // The box stays put — the author is mid-edit, not done with the slot.
      expect(box(1)).toHaveValue('   ');
    });

    it('collapses a box typed to match an earlier one, so the chip row never sees a repeat', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      type(2, 'Red');
      expect(storedTexts()).toEqual(['Red']);
    });

    it('leaves a box alone when its own write comes back as the placeholder', () => {
      // The real parent feeds every write back down as the prop, so the panel sees its own edit arrive from
      // outside on the very next render. Text still being typed — trailing space, empty — must survive that.
      const { rerender } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Blue']) })} />);
      pickStyle('Multiline');
      fireEvent.click(screen.getByRole('button', { name: 'Collapse value 2' }));
      type(1, 'Crimson ');
      rerender(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={stored()} />);

      expect(box(1)).toHaveValue('Crimson '); // not trimmed back under the caret
      expect(screen.getByRole('button', { name: 'Expand value 2' })).toBeInTheDocument(); // still collapsed
    });

    it('re-reads a value list rewritten from outside, and does not paste the old one back', () => {
      // The find bar replaces inside placeholder values, through the same store, while this panel is open
      // on that placeholder. The boxes are the editing truth only for edits they made themselves.
      const { rerender } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Dusk']) })} />);
      rerender(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Nightfall']) })} />);
      expect(box(2)).toHaveValue('Nightfall');

      type(1, 'Dawn');
      expect(storedTexts()).toEqual(['Dawn', 'Nightfall']);
    });

    it('adds a value with the Add Value button', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      fireEvent.click(screen.getByRole('button', { name: 'Add Value' }));
      type(3, 'Green');
      expect(storedTexts()).toEqual(['Red', 'Blue', 'Green']);
    });

    it('deletes a value with its box’s remove button', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      fireEvent.click(screen.getByRole('button', { name: 'Remove value 1' }));
      expect(storedTexts()).toEqual(['Blue']);
      expect(screen.queryByDisplayValue('Red')).not.toBeInTheDocument();
    });
  });

  describe('weights', () => {
    const weight = (n: number) => screen.getByLabelText(`Draw weight for value ${n}`);

    it('offers no weight until there are two values to weigh', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']) })} />);
      pickStyle('Multiline');
      expect(screen.queryByLabelText('Draw weight for value 1')).not.toBeInTheDocument();
      expect(screen.queryByText('100%')).not.toBeInTheDocument();
    });

    it('writes a weight from the box header and shows the resulting chance', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      fireEvent.change(weight(1), { target: { value: '3' } });
      expect(stored().weights).toEqual({ [phValueId('Red')]: 3 });
      expect(screen.getByText('75%')).toBeInTheDocument();
      expect(screen.getByText('25%')).toBeInTheDocument();
    });

    it('keeps a weight through a rename, with nothing carried across the edit', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      fireEvent.change(weight(1), { target: { value: '3' } });
      type(1, 'Crimson');
      expect(storedTexts()).toEqual(['Crimson', 'Blue']);
      // The value kept its id, so the weight map is untouched and the renamed value still weighs 3.
      expect(stored().values[0].id).toBe(phValueId('Red'));
      expect(stored().weights).toEqual({ [phValueId('Red')]: 3 });
      expect(weight(1)).toHaveValue(3);
    });

    it('drops the weight of a value the author removed', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      pickStyle('Multiline');
      fireEvent.change(weight(1), { target: { value: '3' } });
      fireEvent.click(screen.getByRole('button', { name: 'Remove value 1' }));
      expect(storedTexts()).toEqual(['Blue']);
      expect(stored().weights).toBeUndefined();
    });
  });

  describe('collapsing', () => {
    const collapseAll = () => screen.getByRole('button', { name: /^(Collapse|Expand) all values$/ });

    it('collapses one card to its first line, leaving its controls live', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Dusk']) })} />);
      fireEvent.click(screen.getByRole('button', { name: 'Collapse value 1' }));
      expect(screen.queryByLabelText('Value 1')).not.toBeInTheDocument();
      expect(screen.getByText('A weathered lighthouse. …')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Draw weight for value 1'), { target: { value: '2' } });
      expect(stored().weights).toEqual({ [phValueId(PARA)]: 2 });
      fireEvent.click(screen.getByRole('button', { name: 'Expand value 1' }));
      expect(box(1)).toHaveValue(PARA);
    });

    it('takes every card down and back up in one press', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA, 'Dusk']) })} />);
      fireEvent.click(collapseAll());
      expect(screen.queryByLabelText('Value 1')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Value 2')).not.toBeInTheDocument();

      fireEvent.click(collapseAll()); // now reading 'Expand all values'
      expect(box(1)).toHaveValue(PARA);
      expect(box(2)).toHaveValue('Dusk');
    });

    it('opens a list of three values collapsed and a list of two expanded', () => {
      const { unmount } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Green']) })} />);
      pickStyle('Multiline');
      expect(box(1)).toHaveValue('Red');
      expect(box(2)).toHaveValue('Green');
      unmount();

      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Green', 'Blue']) })} />);
      pickStyle('Multiline');
      expect(screen.queryByLabelText('Value 1')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Expand value 3' })).toBeInTheDocument();
    });

    it('opens a value added to a collapsed list expanded', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Green', 'Blue']) })} />);
      pickStyle('Multiline');
      fireEvent.click(screen.getByRole('button', { name: 'Add Value' }));
      expect(box(4)).toHaveValue('');
      expect(screen.queryByLabelText('Value 1')).not.toBeInTheDocument();
    });

    it('is not offered in the chip row, nor for a lone value', () => {
      const { unmount } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      expect(screen.queryByRole('button', { name: /all values$/ })).not.toBeInTheDocument();
      unmount();

      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([PARA]) })} />);
      expect(screen.queryByRole('button', { name: /all values$/ })).not.toBeInTheDocument();
    });
  });
});

/**
 * The kind selector: what a placeholder *is* — a Wildcard that randomizes over its values, or an Object
 * that holds them all. The flag is written the moment the author touches the selector; until then a
 * placeholder shows the kind its value count already implies, which is why no shipped world needs
 * migrating.
 */
describe('PlaceholderManager — kind', () => {
  it('is born a Wildcard', () => {
    render(<LibraryPlaceholdersEditor ownerName="Molly" />);
    fireEvent.click(screen.getByRole('button', { name: 'Add Placeholder' }));
    expect(addPlaceholder).toHaveBeenCalledWith(expect.objectContaining({ roll: true }));
  });

  it('writes the flag the moment the author declares an Object', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
    pickKind('Object');
    expect(stored().roll).toBe(false);
  });

  it('writes the flag back when the author declares a Wildcard', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false })} />);
    pickKind('Wildcard');
    expect(stored().roll).toBe(true);
  });

  it('keeps the kind when the one already on is clicked again', () => {
    // A single ToggleGroup clears its value when the active item is clicked again. An empty result here
    // would read as "no kind declared" and silently drop the author's word back to the inferred one.
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false })} />);
    pickKind('Object');
    expect(kindOption('Object')).toBeChecked();
    expect(updatePlaceholder).not.toHaveBeenCalled();
  });

  it('shows a legacy placeholder as the Wildcard it already behaves as, and writes nothing', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
    expect(kindOption('Wildcard')).toBeChecked();
    expect(updatePlaceholder).not.toHaveBeenCalled();
  });

  it('stays offered at one value, where the two kinds coincide', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']) })} />);
    expect(kindOption('Object')).toBeEnabled();
    pickKind('Object');
    expect(stored().roll).toBe(false);
  });

  describe('the state line', () => {
    it('reads Variable at one value, whichever kind is declared', () => {
      const { rerender } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']) })} />);
      expect(screen.getByText('A Variable, so it always resolves to its one value')).toBeInTheDocument();
      rerender(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']), roll: false })} />);
      expect(screen.getByText('A Variable, so it always resolves to its one value')).toBeInTheDocument();
    });

    // A one-value Variable whose value nests wildcards is not a constant: the chips roll, so the line says
    // so and points at the World | Unique choice its chip now offers. Nesting only a plain Variable is not.
    it('reads a one-value Variable holding wildcard chips as a template that rolls', () => {
      const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `pl-${id}` });
      siblings = [
        { id: 'adj', name: 'Adjective', values: phValues(['Rusty', 'Gilded']) },
        { id: 'noun', name: 'Noun', values: phValues(['Anchor', 'Lantern']) },
        { id: 'king', name: 'King', values: phValues(['Aldric']) },
      ];
      const { rerender } = render(
        <PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([`The ${chip('adj')} ${chip('noun')}`]) })} />,
      );
      expect(screen.getByText(
        'A template Variable, so it rolls its chips',
      )).toBeInTheDocument();
      rerender(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([`King ${chip('king')}`]) })} />);
      expect(screen.getByText('A Variable, so it always resolves to its one value')).toBeInTheDocument();
      siblings = [];
    });

    it('counts the values an Object shows together', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Blue', 'Green']), roll: false })} />);
      expect(screen.getByText('Shows all 3 values')).toBeInTheDocument();
    });

    it('says an empty placeholder resolves to nothing', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: [] })} />);
      expect(screen.getByText('No values yet, so this resolves to nothing')).toBeInTheDocument();
    });

    it('follows the selector as it is pressed', () => {
      render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
      expect(screen.getByText('Picks one of 2 values')).toBeInTheDocument();
      pickKind('Object');
      expect(screen.getByText('Shows all 2 values')).toBeInTheDocument();
    });
  });
});

/**
 * A value that is exactly one chip is the placeholder's structural child, so the values list is where an
 * author reads the parts a thing holds. Lexical is out of jsdom's reach, so what is asserted here is the
 * committed side: what a stored chip value reads as, and that the fields can insert one at all.
 */
describe('PlaceholderManager — chip values', () => {
  beforeEach(() => {
    siblings = [ph(), { id: 'p2', name: 'Hair', values: phValues(['Brown', 'Blonde']) }];
  });

  it('draws a lone-chip value as its target, not as the token behind it', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p2')]) })} />);
    expect(screen.getByText('Hair')).toBeInTheDocument();
    expect(screen.queryByText(/\{\{ph:/)).not.toBeInTheDocument();
  });

  it('wears its target’s accent, so a value that is a placeholder looks like one', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p2'), 'Red']) })} />);
    // The accent itself comes from the vocabulary, so what is asserted is that the chip took it — at full,
    // since an even split favors neither — and that the literal value beside it stayed a plain chip.
    const chipped = screen.getByText('Hair').closest('[data-chip]') as HTMLElement;
    expect(chipped.style.backgroundColor).toBe(cssColor(accentAtChance(placeholderAccent('p2'), 100).backgroundColor));
    expect((screen.getByText('Red').closest('[data-chip]') as HTMLElement).style.backgroundColor)
      .toBe('hsl(var(--secondary))');
  });

  it('draws a drilled chip as its whole path, so a part never reads like a root', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p2', 'Color')]) })} />);
    expect(screen.getByText('Hair › Color')).toBeInTheDocument();
  });

  it('names an explicit pick by the placeholder it selects, not by its id', () => {
    siblings = [...siblings, { id: 'p3', name: 'Brown', values: phValues(['brown']) }];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([pickChip('p2', 'p3')]) })} />);
    expect(screen.getByText('Hair › Brown')).toBeInTheDocument();
  });

  it('offers the typeahead in the chip row', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
    expect(screen.getByText('Add keyword, or type { to insert a placeholder')).toBeInTheDocument();
  });

  it('hands the multiline boxes the same placeholders to insert', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red']) })} />);
    pickStyle('Multiline');
    // The world's two placeholders, after the Persona Name chip every prose field offers.
    expect(box(1)).toHaveAttribute('data-palette', '3');
  });

  // The one-line summaries are plain text, so a chip in a value has nowhere to draw itself and would print
  // the token instead — the raw shape an author should never see.
  it('names the chip in a collapsed multiline card, rather than printing its token', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p2'), 'Red']) })} />);
    pickStyle('Multiline');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse value 1' }));
    expect(screen.getByText('Hair')).toBeInTheDocument();
    expect(screen.queryByText(/\{\{ph:/)).not.toBeInTheDocument();
  });

  it('names the chip in the draw-weight pop-out, rather than printing its token', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p2'), 'Red']) })} />);
    fireEvent.click(screen.getByText('Hair'));
    // Two now: the chip itself, and the pop-out's title for the value it opened on.
    expect(screen.getAllByText('Hair')).toHaveLength(2);
    expect(screen.queryByText(/\{\{ph:/)).not.toBeInTheDocument();
  });

  it('removes a value from its × without opening the weight pop-out over the gone chip', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Red', 'Blue', 'Green']) })} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Red' }));
    expect(screen.queryByText('Red')).not.toBeInTheDocument();
    // The × sits inside the chip whose click opens the pop-out; a remove that also opened it left the
    // pop-out anchored to nothing, in the corner of the screen.
    expect(screen.queryByLabelText('Draw weight')).not.toBeInTheDocument();
  });
});

/**
 * An Object applies every value together and never draws, so nothing about it is worth weighing: the chip
 * pop-out, the box stepper and the eye all go. Preview stays — an Object that nests wildcards still gives a
 * useful sample — and the Wildcard kind brings all three back.
 */
describe('PlaceholderManager — an Object', () => {
  const three = () => phValues(['Red', 'Blue', 'Green']);
  const eye = () => screen.queryByRole('button', { name: /roll chances/i });
  const stepper = () => screen.queryByLabelText('Draw weight for value 1');
  const popOut = () => screen.queryByLabelText('Draw weight');

  it('opens no weight pop-out on a chip click', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false, values: three() })} />);
    fireEvent.click(screen.getByText('Red'));
    expect(popOut()).not.toBeInTheDocument();
  });

  it('shows no stepper in the box view', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false, values: three() })} />);
    pickStyle('Multiline');
    expect(screen.getByRole('button', { name: 'Expand value 3' })).toBeInTheDocument(); // three values open collapsed
    expect(stepper()).not.toBeInTheDocument();
  });

  it('offers no eye, and keeps Preview', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false, values: three() })} />);
    expect(eye()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview' })).toBeInTheDocument();
  });

  it('gets all three back the moment it is declared a Wildcard', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false, values: three() })} />);
    pickKind('Wildcard');
    expect(eye()).toBeInTheDocument();
    fireEvent.click(screen.getByText('Red'));
    expect(popOut()).toBeInTheDocument();
    pickStyle('Multiline');
    expect(stepper()).toBeInTheDocument();
  });

  it('takes the revealed numbers down with the eye when a Wildcard is declared an Object', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: three() })} />);
    fireEvent.click(screen.getByRole('button', { name: /Show roll chances/i }));
    expect(screen.getByText(/^Red/)).toHaveTextContent('(33%)');
    pickKind('Object');
    expect(eye()).not.toBeInTheDocument();
    expect(screen.getByText(/^Red/)).not.toHaveTextContent('%');
  });

  it('closes an open weight pop-out when a Wildcard is declared an Object', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: three() })} />);
    fireEvent.click(screen.getByText('Red'));
    expect(popOut()).toBeInTheDocument();
    pickKind('Object');
    expect(popOut()).not.toBeInTheDocument();
  });
});

/**
 * A shared row opens this same panel with the name, the kind and the values locked — they belong to the
 * original — and the draw weights live. Those weights are written as an override on the parent placeholder, so benching
 * a value for one character leaves the original, and every other parent placeholder, exactly as they were.
 */
describe('PlaceholderManager — a shared row', () => {
  /** Molly holds the placeholder under test without owning it, which is what makes the row a shared one. */
  const parent = (over: Partial<Placeholder> = {}): Placeholder => ({
    id: 'h1', name: 'Molly', roll: false, values: phValues([chip('p1')]), ...over,
  });
  const site = { ownerId: 'h1', key: phValueId(chip('p1')) };
  const shared = (over: Partial<Placeholder> = {}) =>
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph(over)} share={site} />);
  const weightChip = (label: string) => screen.getByRole('button', { name: `Draw weight for ${label}` });
  const setWeight = (n: number) => fireEvent.change(screen.getByLabelText('Draw weight'), { target: { value: String(n) } });

  beforeEach(() => { siblings = [parent(), ph()]; });

  it('locks the name, the kind and the value list', () => {
    shared();
    expect(screen.getByDisplayValue('Scene')).toBeDisabled();
    expect(kindOption('Object')).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: 'Add keyword' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Value editor style' })).not.toBeInTheDocument();
    expect(screen.getByText('Shared row. Only its draw weights change here.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More about Shared Row' }));
    expect(screen.getByText(/values come from the original/i)).toBeInTheDocument();
  });

  it('writes the weight onto the parent placeholder, and never onto the original', () => {
    shared();
    fireEvent.click(weightChip('Red'));
    setWeight(0);
    expect(stored().id).toBe('h1');
    expect(stored().sharedWeights).toEqual({ [site.key]: { [phValueId('Red')]: 0 } });
    expect(stored().values.map((v) => v.text)).toEqual([chip('p1')]); // the parent placeholder is otherwise untouched
  });

  it('drops the override when the weight goes back to what the original draws by', () => {
    siblings = [parent({ sharedWeights: { [site.key]: { [phValueId('Red')]: 0 } } }), ph()];
    shared();
    fireEvent.click(weightChip('Red'));
    setWeight(1);
    expect(stored().sharedWeights).toBeUndefined();
  });

  it('reads the merged weights, so the revealed chance belongs to this row', () => {
    siblings = [parent({ sharedWeights: { [site.key]: { [phValueId('Red')]: 0 } } }), ph()];
    shared();
    fireEvent.click(screen.getByRole('button', { name: /Show roll chances/i }));
    expect(weightChip('Red')).toHaveTextContent('(0%)');
    expect(weightChip('Blue')).toHaveTextContent('(100%)');
  });

  it('keeps a benched value in the list, which is the only way back off the bench', () => {
    siblings = [parent({ sharedWeights: { [site.key]: { [phValueId('Red')]: 0 } } }), ph()];
    shared();
    expect(weightChip('Red')).toBeInTheDocument();
  });

  it('offers no weight on a shared Object, and says why', () => {
    shared({ roll: false });
    expect(screen.queryByRole('button', { name: /Draw weight for/ })).not.toBeInTheDocument();
    expect(screen.getByText('Shared row. Its values come from the original.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'More about Shared Row' }));
    expect(screen.getByText(/never draws/i)).toBeInTheDocument();
  });

  it('falls back to the plain editor when the parent placeholder is gone', () => {
    siblings = [ph()];
    shared();
    expect(screen.getByDisplayValue('Scene')).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'Add keyword' })).toBeInTheDocument();
  });

  // The wiring: the list selects rows, and which row it is decides whether the panel locks. Both rows here
  // are the one placeholder, so a panel keyed by the placeholder alone could not tell them apart.
  it('locks the nested row and leaves the original unlocked, from the list', () => {
    render(<LibraryPlaceholdersEditor ownerName="Molly" />);
    const rows = screen.getAllByRole('button', { name: 'Duplicate' })
      .map((b) => b.parentElement as HTMLElement);
    const named = (name: string) =>
      rows.filter((r) => r.querySelector(':scope > span.truncate')?.textContent === name);
    // Molly, then Scene under her, then Scene at the top level.
    expect(named('Scene')).toHaveLength(2);

    fireEvent.click(named('Scene')[0].querySelector(':scope > span.truncate') as HTMLElement);
    expect(screen.getByDisplayValue('Scene')).toBeDisabled();

    fireEvent.click(named('Scene')[1].querySelector(':scope > span.truncate') as HTMLElement);
    expect(screen.getByDisplayValue('Scene')).toBeEnabled();
  });
});

/** Chips carry their draw chance in color at all times; the eye adds the number. The color is relative:
 *  each value against the strongest sibling, so an even split is a row of ordinary chips and a value fades
 *  only when another is favored over it. A plain value mixes toward the benched look; a value that is
 *  another placeholder keeps that placeholder's hue and loses saturation, and at 0 both look the same. The
 *  number stays the real chance, ancestors multiplied in, so a nested chip's figure reads as the branch it
 *  really is. */
describe('PlaceholderManager — chance coloring', () => {
  const chipOf = (label: string) => screen.getByText(label).closest('[data-chip]') as HTMLElement;
  const bg = (label: string) => chipOf(label).style.backgroundColor;
  const look = (label: string) => {
    const { backgroundColor, color, opacity } = chipOf(label).style;
    return { backgroundColor, color, opacity };
  };
  const css = (style: ChanceStyle) => ({
    backgroundColor: cssColor(style.backgroundColor), color: cssColor(style.color), opacity: String(style.opacity),
  });

  it('shows an even split as ordinary secondary chips, nothing faded', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues(['Ash', 'Jet', 'Rust', 'Moss']) })} />);
    for (const v of ['Ash', 'Jet', 'Rust', 'Moss']) expect(look(v)).toEqual(css(chanceChipStyle(100)));
  });

  it('fades the values a heavier sibling is favored over, at their share of its chance', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({
      values: phValues(['Ash', 'Jet', 'Rust', 'Moss']), weights: { [phValueId('Ash')]: 3 },
    })} />);
    expect(look('Ash')).toEqual(css(chanceChipStyle(100)));
    for (const v of ['Jet', 'Rust', 'Moss']) expect(look(v)).toEqual(css(chanceChipStyle(100 / 3)));
  });

  it('benches a weight-0 value of either kind to one identical look', () => {
    siblings = [ph(), { id: 'p2', name: 'Hair', values: phValues(['Brown', 'Blonde']) }];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({
      values: phValues(['Red', 'Blue', chip('p2')]), weights: { [phValueId('Blue')]: 0, [phValueId(chip('p2'))]: 0 },
    })} />);
    expect(look('Red')).toEqual(css(chanceChipStyle(100)));
    expect(look('Blue')).toEqual(css(BENCHED));
    expect(look('Hair')).toEqual(css(BENCHED));
  });

  it('colors every value of an Object as full — all of them apply', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ roll: false })} />);
    expect(bg('Red')).toBe(chanceChipStyle(100).backgroundColor);
  });

  it('keeps a reference chip’s color relative to its siblings while its number carries the row it sits in', () => {
    // Molly picks one of two variants; the Northern variant is one of two values holding Hair.
    const hair: Placeholder = { id: 'hair', name: 'Hair', values: phValues(['Brown', 'Blonde']) };
    const northern: Placeholder = { id: 'northern', name: 'Northern', values: phValues([chip('hair'), 'bald']) };
    const molly: Placeholder = { id: 'molly', name: 'Molly', values: phValues([chip('northern'), 'Southern']) };
    siblings = [molly, northern, hair];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={northern} rowId="molly/northern" />);
    // Hair and bald split Northern evenly, so neither is favored: the row's 50% is common to both.
    expect(bg('Hair')).toBe(cssColor(accentAtChance(placeholderAccent('hair'), 100).backgroundColor));
    fireEvent.click(screen.getByRole('button', { name: /Show roll chances/i }));
    const chips = [...document.querySelectorAll('[data-chip]')].map((el) => el.textContent);
    // 50% of Northern's own draw, inside Molly's 50% branch.
    expect(chips).toContain('Hair (25%)');
    // The plain value beside it shows its own chance — the ramp reads the placeholder's shape.
    expect(chips).toContain('bald (50%)');
  });

  it('desaturates a reference chip a sibling is favored over', () => {
    siblings = [ph(), { id: 'p2', name: 'Hair', values: phValues(['Brown', 'Blonde']) }];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({
      values: phValues(['Red', chip('p2')]), weights: { [phValueId('Red')]: 4 },
    })} />);
    expect(bg('Hair')).toBe(cssColor(accentAtChance(placeholderAccent('p2'), 25).backgroundColor));
  });

  it('colors a shared row’s read-only chips the same way', () => {
    const molly: Placeholder = { id: 'molly', name: 'Molly', values: phValues([chip('p1')]) };
    siblings = [ph(), molly];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} rowId="molly/p1" share={{ ownerId: 'molly', key: phValueId(chip('p1')) }} />);
    expect(bg('Red')).toBe(chanceChipStyle(100).backgroundColor);
  });
});

/** The dice: one sample of what the placeholder produces, nested chips resolved, drawn again on every
 *  click and never stored. */
describe('PlaceholderManager — the preview sample', () => {
  const preview = () => screen.getByRole('button', { name: 'Preview' });

  it('shows the result inline, with nested chips resolved to a real string', () => {
    siblings = [ph(), { id: 'p2', name: 'Hair', values: phValues(['Brown']) }];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([`${chip('p2')} hair`]) })} />);
    fireEvent.click(preview());
    expect(screen.getByRole('status', { name: 'Sample preview' })).toHaveTextContent('Brown hair');
  });

  it('names itself Preview, and says on hover that the sample is only a look', async () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />, { wrapper: TooltipProvider });
    await userEvent.hover(preview());
    await waitFor(() => expect(screen.getByText('Preview a sample of this placeholder')).toBeInTheDocument());
  });

  it('paints each direct chip’s run in its placeholder’s accent, named in the tip, literal text plain', async () => {
    siblings = [ph(), { id: 'p2', name: 'Hair', values: phValues(['Brown']) }, { id: 'p3', name: 'Eyes', values: phValues(['Green']) }];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([`${chip('p2')} and ${chip('p3')}`]) })} />, { wrapper: TooltipProvider });
    fireEvent.click(preview());
    const status = screen.getByRole('status', { name: 'Sample preview' });
    expect(status).toHaveTextContent('Brown and Green');
    const marks = within(status).getAllByText(/Brown|Green/, { selector: 'mark' });
    expect(marks.map((m) => m.textContent)).toEqual(['Brown', 'Green']);
    expect(marks[0].style.backgroundColor).toBe(cssColor(String(tintMarkStyle(placeholderAccent('p2'))?.backgroundColor)));
    expect(marks[1].style.backgroundColor).toBe(cssColor(String(tintMarkStyle(placeholderAccent('p3'))?.backgroundColor)));
    expect(within(status).queryByText('and', { selector: 'mark' })).not.toBeInTheDocument();
    // The tip names the placeholder; the run itself keeps the drawn text as its only content. The value
    // chip row already spells the name once, so the tip is the one more the hover adds.
    const named = screen.getAllByText('Eyes').length;
    await userEvent.hover(marks[1]);
    await waitFor(() => expect(screen.getAllByText('Eyes')).toHaveLength(named + 1));
    expect(within(status).queryByText('Eyes')).toBeNull();
  });

  it('names a scoped producer the way the palette does, and drops the owner inside that owner’s own row', async () => {
    const eyes: Placeholder = { id: 'p-eyes', name: 'Eyes', values: phValues(['Green']) };
    const hair: Placeholder = { id: 'p-hair', name: 'Hair', values: phValues(['Brown']) };
    siblings = [ph(), eyes, hair];
    // Both belong to Molly; the world's own Scene is edited first, so the tip carries her name.
    // Nothing here writes back; the tip only needs the owner index.
    const noWrite = {
      updateTrait: () => {}, updateEntity: () => {}, updateLocation: () => {}, updateStat: () => {}, updatePlaceholder: () => {},
      updateOption: () => {},
    };
    gameData = {
      ...noWrite,
      placeholders: siblings,
      placeholderOwners: new Map([
        ['p-eyes', { kind: 'entity' as const, id: 'molly', name: 'Molly' }],
        ['p-hair', { kind: 'entity' as const, id: 'molly', name: 'Molly' }],
      ]),
    };
    const { unmount } = render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: phValues([chip('p-eyes')]) })} />, { wrapper: TooltipProvider });
    fireEvent.click(preview());
    await userEvent.hover(within(screen.getByRole('status', { name: 'Sample preview' })).getByText('Green'));
    await waitFor(() => expect(screen.getAllByText('Molly › Eyes').length).toBeGreaterThan(0));
    unmount();
    // Molly's own Hair drawing Molly's Eyes: the panel already says whose it is, so the tip reads bare.
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={{ ...hair, values: phValues([chip('p-eyes')]) }} />, { wrapper: TooltipProvider });
    fireEvent.click(preview());
    await userEvent.hover(within(screen.getByRole('status', { name: 'Sample preview' })).getByText('Green'));
    await waitFor(() => expect(screen.getAllByText('Eyes').length).toBeGreaterThan(0));
    expect(screen.queryByText('Molly › Eyes')).toBeNull();
  });

  it('draws again on each click', () => {
    const values = phValues(['Red', 'Blue']);
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values })} />);
    const seen = new Set<string>();
    for (let i = 0; i < 40 && seen.size < 2; i++) {
      fireEvent.click(preview());
      seen.add(screen.getByRole('status', { name: 'Sample preview' }).textContent ?? '');
    }
    expect(seen).toEqual(new Set(['Red', 'Blue']));
  });

  it('respects a benched value', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ weights: { [phValueId('Blue')]: 0 } })} />);
    for (let i = 0; i < 20; i++) {
      fireEvent.click(preview());
      expect(screen.getByRole('status', { name: 'Sample preview' })).toHaveTextContent('Red');
    }
  });

  it('is hidden with nothing to draw from, and persists nothing', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ values: [] })} />);
    expect(screen.queryByRole('button', { name: 'Preview' })).not.toBeInTheDocument();
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph({ id: 'other' })} />);
    fireEvent.click(preview());
    expect(updatePlaceholder).not.toHaveBeenCalled();
  });

  it('drops the sample once the values change under it', () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={ph()} />);
    fireEvent.click(preview());
    expect(screen.getByRole('status', { name: 'Sample preview' })).toBeInTheDocument();
    pickStyle('Multiline');
    type(1, 'Crimson');
    expect(screen.queryByRole('status', { name: 'Sample preview' })).not.toBeInTheDocument();
  });
});

/** The pin button on each value chip: what other placeholders read as while this one reads as that value. */
describe('PlaceholderManager — value pins', () => {
  const WEATHER: Placeholder = { id: 'p2', name: 'Weather', values: phValues(['fog', 'sun']) };
  /** Red pinning Weather to fog; Blue pinning nothing. */
  const pinned = (pins = [{ placeholderId: 'p2', value: 'fog' }]) => {
    const values = phValues(['Red', 'Blue']);
    const scene = ph({ values: [{ ...values[0], pins }, values[1]] });
    siblings = [scene, WEATHER];
    return scene;
  };
  const pinButton = (value: string) => screen.getByRole('button', { name: `Pins for ${value}` });

  it('counts the value’s pins on the badge, and opens them in a popover', async () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={pinned()} />);
    expect(pinButton('Red').textContent).toBe('1');
    expect(pinButton('Blue').textContent).toBe('');
    await userEvent.click(pinButton('Red'));
    expect(screen.getByRole('textbox', { name: 'Pinned Value' })).toHaveValue('fog');
  });

  it('writes the popover’s rows onto that value, by id, and leaves the others alone', async () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={pinned()} />);
    await userEvent.click(pinButton('Red'));
    await userEvent.click(screen.getByRole('textbox', { name: 'Pinned Value' }));
    await userEvent.click(screen.getByRole('button', { name: 'sun' }));
    expect(stored().values.map((v) => v.pins)).toEqual([
      [{ placeholderId: 'p2', value: 'sun', valueId: phValueId('sun') }],
      undefined,
    ]);
    // Emptying the list drops the field rather than leaving an empty array behind.
    await userEvent.click(screen.getByRole('button', { name: 'Remove Pin' }));
    expect(stored().values[0].pins).toBeUndefined();
  });

  it('refuses a pin on the value’s own placeholder: not offered, and noted where one is stored', async () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={pinned([{ placeholderId: 'p1', value: 'Blue' }])} />);
    await userEvent.click(pinButton('Red'));
    expect(screen.getByText("A value can't pin its own placeholder")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Select placeholder' }));
    expect(screen.getAllByTestId('placeholder-section-row').map((r) => r.textContent)).toEqual(['Weather']);
  });

  it('shows no pin button in Simple mode', () => {
    render(
      <EditorModeContext.Provider value={{ mode: 'simple', advanced: false, setMode: () => {} }}>
        <PlaceholderManager tab="details" onTabChange={() => {}} placeholder={pinned()} />
      </EditorModeContext.Provider>,
    );
    expect(screen.queryByRole('button', { name: /^Pins for/ })).toBeNull();
  });

  it('offers the same button and the same popover in the multiline style', async () => {
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={pinned()} />);
    pickStyle('Multiline');
    expect(pinButton('Red').textContent).toBe('1');
    expect(pinButton('Blue').textContent).toBe('');
    await userEvent.click(pinButton('Red'));
    expect(screen.getByRole('textbox', { name: 'Pinned Value' })).toHaveValue('fog');
  });

  it('carries the pin button on a value holding newlines, which only the multiline style can edit', () => {
    const para = 'A long value.\n\nWith a second paragraph.';
    const scene = ph({ values: [{ id: 'v-para', text: para, pins: [{ placeholderId: 'p2', value: 'fog' }] }] });
    siblings = [scene, WEATHER];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={scene} />);
    expect(within(styleToggle()).getByRole('radio', { name: 'Multiline' })).toBeChecked();
    expect(pinButton('A long value. …').textContent).toBe('1');
  });
});

/**
 * The Pins section: every pin aimed at this placeholder from any source, edited in place and written back
 * to the source that holds it. The world is React state here, so what a write lands is what the next
 * render lists.
 */
describe('PlaceholderManager — the Pins section', () => {
  const TOWN = ph({ id: 'town', name: 'Town', values: phValues(['Marrow', 'Fen Town']) });
  const sworn: Trait = { id: 'sworn', name: 'Sworn', modifiers: [], placeholderPins: [{ placeholderId: 'town', value: 'Marrow' }] };
  const fen: GameLocation = { id: 'fen', name: 'The Fen' };
  const moor: GameLocation = { id: 'moor', name: 'The Moor' };
  const hunger: Stat = {
    id: 'hunger', name: 'Hunger', type: 'number', description: '', min: 0, max: 100, regen: 0, starting: 50,
    descriptors: [{ id: 'b0', threshold: 20, description: 'Starving', placeholderPins: [{ placeholderId: 'town', value: 'Hollow' }] }],
  };
  const REGION: Placeholder = {
    id: 'region', name: 'Region',
    values: [{ id: 'v-north', text: 'Northern', pins: [{ placeholderId: 'town', value: 'Snowfall' }] }, { id: 'v-south', text: 'Southern' }],
  };
  const base = (): TestWorld => ({
    traits: [sworn], traitGroups: [], locations: [fen, moor], stats: [hunger], placeholders: [TOWN, REGION],
  });

  /** The world editor's store, reduced to what the section reads and writes. */
  const Host = ({ initial, placeholder = TOWN, openOn = 'pins' }: {
    initial: TestWorld;
    placeholder?: Placeholder;
    openOn?: PlaceholderPanelTab;
  }) => {
    const [state, setState] = useState(initial);
    const [tab, setTab] = useState(openOn);
    const swap = <T extends { id: string }>(list: T[], item: T) => list.map((x) => (x.id === item.id ? item : x));
    latest = state;
    gameData = {
      ...state,
      updateTrait: (t) => setState((w) => ({ ...w, traits: swap(w.traits, t) })),
      updateLocation: (l) => setState((w) => ({ ...w, locations: swap(w.locations, l) })),
      updateStat: (s) => setState((w) => ({ ...w, stats: swap(w.stats, s) })),
      updatePlaceholder: (p) => setState((w) => ({ ...w, placeholders: swap(w.placeholders, p) })),
      updateOption: (o) => setState((w) => ({ ...w, options: swap(w.options ?? [], o) })),
      // No entity in this world owns a trait.
      updateEntity: () => {},
    };
    return <PlaceholderManager tab={tab} onTabChange={setTab} placeholder={placeholder} />;
  };
  const world = () => latest;
  const sources = () => screen.getAllByRole('combobox', { name: 'Pin Source' }) as HTMLSelectElement[];
  const values = () => screen.getAllByRole('textbox', { name: 'Pinned Value' }) as HTMLInputElement[];
  const location = (id: string) => world().locations.find((l) => l.id === id)!;
  // A closed picker holds no list; the click focuses it, and focus mounts every option.
  const opened = async (picker: HTMLElement) => {
    await userEvent.click(picker);
    return picker;
  };
  const openAndPick = async (picker: HTMLElement, option: string) => userEvent.selectOptions(await opened(picker), option);

  beforeEach(() => {
    siblings = [TOWN, REGION];
  });
  afterEach(() => {
    gameData = null;
  });

  it('lists every pin on this placeholder, strongest source first, each row naming its source', () => {
    render(<Host initial={base()} />);
    expect(values().map((v) => v.value)).toEqual(['Hollow', 'Marrow', 'Snowfall']);
    expect(sources().map((s) => s.selectedOptions[0].textContent)).toEqual(['Hunger ≤ 20', 'Trait: Sworn', 'Region = Northern']);
    // Each row says who else claims the placeholder and which one the rules pick.
    expect(screen.getAllByText(/Also pinned by/).length).toBe(3);
  });

  it('adds a location pin — kind, then source — and the pin lands on that location', async () => {
    render(<Host initial={base()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add Pin' }));
    await openAndPick(screen.getByRole('combobox', { name: 'Pin Kind' }), 'Location');
    const picker = await opened(screen.getByRole('combobox', { name: 'New Pin Source' }));
    expect(within(picker).getAllByRole('option').map((o) => o.textContent)).toEqual(['', 'The Fen', 'The Moor']);
    await userEvent.selectOptions(picker, 'The Fen');
    expect(location('fen').placeholderPins).toEqual([{ placeholderId: 'town', value: '' }]);
    // The draft is spent; the new row sits in its precedence slot, under the band and over the trait.
    expect(screen.queryByRole('combobox', { name: 'Pin Kind' })).toBeNull();
    expect(values().map((v) => v.value)).toEqual(['Hollow', '', 'Marrow', 'Snowfall']);
  });

  it('edits a pin’s value in place, naming the value by id when the list carries it', () => {
    render(<Host initial={{ ...base(), locations: [{ ...fen, placeholderPins: [{ placeholderId: 'town', value: '' }] }, moor] }} />);
    fireEvent.change(values()[1], { target: { value: 'Fen Town' } });
    expect(location('fen').placeholderPins).toEqual([{ placeholderId: 'town', value: 'Fen Town', valueId: phValueId('Fen Town') }]);
    // Nothing else moved.
    expect(world().traits[0].placeholderPins).toEqual(sworn.placeholderPins);
  });

  it('re-aims a pin at another source of the same kind, carrying the pin across', async () => {
    const pin = { placeholderId: 'town', value: 'Fen Town', valueId: phValueId('Fen Town') };
    render(<Host initial={{ ...base(), locations: [{ ...fen, placeholderPins: [pin] }, moor] }} />);
    await openAndPick(sources()[1], 'The Moor');
    expect(location('fen').placeholderPins).toBeUndefined();
    expect(location('moor').placeholderPins).toEqual([pin]);
    expect(sources()[1].selectedOptions[0].textContent).toBe('Location: The Moor');
  });

  it('removes a pin from its source', async () => {
    render(<Host initial={{ ...base(), locations: [{ ...fen, placeholderPins: [{ placeholderId: 'town', value: 'Fen Town' }] }, moor] }} />);
    await userEvent.click(screen.getAllByRole('button', { name: 'Remove Pin' })[1]);
    expect(location('fen').placeholderPins).toBeUndefined();
    expect(values().map((v) => v.value)).toEqual(['Hollow', 'Marrow', 'Snowfall']);
  });

  it('adds, edits and removes a pin on a World Option', async () => {
    const season: WorldOption = {
      id: 'season', name: 'Season', type: 'choice', default: 'wet', shownToPlayer: true, midGame: false,
      values: [{ id: 'wet', name: 'Wet' }, { id: 'dry', name: 'Dry' }],
    };
    const wetPins = () => {
      const option = world().options![0];
      return option.type === 'choice' ? option.values[0].placeholderPins : null;
    };
    render(<Host initial={{ ...base(), options: [season] }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add Pin' }));
    await openAndPick(screen.getByRole('combobox', { name: 'Pin Kind' }), 'World Option');
    const picker = await opened(screen.getByRole('combobox', { name: 'New Pin Source' }));
    await userEvent.selectOptions(picker, within(picker).getAllByRole('option')[1]);
    expect(wetPins()).toEqual([{ placeholderId: 'town', value: '' }]);

    const row = () => values().findIndex((_, i) => /Season/.test(sources()[i].selectedOptions[0].textContent ?? ''));
    fireEvent.change(values()[row()], { target: { value: 'Fen Town' } });
    expect(wetPins()).toEqual([{ placeholderId: 'town', value: 'Fen Town', valueId: phValueId('Fen Town') }]);

    await userEvent.click(screen.getAllByRole('button', { name: 'Remove Pin' })[row()]);
    expect(wetPins()).toBeUndefined();
  });

  it('offers a value picker that leaves this placeholder’s own values out', async () => {
    render(<Host initial={base()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add Pin' }));
    await openAndPick(screen.getByRole('combobox', { name: 'Pin Kind' }), 'Placeholder Value');
    const picker = await opened(screen.getByRole('combobox', { name: 'New Pin Source' }));
    expect(within(picker).getAllByRole('option').map((o) => o.textContent)).toEqual(['', 'Region = Northern', 'Region = Southern']);
  });

  it('offers a blueprint only trait and blueprint-side value sources', async () => {
    const garb: Placeholder = { id: 'garb', name: 'Garb', groupId: 'bp', values: [{ id: 'v-white', text: 'white tabard' }] };
    const plate: Placeholder = { id: 'plate', name: 'Plate', groupId: 'bp', values: [{ id: 'v-gilt', text: 'gilt' }] };
    const initial = {
      ...base(), placeholders: [TOWN, REGION, garb, plate],
      placeholderGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' as const }],
    };
    siblings = initial.placeholders;
    render(<Host initial={initial} placeholder={garb} />);
    await userEvent.click(screen.getByRole('button', { name: 'Add Pin' }));
    const kinds = await opened(screen.getByRole('combobox', { name: 'Pin Kind' }));
    expect(within(kinds).getAllByRole('option').map((o) => o.textContent)).toEqual(['', 'Trait', 'Placeholder Value']);
    await userEvent.selectOptions(kinds, 'Placeholder Value');
    const picker = await opened(screen.getByRole('combobox', { name: 'New Pin Source' }));
    expect(within(picker).getAllByRole('option').map((o) => o.textContent)).toEqual(['', 'Plate = gilt']);
  });

  it('lives on its own tab, apart from the values', async () => {
    render(<Host initial={base()} openOn="details" />);
    expect(screen.queryByText('Placeholder Pins')).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Pins' }));
    expect(screen.getByText('Placeholder Pins')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'false');
  });

  it('is hidden in Simple mode', () => {
    render(
      <EditorModeContext.Provider value={{ mode: 'simple', advanced: false, setMode: () => {} }}>
        <Host initial={base()} />
      </EditorModeContext.Provider>,
    );
    expect(screen.queryByText('Placeholder Pins')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add Pin' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Pins' })).toBeNull();
  });

  it('is hidden where there is no world behind the editor, as in a library modal', () => {
    render(<PlaceholderManager tab="pins" onTabChange={() => {}} placeholder={TOWN} />);
    expect(screen.queryByRole('tab', { name: 'Pins' })).toBeNull();
    expect(screen.queryByText('Placeholder Pins')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add Pin' })).toBeNull();
  });
});

// Stat code reaches a part as a member of its parent placeholder, and every placeholder already carries six members of
// its own. A part named like one of those loses the name, which the author has to be told here.
describe('PlaceholderManager — a part named like a code member', () => {
  const parent = ph({ id: 'parent', name: 'Hair', values: phValues([chip('part')]) });
  const warning = () => screen.queryByText(/which shadows this part in scripts/);

  it('warns on a part whose name is one of an entry’s own members', () => {
    const part = ph({ id: 'part', name: 'value', values: phValues(['ash']), ownerId: 'parent' });
    siblings = [parent, part];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={part} />);
    expect(warning()).toBeInTheDocument();
  });

  it('says nothing about a part named anything else', () => {
    const part = ph({ id: 'part', name: 'Shade', values: phValues(['ash']), ownerId: 'parent' });
    siblings = [parent, part];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={part} />);
    expect(warning()).not.toBeInTheDocument();
  });

  it('says nothing about a top-level placeholder of that name, which code reaches by bare name', () => {
    const top = ph({ id: 'top', name: 'value', values: phValues(['ash']) });
    siblings = [top];
    render(<PlaceholderManager tab="details" onTabChange={() => {}} placeholder={top} />);
    expect(warning()).not.toBeInTheDocument();
  });
});
