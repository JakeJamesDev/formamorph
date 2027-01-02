import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { encodePlaceholderToken } from '@/lib/placeholders';
import type { GameLocation, Placeholder, Trait } from '@/types';
import { EditorModeContext } from '@/lib/editorMode';
import TraitManager from './TraitManager';
import type { TraitPanelTab } from '@/views/traitPanelTabs';

import { cssValue } from '@/test/cssValue';
import { phValueId, phValues } from '@/test/placeholderValues';
// A trait pinning a hair color — the row the pin editor exists for.
const sedgeBorn = {
  id: 't1', name: 'Sedge-Born', modifiers: [],
  placeholderPins: [{ placeholderId: 'p1', value: 'copper' }],
} as unknown as Trait;

// A lower-listed rival pinning the same placeholder, so the conflict note has something to say.
const marshWed = {
  id: 't2', name: 'Marsh-Wed', modifiers: [],
  placeholderPins: [{ placeholderId: 'p1', value: 'sable' }],
} as unknown as Trait;

// Through the real codec, never a hand-written token: a test that spells the wire format itself keeps
// passing after that format moves.
const chip = (id: string) => encodePlaceholderToken({ id, mode: 'world', placementId: `v-${id}` });

// Hair Color is the flat placeholder the pin row was built for; Molly is the structured one — a Wildcard
// whose two values are each a whole other placeholder, which is what a pin has to be able to name. The
// variants are Objects, so what each one joins to is a soup and its name is the thing an author picks by.
const WORLD: Placeholder[] = [
  { id: 'p1', name: 'Hair Color', values: phValues(['ash', 'copper']) },
  { id: 'molly', name: 'Molly', values: phValues([chip('iswhite'), chip('isasian'), `freckled ${chip('isasian')}`]) },
  { id: 'iswhite', name: 'isWhite', roll: false, values: phValues(['fair skin', 'ash hair']) },
  { id: 'isasian', name: 'isAsian', roll: false, values: phValues(['tan skin', 'black hair']) },
];

const store: { trait: Trait; rival: Trait; locations: GameLocation[]; writes: Trait[]; rerender: () => void } =
  { trait: sedgeBorn, rival: marshWed, locations: [], writes: [], rerender: () => {} };

vi.mock('@/contexts/GameDataContext', () => {
  const world = () => ({
    stats: [],
    traits: [store.trait, store.rival],
    traitGroups: [],
    entities: [],
    locations: store.locations,
    placeholders: WORLD,
    effects: [], effectGroups: [],
    bodies: [{ id: 'humanoid', name: 'Humanoid', entries: [] }, { id: 'wolf', name: 'Wolf', entries: [] }],
    updateTrait: (next: Trait) => {
      store.writes.push(next);
      store.trait = next;
      store.rerender();
    },
  });
  // Both readers of the one context, as the real module has.
  return { useGameData: world, useGameDataOptional: world };
});
vi.mock('@/contexts/authoredWorldStore', () => import('@/test/authoredWorldMock'));
// The chip fields are Lexical editors this test has no use for; the pin row is what is under test.
vi.mock('@/components/prompt/PlaceholderField', () => ({
  default: (props: { label: string; value: string }) => <input readOnly aria-label={props.label} value={props.value} />,
  PlaceholderNameField: (props: { value: string }) => <input readOnly value={props.value} />,
}));

const onOpenTrait = vi.fn();

/**
 * Renders the manager against the live store, re-rendering whenever it writes.
 *
 * The pins live on the panel's own Pins tab, and the editor is what holds the chosen tab in production, so
 * the harness stands in for it and opens on Pins. That is the tab under test here; the tabs themselves are
 * covered against the real editor in `WorldEditor.traitPanel.test.tsx`.
 */
const Harness = ({ initialTab }: { initialTab: TraitPanelTab }) => {
  const [, setTick] = useState(0);
  const [tab, setTab] = useState<TraitPanelTab>(initialTab);
  store.rerender = () => setTick((n) => n + 1);
  return <TraitManager trait={store.trait} onOpenTrait={onOpenTrait} tab={tab} onTabChange={setTab} />;
};

const renderManager = (initialTab: TraitPanelTab = 'pins') => render(
  <EditorModeContext.Provider value={{ mode: 'advanced', advanced: true, setMode: () => {} }}>
    <Harness initialTab={initialTab} />
  </EditorModeContext.Provider>,
);

const pinField = () => screen.getByRole('textbox', { name: 'Pinned Value' }) as HTMLInputElement;
const lastPins = () => store.writes[store.writes.length - 1].placeholderPins;

beforeEach(() => {
  store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'p1', value: 'copper' }] };
  store.rival = marshWed;
  store.locations = [];
  store.writes = [];
  onOpenTrait.mockClear();
});

describe('the Body row', () => {
  const bodyRows = () => store.trait.modifiers.filter((row) => row.kind === 'body');
  it('adds one blank row to the rows list, picks a Body from None and the world Bodies, and removes the row', async () => {
    const user = userEvent.setup();
    renderManager('stats');
    await user.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    await user.click(screen.getByRole('button', { name: 'Add Body' }));
    expect(bodyRows()).toEqual([{ id: expect.any(String), kind: 'body' }]);
    // One Body row per trait: the menu refuses a second.
    await user.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    expect(screen.getByRole('button', { name: /^Add Body/ })).toBeDisabled();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^Body:/ }));
    await user.click(screen.getByRole('combobox', { name: 'Body' }));
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['None', 'Humanoid', 'Wolf']);
    await user.click(screen.getByRole('option', { name: 'Wolf' }));
    expect(bodyRows()).toMatchObject([{ kind: 'body', pick: { kind: 'body', id: 'wolf' } }]);
    await user.click(screen.getByRole('combobox', { name: 'Body' }));
    await user.click(screen.getByRole('option', { name: 'None' }));
    expect(bodyRows()).toMatchObject([{ kind: 'body', pick: { kind: 'none' } }]);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Remove Body' }));
    expect(bodyRows()).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    expect(screen.getByRole('button', { name: 'Add Body' })).toBeEnabled();
  });
});

const group = (name: string) => screen.getByRole('radiogroup', { name });
const choice = (groupName: string, label: string) => within(group(groupName)).getByRole('radio', { name: label });
const lastWrite = () => store.writes[store.writes.length - 1];

describe('the availability rule', () => {
  it('sizes the two-option rows to the three-option row, so every segment is as wide', () => {
    renderManager('availability');
    expect(group('Mode').style.width).toBe('');
    expect(group('Starts').style.width).toBe(cssValue('width', `${(2 / 3) * 100}%`));
    expect(group('In Game').style.width).toBe(cssValue('width', `${(2 / 3) * 100}%`));
  });

  it('reads as Mode, Starts and In Game rows, each bound to its stored field', async () => {
    const user = userEvent.setup();
    renderManager('availability');
    expect(within(group('Mode')).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Optional', 'Automatic', 'Hidden']);
    expect(within(group('Starts')).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Off', 'On']);
    expect(within(group('In Game')).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Fixed', 'Toggleable']);
    expect(choice('Mode', 'Optional')).toBeChecked();
    expect(choice('Starts', 'Off')).toBeChecked();
    expect(choice('In Game', 'Fixed')).toBeChecked();

    await user.click(choice('Starts', 'On'));
    expect(lastWrite().isDefault).toBe(true);
    await user.click(choice('In Game', 'Toggleable'));
    expect(lastWrite().playerToggle).toBe(true);
    expect(choice('Starts', 'On')).toBeChecked();
    await user.click(choice('Starts', 'Off'));
    expect(lastWrite().isDefault).toBe(false);
  });

  it('writes Automatic as the stored always-on mode, and Optional clears it', async () => {
    const user = userEvent.setup();
    renderManager('availability');
    await user.click(choice('Mode', 'Automatic'));
    expect(lastWrite().mode).toBe('alwaysOn');
    expect(choice('Mode', 'Automatic')).toBeChecked();
    await user.click(choice('Mode', 'Optional'));
    expect(lastWrite().mode).toBeUndefined();
    expect(screen.queryByText(/Always On/)).toBeNull();
  });

  it('writes Hidden and selects it', async () => {
    const user = userEvent.setup();
    renderManager('availability');
    await user.click(choice('Mode', 'Hidden'));
    expect(lastWrite().mode).toBe('hidden');
    expect(choice('Mode', 'Hidden')).toBeChecked();
  });

  it('disables Starts and In Game under Automatic and Hidden without adding or removing a row', async () => {
    const user = userEvent.setup();
    store.trait = { ...sedgeBorn, isDefault: true, playerToggle: true } as Trait;
    renderManager('availability');
    const rows = () => screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'));
    const before = rows();
    for (const mode of ['Automatic', 'Hidden']) {
      await user.click(choice('Mode', mode));
      for (const field of ['Starts', 'In Game']) {
        for (const radio of within(group(field)).getAllByRole('radio')) expect(radio).toBeDisabled();
      }
      expect(rows()).toEqual(before);
      // The stored values ride along unchanged.
      expect(choice('Starts', 'On')).toBeChecked();
      expect(choice('In Game', 'Toggleable')).toBeChecked();
    }
    await user.click(choice('Mode', 'Optional'));
    for (const radio of [...within(group('Starts')).getAllByRole('radio'), ...within(group('In Game')).getAllByRole('radio')]) {
      expect(radio).toBeEnabled();
    }
  });

  it('states what each Mode means, and Starts and In Game leave the line', async () => {
    const user = userEvent.setup();
    renderManager('availability');
    // The three lines stack in one cell; all but the chosen Mode's are invisible.
    const lines = [
      'The player chooses this trait',
      "On while it meets its requirements. The player can't switch it.",
      'On while it meets its requirements. Only the AI sees it.',
    ];
    const shown = () => lines.filter((line) => !screen.getByText(line).classList.contains('invisible'));
    expect(shown()).toEqual([lines[0]]);
    await user.click(choice('Starts', 'On'));
    expect(shown()).toEqual([lines[0]]);
    await user.click(choice('In Game', 'Toggleable'));
    expect(shown()).toEqual([lines[0]]);

    await user.click(choice('Mode', 'Automatic'));
    expect(shown()).toEqual([lines[1]]);
    await user.click(choice('Mode', 'Hidden'));
    expect(shown()).toEqual([lines[2]]);
  });
});

describe('the conflict note', () => {
  it('names the winner and navigates to a clicked rival', async () => {
    renderManager();
    // Sedge-Born sits above Marsh-Wed, so Marsh-Wed wins — named as the winner, and clickable.
    expect(screen.getByText(/The lowest in the trait list wins/)).toBeInTheDocument();
    // Named twice — once in the rival list, once as the winner — and both navigate.
    const links = screen.getAllByRole('button', { name: 'Marsh-Wed' });
    expect(links).toHaveLength(2);
    await userEvent.click(links[0]);
    expect(onOpenTrait).toHaveBeenCalledWith('t2');
  });

  it('names a location pinning the same placeholder ahead of the rival trait, and says it outranks both', () => {
    store.locations = [{ id: 'fen', name: 'The Fen', placeholderPins: [{ placeholderId: 'p1', value: 'ash' }] } as GameLocation];
    renderManager();
    const note = screen.getByText(/Also pinned by/);
    expect(note.textContent).toBe(
      'Also pinned by the location The Fen, the trait Marsh-Wed. A stat band outranks a location, a location a trait, and a trait a value pin: the location The Fen.',
    );
  });

  it('shows a rival’s name by its chip, never as the token behind it', () => {
    store.rival = { ...marshWed, name: `${chip('p1')} Kin` };
    renderManager();
    const note = screen.getByText(/The lowest in the trait list wins/);
    expect(note.textContent).not.toContain('{{ph:');
    // The pill reads as the placement's name, the way every read-only row does.
    expect(note.textContent).toContain('Hair Color Kin');
  });
});

describe('the placeholder pin row', () => {
  it('suggests the pinned placeholder’s own values, in the shared autocomplete', async () => {
    renderManager();
    expect(pinField().value).toBe('copper');
    // A committed on-list value opens the full list so a different value is one click away.
    await userEvent.click(pinField());
    expect(screen.getByRole('button', { name: 'ash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'copper' })).toBeInTheDocument();
  });

  it('writes a picked suggestion through, naming the value it picked by id', async () => {
    renderManager();
    await userEvent.click(pinField());
    await userEvent.click(screen.getByRole('button', { name: 'ash' }));
    // The id is what the pin follows, so re-spelling “ash” later moves the pin with it.
    expect(lastPins()).toEqual([{ placeholderId: 'p1', value: 'ash', valueId: phValueId('ash') }]);
  });

  it('writes free text through unchanged, since a pin may name a value the list doesn’t carry', async () => {
    renderManager();
    await userEvent.clear(pinField());
    await userEvent.type(pinField(), 'teal');
    expect(pinField().value).toBe('teal');
    // No value spells it, so the pin stays the free text it is — no id to follow.
    expect(lastPins()).toEqual([{ placeholderId: 'p1', value: 'teal' }]);
  });

  it('accepts the top suggestion on Tab', async () => {
    renderManager();
    await userEvent.clear(pinField());
    await userEvent.type(pinField(), 'as');
    await userEvent.tab();
    expect(lastPins()).toEqual([{ placeholderId: 'p1', value: 'ash', valueId: phValueId('ash') }]);
  });

  it('offers a value that is one whole chip by the part it names, never as the token behind it', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: '' }] };
    renderManager();
    await userEvent.click(pinField());
    expect(screen.getByRole('button', { name: 'isWhite' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'isAsian' })).toBeInTheDocument();
    // What the variant joins to is a soup of its parts; its name is what an author pins by.
    expect(screen.queryByRole('button', { name: 'tan skin, black hair' })).toBeNull();
  });

  it('offers a chip inside longer text as what it will read as, since that value is prose', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: '' }] };
    renderManager();
    await userEvent.click(pinField());
    expect(screen.getByRole('button', { name: 'freckled tan skin, black hair' })).toBeInTheDocument();
  });

  it('pins the variant itself when one is picked, not the name it reads as', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: '' }] };
    renderManager();
    await userEvent.click(pinField());
    await userEvent.click(screen.getByRole('button', { name: 'isAsian' }));
    // The stored value is the chip — which is what resolution follows into isAsian.
    expect(lastPins()).toEqual([{
      placeholderId: 'molly', value: chip('isasian'), valueId: phValueId(chip('isasian')),
    }]);
  });

  it('shows a pinned variant as a pill, leaving the field empty rather than full of token', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: chip('isasian') }] };
    renderManager();
    expect(pinField().value).toBe('');
    expect(screen.getByText('isAsian')).toBeInTheDocument();
    // Clearing the pill empties the pin without dropping its row, so a different value is one pick away.
    await userEvent.click(screen.getByRole('button', { name: 'Remove isAsian' }));
    expect(lastPins()).toEqual([{ placeholderId: 'molly', value: '' }]);
  });

  it('leaves a pinned variant alone when Tab moves on, since nothing was typed', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: chip('isasian') }] };
    renderManager();
    // Focus opens the whole list with its first row highlighted; Tab past it must deposit nothing.
    await userEvent.click(pinField());
    await userEvent.tab();
    expect(store.writes).toEqual([]);
  });

  it('replaces a pinned variant with free text on the first keystroke', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: 'molly', value: chip('isasian') }] };
    renderManager();
    await userEvent.type(pinField(), 'teal');
    expect(lastPins()).toEqual([{ placeholderId: 'molly', value: 'teal' }]);
    expect(screen.queryByText('isAsian')).toBeNull();
  });

  it('offers nothing where the pin names no placeholder yet, and still takes text', async () => {
    store.trait = { ...sedgeBorn, placeholderPins: [{ placeholderId: '', value: '' }] };
    renderManager();
    await userEvent.type(pinField(), 'teal');
    expect(screen.queryByRole('button', { name: 'ash' })).toBeNull();
    expect(lastPins()).toEqual([{ placeholderId: '', value: 'teal' }]);
  });
});
