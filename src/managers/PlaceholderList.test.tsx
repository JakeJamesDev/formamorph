import { describe, it, expect, vi, beforeEach } from 'vitest';
import { expectDividerRow } from '@/test/dividerRow';
import { useMemo, useState } from 'react';
import { act, render, screen, fireEvent, within } from '@testing-library/react';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { PlaceholderStoreProvider, placeholderStore } from '@/contexts/PlaceholderStoreContext';
import { phValues } from '@/test/placeholderValues';
import type { Dictionary, Entity, Placeholder, PlaceholderGroup } from '@/types';
import type { PlaceholderSlices } from '@/lib/placeholderHomes';
import PlaceholderList from './PlaceholderList';
import type { SortableTreeAdapter } from './SortableTree';
import { placeholderRows, type PlaceholderTreeRow } from '@/lib/placeholderTree';

// The real tree, with the adapter it hands the scaffold tapped. dnd-kit's pointer path needs layout jsdom
// does not have, so a drag is played by calling that seam directly — the tree still renders, so everything
// else here is the component's own output.
let adapter: SortableTreeAdapter<PlaceholderTreeRow> | null = null;
vi.mock('./SortableTree', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./SortableTree')>();
  return {
    ...actual,
    SortableTree: (props: Parameters<typeof actual.SortableTree<PlaceholderTreeRow>>[0]) => {
      adapter = props.adapter;
      return <actual.SortableTree {...props} />;
    },
  };
});

// Through the real codec, never a hand-written token: a test that spells the wire format itself keeps
// passing after that format moves.
const chip = (id: string, at = '1') => encodePlaceholderToken({ id, mode: 'world', placementId: `v-${id}-${at}` });

const P = (id: string, name: string, values: string[] = [], ownerId?: string): Placeholder => ({
  id, name, values: phValues(values), ...(ownerId ? { ownerId } : {}),
});

/** Molly owns two variants; both hold the one shared Hair, which stays at the top level. */
const WORLD: Placeholder[] = [
  P('molly', 'Molly', [chip('northern'), chip('southern')]),
  P('northern', 'Northern', [chip('hair')], 'molly'),
  P('southern', 'Southern', [chip('hair')], 'molly'),
  P('hair', 'Hair', ['brown', 'black']),
  P('town', 'Town', ['Sedge Landing', 'Milbrook']),
];

let stored: Placeholder[] = [];
const select = vi.fn();

/** The list as the editor mounts it: a real store, so what a gesture writes is readable afterwards. */
function Harness({ initial, selectedId = null }: { initial: Placeholder[]; selectedId?: string | null }) {
  const [placeholders, setPlaceholders] = useState(initial);
  stored = placeholders;
  const store = useMemo(
    () => ({ ...placeholderStore(placeholders, setPlaceholders), placedIds: () => new Set<string>() }),
    [placeholders],
  );
  return (
    <PlaceholderStoreProvider value={store}>
      <PlaceholderList selectedId={selectedId} onSelect={select} />
    </PlaceholderStoreProvider>
  );
}

/** The rendered rows in list order, anchored on the duplicate action every row carries — the delete action
 *  is named for what that row's X actually does, so it is not the stable anchor. */
const rows = () => screen.getAllByRole('button', { name: 'Duplicate' }).map((b) => b.parentElement as HTMLElement);
/** A row's name — the truncating label slot `EditorRow` gives every list in the editor. */
const rowNames = () => rows().map((r) => r.querySelector(':scope > span.truncate')?.textContent);
const row = (name: string) => rows()[rowNames().indexOf(name)];
/** Nesting as the row draws it: `EditorRow` turns depth into left padding. */
const indent = (r: HTMLElement) => r.style.paddingLeft;

beforeEach(() => {
  adapter = null;
  select.mockClear();
});

/**
 * The placeholder list is a tree now. The wiring under test is what the component adds over the pure
 * module: the rows it draws, the icon on a shared one, the count on an original, and the two gestures that
 * write — promote, and a delete that says what it is about to take.
 */
describe('PlaceholderList — the tree', () => {
  it('lists no Built-in, even where values hold one', () => {
    render(<Harness initial={[P('greet', 'Greeting', ['Hi {{user}}', 'I am {{char}}'])]} />);
    expect(rowNames()).toEqual(['Greeting']);
  });

  it('draws every nested row under its parent placeholder, indented', () => {
    render(<Harness initial={WORLD} />);
    expect(rowNames()).toEqual(['Molly', 'Northern', 'Hair', 'Southern', 'Hair', 'Hair', 'Town']);
    expect(indent(row('Molly'))).toBe('');
    expect(indent(rows()[1])).toBe('32px');
    expect(indent(rows()[2])).toBe('56px');
  });

  it('offers a shared row a way to its original, and an owned row none', () => {
    render(<Harness initial={WORLD} />);
    // Both variants reference the one Hair, so both rows point at it; Northern belongs to Molly and does not.
    expect(screen.getAllByRole('button', { name: 'Open Hair' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Open Northern' })).not.toBeInTheDocument();
  });

  it('opens the original when the shared icon is clicked', () => {
    render(<Harness initial={WORLD} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Open Hair' })[0]);
    expect(select).toHaveBeenCalledWith('hair');
  });

  // Selection speaks in row ids, so a duplicate has to name a row that exists — otherwise the copy lands in
  // the list with nothing open beside it.
  it('selects a row the tree actually draws after a duplicate', () => {
    render(<Harness initial={WORLD} />);
    const selectedRow = () => placeholderRows(stored).find((r) => r.id === select.mock.calls.at(-1)?.[0]);

    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Duplicate' })); // Northern, owned
    expect(selectedRow()?.placeholder.name).toBe('Northern (Copy)');

    select.mockClear();
    fireEvent.click(within(rows()[2]).getByRole('button', { name: 'Duplicate' })); // Hair, a shared row
    expect(selectedRow()?.placeholder.name).toBe('Hair (Copy)');
  });

  it('counts parent placeholders on the original only', () => {
    render(<Harness initial={WORLD} />);
    // Hair's top-level row is the last one; the two nested rows are the same placeholder elsewhere.
    expect(within(rows()[5]).getByText('Used by 2')).toBeInTheDocument();
    expect(within(rows()[2]).queryByText(/Used by/)).not.toBeInTheDocument();
    expect(within(row('Molly')).queryByText(/Used by/)).not.toBeInTheDocument();
  });

  it('offers promote on an owned row only', () => {
    render(<Harness initial={WORLD} />);
    expect(screen.getAllByRole('button', { name: 'Promote To Top Level' })).toHaveLength(2);
    expect(within(row('Molly')).queryByRole('button', { name: 'Promote To Top Level' })).not.toBeInTheDocument();
  });

  it('sends a promoted row back to the top level and leaves it in place as shared', () => {
    render(<Harness initial={WORLD} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Promote To Top Level' })[0]);
    expect(stored.find((p) => p.id === 'northern')?.ownerId).toBeUndefined();
    // The value that held it stays, so the row does not move — it only changes what it means.
    expect(rowNames()).toEqual(['Molly', 'Northern', 'Hair', 'Southern', 'Hair', 'Northern', 'Hair', 'Hair', 'Town']);
    expect(screen.getAllByRole('button', { name: 'Open Northern' })).toHaveLength(1);
  });

  it('asks before a delete that takes others with it, and names them', () => {
    render(<Harness initial={WORLD} />);
    fireEvent.click(within(row('Molly')).getByRole('button', { name: 'Delete' }));
    expect(screen.getByText('Delete Molly?')).toBeInTheDocument();
    expect(screen.getByText(/Northern, Southern/)).toBeInTheDocument();
    // Nothing goes until the author says so.
    expect(stored.map((p) => p.id)).toContain('molly');
  });

  it('takes what it owns once confirmed', () => {
    render(<Harness initial={WORLD} />);
    fireEvent.click(within(row('Molly')).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(stored.map((p) => p.name)).toEqual(['Hair', 'Town']);
  });

  it('deletes a placeholder that owns nothing without asking', () => {
    render(<Harness initial={WORLD} />);
    fireEvent.click(within(row('Town')).getByRole('button', { name: 'Delete' }));
    expect(screen.queryByText('Delete Town?')).not.toBeInTheDocument();
    expect(stored.map((p) => p.name)).not.toContain('Town');
  });

  it('unhooks a shared row rather than deleting the original everyone else uses', () => {
    render(<Harness initial={WORLD} />);
    // Row 2 is Northern's *reference* to Hair. Removing it must leave Hair standing for Southern, and must
    // not leave Southern holding a value pointing at nothing.
    expect(within(rows()[2]).getByRole('button', { name: 'Remove Reference' })).toBeInTheDocument();
    fireEvent.click(within(rows()[2]).getByRole('button', { name: 'Remove Reference' }));
    expect(stored.map((p) => p.name)).toEqual(['Molly', 'Northern', 'Southern', 'Hair', 'Town']);
    expect(rowNames()).toEqual(['Molly', 'Northern', 'Southern', 'Hair', 'Hair', 'Town']);
  });

  it('deletes the original from its own top-level row', () => {
    render(<Harness initial={WORLD} />);
    // The last Hair row is the original. That X is a delete, and the values pointing at it are left
    // dangling for the existing red-`?` treatment — a reference is never cascaded.
    fireEvent.click(within(rows()[5]).getByRole('button', { name: 'Delete' }));
    expect(stored.map((p) => p.name)).toEqual(['Molly', 'Northern', 'Southern', 'Town']);
    expect(stored.find((p) => p.id === 'northern')?.values).toHaveLength(1);
  });

  it('takes an owned row’s value with it, so the owner is not left pointing at nothing', () => {
    render(<Harness initial={WORLD} />);
    // Northern is Molly's own. Deleting it must not leave Molly holding a chip of something gone.
    fireEvent.click(within(rows()[1]).getByRole('button', { name: 'Delete' }));
    expect(stored.map((p) => p.name)).toEqual(['Molly', 'Southern', 'Hair', 'Town']);
    expect(stored.find((p) => p.id === 'molly')?.values).toHaveLength(1);
  });

  it('writes the drop the pure module resolved', () => {
    render(<Harness initial={WORLD} />);
    // Town onto Molly's first nested row, dragged one indent right — the gesture that nests it under Molly.
    act(() => adapter!.onDrop('town', 'molly/northern', 24, new Set()));
    expect(stored.find((p) => p.id === 'town')?.ownerId).toBe('molly');
  });

  it('says the tab is empty rather than drawing an empty tree', () => {
    render(<Harness initial={[]} />);
    expect(screen.queryByRole('button', { name: 'Duplicate' })).not.toBeInTheDocument();
    expect(screen.getByText(/placeholders/i)).toBeInTheDocument();
  });
});

/** The list over a whole world's lists, folders included, as the World Editor mounts it. */
let storedGroups: PlaceholderGroup[] = [];
function WorldHarness({ initial, groups, entities = [], dictionaries = [], copiesInUse, onRemove }: {
  initial: Placeholder[]; groups: PlaceholderGroup[]; entities?: Entity[]; dictionaries?: Dictionary[]; copiesInUse?: Map<string, Set<string>>;
  /** Takes the store's delete, which here reaches only the world list; the app routes it to the owner's. */
  onRemove?: (id: string) => void;
}) {
  const [lists, setLists] = useState<PlaceholderSlices>({ placeholders: initial, entities, items: [], dictionaries, placeholderGroups: groups });
  stored = lists.placeholders;
  storedGroups = lists.placeholderGroups ?? [];
  const store = useMemo(() => ({
    ...placeholderStore(lists.placeholders, (action) => setLists((prev) => ({
      ...prev, placeholders: typeof action === 'function' ? action(prev.placeholders) : action,
    }))),
    placedIds: () => new Set<string>(),
    lists,
    copiesInUse,
    ...(onRemove ? { removePlaceholder: onRemove } : {}),
    // A drop that moved nothing but folders hands the lists back with only the folders changed.
    setLists: (next: PlaceholderSlices) => setLists((prev) => ({ ...next, placeholderGroups: next.placeholderGroups ?? prev.placeholderGroups })),
  }), [lists, copiesInUse, onRemove]);
  return (
    <PlaceholderStoreProvider value={store}>
      <PlaceholderList selectedId={null} onSelect={select} />
    </PlaceholderStoreProvider>
  );
}

describe('PlaceholderList — folders over the shared list', () => {
  const GROUPS: PlaceholderGroup[] = [{ id: 'body', name: 'Body', parentId: null }];
  const GROUPED: Placeholder[] = [{ ...P('hair', 'Hair', ['brown']), groupId: 'body' }, P('town', 'Town', ['Sedge'])];

  it('draws a folder row above the loose rows, with its placeholders beneath it', () => {
    render(<WorldHarness initial={GROUPED} groups={GROUPS} />);
    // A folder offers no duplicate, so it is found by the collapse it does offer.
    const folder = screen.getByRole('button', { name: 'Collapse group' }).closest('[style]') as HTMLElement;
    expect(folder.textContent).toContain('Body');
    expect(rowNames()).toEqual(['Hair', 'Town']);
    expect(indent(row('Hair'))).not.toBe(indent(row('Town')));
  });

  it('draws a folder as an organizing row, and the Blueprints group as a purpose row', () => {
    const groups: PlaceholderGroup[] = [
      { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' },
      { id: 'classes', name: 'Classes', parentId: 'bp' },
      ...GROUPS,
    ];
    render(<WorldHarness initial={GROUPED} groups={groups} />);
    const groupRow = (name: string) => screen.getByText(name).closest<HTMLElement>('div.cursor-pointer')!;
    expect(groupRow('Body')).toHaveClass('text-muted-foreground');
    expect(groupRow('Body').textContent).toBe('Body1');
    expect(within(groupRow('Body')).queryByRole('button', { name: /Duplicate|Delete/ })).toBeNull();
    // A folder inside Blueprints only organizes.
    expect(groupRow('Classes')).toHaveClass('text-muted-foreground');
    expect(groupRow('Blueprints')).not.toHaveClass('text-muted-foreground');
    expect(groupRow('Blueprints').textContent).toBe('Blueprints');
  });

  it('shows no indent projection for a landing the drop would refuse', () => {
    const groups: PlaceholderGroup[] = [...GROUPS, { id: 'gear', name: 'Gear', parentId: null }];
    render(<WorldHarness initial={GROUPED} groups={groups} />);
    const visible = adapter!.getVisible(new Set());
    // Gear over Town, one indent in: under a row, which a folder cannot land in.
    expect(adapter!.projectDepth(visible, 'gear', 'town', 24)).toBeNull();
    // Gear over Body at the same depth: a legal reorder, so the indicator stays.
    expect(adapter!.projectDepth(visible, 'gear', 'body', 0)).toBe(0);
  });

  it('writes the folder move the pure module resolved', () => {
    const groups: PlaceholderGroup[] = [...GROUPS, { id: 'gear', name: 'Gear', parentId: null }];
    render(<WorldHarness initial={GROUPED} groups={groups} />);
    // Gear dragged onto Body at the same depth: it takes Body's place at the front.
    act(() => adapter!.onDrop('gear', 'body', 0, new Set()));
    expect(storedGroups.map((g) => [g.id, g.order])).toEqual([['body', 1], ['gear', 0]]);
    expect(stored).toBe(GROUPED);
  });
});

describe('PlaceholderList — owner rows', () => {
  const wick: Entity = { id: 'wick', name: 'Odd Wick', placeholders: [P('scar', 'Scar', ['jagged'])] };
  const lore = { id: 'lore', name: 'Fen Lore', placeholders: [P('reed', 'Reed', ['tall'])] } as unknown as Dictionary;

  it.each([
    ['entity', 'Odd Wick', 'user', 'wick'],
    ['dictionary', 'Fen Lore', 'book-open', 'lore'],
  ])('draws the %s owner as a divider row with its icon and no meta, and a click opens it', (_kind, name, icon, id) => {
    render(<WorldHarness initial={[]} groups={[]} entities={[wick]} dictionaries={[lore]} />);
    const owner = screen.getByText(name).closest<HTMLElement>('div.cursor-pointer')!;
    expectDividerRow(owner, name, icon);
    expect(owner.textContent).toBe(name);
    fireEvent.click(owner);
    expect(select).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(id));
  });
});

describe('PlaceholderList — blueprint copies', () => {
  const GROUPS: PlaceholderGroup[] = [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }];
  const BLUEPRINTS: Placeholder[] = [
    { ...P('garb', 'Class Garb', ['tabard']), groupId: 'bp' },
    { ...P('heritage', 'Heritage', ['mountain']), groupId: 'bp' },
  ];
  const tabard = BLUEPRINTS[0].values[0].id;
  const albus: Entity = {
    id: 'albus', name: 'Albus',
    placeholders: [
      { id: 'albus-garb', name: 'Class Garb', values: [], blueprintId: 'garb', valueOverrides: { [tabard]: { text: { value: 'plate', blueprint: 'tabard' } } } },
      { id: 'albus-heritage', name: 'Heritage', values: [], blueprintId: 'heritage' },
    ],
  };
  const copyRow = (name: string) => screen.getByText(name).closest('.cursor-pointer') as HTMLElement;

  it('marks a copy with a glyph that opens its blueprint', () => {
    render(<WorldHarness initial={BLUEPRINTS} groups={GROUPS} entities={[albus]} />);
    fireEvent.click(within(copyRow('Albus.Heritage')).getByRole('button', { name: 'Open Heritage' }));
    expect(select).toHaveBeenCalledWith('heritage');
  });

  it("keeps an untouched copy's delete unavailable, and an edited copy's live", () => {
    render(<WorldHarness initial={BLUEPRINTS} groups={GROUPS} entities={[albus]} />);
    const untouched = within(copyRow('Albus.Heritage')).getByRole('button', { name: 'Delete' });
    expect(untouched.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(untouched);
    expect(screen.getByText('Albus.Heritage')).toBeInTheDocument();
    expect(within(copyRow('Albus.Class Garb')).getByRole('button', { name: 'Delete' }).getAttribute('aria-disabled')).toBeNull();
  });

  it('refuses to delete an edited copy a trait still uses, and deletes one nothing uses', () => {
    const onRemove = vi.fn();
    const inUse = new Map([['albus', new Set(['garb', 'heritage'])]]);
    const { unmount } = render(<WorldHarness initial={BLUEPRINTS} groups={GROUPS} entities={[albus]} copiesInUse={inUse} onRemove={onRemove} />);
    const edited = within(copyRow('Albus.Class Garb')).getByRole('button', { name: 'Delete' });
    expect(edited.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(edited);
    expect(onRemove).not.toHaveBeenCalled();
    unmount();

    render(<WorldHarness initial={BLUEPRINTS} groups={GROUPS} entities={[albus]} copiesInUse={new Map([['albus', new Set(['heritage'])]])} onRemove={onRemove} />);
    const unused = within(copyRow('Albus.Class Garb')).getByRole('button', { name: 'Delete' });
    expect(unused.getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(unused);
    expect(onRemove).toHaveBeenCalledWith('albus-garb');
  });

  it('dots an edited copy only', () => {
    render(<WorldHarness initial={BLUEPRINTS} groups={GROUPS} entities={[albus]} />);
    expect(within(copyRow('Albus.Class Garb')).queryByLabelText('Modified for this entity')).not.toBeNull();
    expect(within(copyRow('Albus.Heritage')).queryByLabelText('Modified for this entity')).toBeNull();
  });
});
