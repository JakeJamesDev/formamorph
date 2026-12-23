import { useState, type ComponentProps } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EnterWorldWorkspace from './EnterWorldWorkspace';
import type { DictionarySelectionItem } from '@/lib/dictionarySelection';
import {
  emptyEntryDraft, entryDefaults, entryGateInput, withLocationPick, withPersonaPick, withSettledTraits,
  type EntryDraft, type EntryTraitWorld,
} from '@/lib/entryDraft';
import { entryWorldOf } from '@/test/setupWorld';
import { gateStates, gateTreeOf, settle, switchTrait, type SettleResult } from '@/lib/traitGates';
import { scoped } from '@/lib/scope';
import { cascadeOffInput } from '@/lib/traitRuntime';
import type { TraitCascade } from '@/components/game/SetupTraitList';
import { offeredStartLocations, personaStartLocation, withoutPersona } from '@/lib/personaPick';
import { optionRows } from '@/test/traitRows';
import type { Entity, EntityMetadata, GameLocation, Item, PersonaRef, Placement, Stat, Trait, WorldOption } from '@/types';

const identity = (text: string) => text;
const traitIdentity = (_trait: Trait, text: string) => text;

const mockPhoneViewport = () => {
  vi.stubGlobal('innerWidth', 390);
  vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
    matches: query === '(max-width: 767px)',
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
};

const mockContainerWidths = (dialogWidth: number, libraryWidth: number) => {
  const callbacks = new Set<ResizeObserverCallback>();
  let widths = { dialog: dialogWidth, library: libraryWidth };

  class StubResizeObserver {
    constructor(private readonly callback: ResizeObserverCallback) {
      callbacks.add(callback);
    }

    observe() {}
    unobserve() {}
    disconnect() { callbacks.delete(this.callback); }
  }

  vi.stubGlobal('ResizeObserver', StubResizeObserver);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function measuredWidth(this: HTMLElement) {
    if (this.dataset.enterWorldContainer === 'dialog') return widths.dialog;
    if (this.dataset.enterWorldContainer === 'library') return widths.library;
    return 0;
  });

  return {
    resize(dialog: number, library: number) {
      widths = { dialog, library };
      act(() => callbacks.forEach((callback) => callback([], {} as ResizeObserver)));
    },
  };
};

const mockAnimationFrames = () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextId = 1;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    const id = nextId++;
    callbacks.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => callbacks.delete(id));

  return {
    step() {
      const current = [...callbacks.values()];
      callbacks.clear();
      act(() => current.forEach((callback) => callback(performance.now())));
    },
    get pending() { return callbacks.size; },
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const groups = [
  { id: 'origin', name: 'Origin', parentId: null, order: 0, playerDescription: 'Where you came from.' },
  { id: 'culture', name: 'Culture', parentId: 'origin', order: 0, playerDescription: 'What **shaped** you.', maxPicks: 1 },
  { id: 'calling', name: 'Calling', parentId: 'culture', order: 0 },
  { id: 'discipline', name: 'Discipline', parentId: 'calling', order: 0 },
  { id: 'practice', name: 'Practice', parentId: 'discipline', order: 0 },
  { id: 'empty', name: 'Empty branch', parentId: null, order: 1 },
];

const traits: Trait[] = [
  { id: 'local', name: 'Local', groupId: 'culture', order: 0, isDefault: true, modifiers: [] },
  { id: 'outsider', name: 'Outsider', groupId: 'culture', order: 1, modifiers: [] },
  { id: 'artisan', name: 'Artisan', groupId: 'practice', order: 0, modifiers: [] },
];

const libraryEntities: EntityMetadata[] = [
  { id: 'portrait', name: 'Mara Vale', description: 'A practiced guide.', image: 'data:image/png;base64,portrait' },
  { id: 'fallback', name: 'Quiet Cartographer', description: 'Maps forgotten roads.' },
];

const dictionaryItems: DictionarySelectionItem[] = [
  {
    key: 'world:shared', source: 'world', enabled: true, entryCount: 2,
    book: { id: 'shared', name: 'World Atlas', description: 'Authored routes.', thumbnail: 'data:image/png;base64,world', entries: [] },
  },
  {
    key: 'library:shared', source: 'library', enabled: false, entryCount: 3,
    book: { id: 'shared', name: 'Traveler Notes', description: 'Collected rumors.', entries: [] },
  },
];

function Harness({ initialDictionaryItems = dictionaryItems, ...props }: Partial<ComponentProps<typeof EnterWorldWorkspace>> & {
  initialDictionaryItems?: DictionarySelectionItem[];
} = {}) {
  const [selectedTraits, setSelectedTraits] = useState(['local']);
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(null);
  const [selectedEntityIds, setSelectedEntityIds] = useState(new Set<string>());
  const [selectedDictionaries, setSelectedDictionaries] = useState(initialDictionaryItems);
  const [categoryIndex, setCategoryIndex] = useState(0);
  return (
    <EnterWorldWorkspace
      worldName="Entry World"
      traits={traits}
      traitGroups={groups}
      stats={[]}
      locations={[]}
      resolveText={identity}
      resolveTraitText={traitIdentity}
      selectedTraits={scoped(selectedTraits)}
      selectedLocationId={selectedLocationId}
      libraryEntities={libraryEntities}
      selectedEntityIds={selectedEntityIds}
      dictionaryItems={selectedDictionaries}
      categoryIndex={categoryIndex}
      onCategoryChange={setCategoryIndex}
      onTraitSelect={(id) => setSelectedTraits((current) => current.includes(id)
        ? current.filter((traitId) => traitId !== id)
        : [...current, id])}
      onLocationChange={setSelectedLocationId}
      onEntityToggle={(id, selected) => setSelectedEntityIds((current) => {
        const next = new Set(current);
        if (selected) next.add(id); else next.delete(id);
        return next;
      })}
      onDictionaryItemsChange={setSelectedDictionaries}
      onIntroduction={vi.fn()}
      onCancel={vi.fn()}
      onContinue={vi.fn()}
      continueLabel="Start Game"
      {...props}
    />
  );
}

describe('EnterWorldWorkspace', () => {
  it('uses dialog and library container widths for all three responsive stages', async () => {
    const containers = mockContainerWidths(72 * 16, 44 * 16);
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.queryByRole('button', { name: /Categories/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByTestId('enter-world-library-layout')).toHaveAttribute('data-pane-mode', 'split');

    containers.resize(72 * 16 - 1, 44 * 16);
    expect(screen.getByRole('button', { name: /Categories/ })).toBeInTheDocument();
    expect(screen.getByTestId('enter-world-library-layout')).toHaveAttribute('data-pane-mode', 'split');

    containers.resize(72 * 16 - 1, 44 * 16 - 1);
    expect(screen.getByRole('button', { name: /Categories/ })).toBeInTheDocument();
    expect(screen.getByTestId('enter-world-library-layout')).toHaveAttribute('data-pane-mode', 'single');
    expect(screen.getByRole('region', { name: 'Library Additions List' })).not.toHaveAttribute('inert');
    expect(document.querySelector('section[aria-label="Addition Details"]')).toHaveAttribute('inert');
  });

  it('keeps phone categories collapsed and returns focus after choosing one', async () => {
    mockPhoneViewport();
    const user = userEvent.setup();
    render(<Harness />);

    const disclosure = screen.getByRole('button', { name: /Categories/ });
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure).toHaveTextContent('Culture');
    const panel = document.getElementById(disclosure.getAttribute('aria-controls')!);
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(panel).toHaveAttribute('inert');
    expect(screen.queryByRole('navigation', { name: 'World setup categories' })).not.toBeInTheDocument();

    await user.click(disclosure);
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toHaveAttribute('aria-hidden', 'false');
    expect(panel).not.toHaveAttribute('inert');
    const navigation = screen.getByRole('navigation', { name: 'World setup categories' });

    await user.click(within(navigation).getByRole('button', { name: /Practice/ }));
    expect(screen.getByRole('heading', { name: 'Practice' })).toBeInTheDocument();
    expect(disclosure).toHaveTextContent('Practice');
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    expect(panel).toHaveAttribute('aria-hidden', 'true');
    expect(panel).toHaveAttribute('inert');
    expect(disclosure).toHaveFocus();
  });

  it('keeps the phone Introduction action compact and explicitly named', () => {
    mockPhoneViewport();
    render(<Harness />);

    expect(screen.getByRole('button', { name: 'Read Introduction' })).toBeInTheDocument();
  });

  it('fills the current category with the primary color and hovers the others with the accent fill', () => {
    render(<Harness />);

    const navigation = screen.getByRole('navigation', { name: 'World setup categories' });
    const current = within(navigation).getByRole('button', { name: /^Culture/ });
    expect(current).toHaveClass('bg-primary', 'text-primary-foreground', 'font-medium');
    expect(current).not.toHaveClass('bg-muted', 'font-semibold', 'hover:bg-accent');
    // The pick count sits on the fill, so it takes the fill's text color.
    expect(within(current).getByLabelText('1 of 3 selected')).toHaveClass('text-primary-foreground');
    const other = within(navigation).getByRole('button', { name: /^Practice/ });
    expect(other).toHaveClass('hover:bg-accent', 'hover:text-foreground', 'text-muted-foreground');
    expect(other).not.toHaveClass('bg-primary');
  });

  it('opens the first meaningful category in an always-expanded authored hierarchy', () => {
    render(<Harness />);

    const navigation = screen.getByRole('navigation', { name: 'World setup categories' });
    expect(within(navigation).getByRole('button', { name: /^Origin/ })).toBeInTheDocument();
    const culture = within(navigation).getByRole('button', { name: /^Culture/ });
    expect(culture).toHaveAttribute('aria-current', 'page');
    expect(within(culture).getByLabelText('1 of 3 selected')).toHaveTextContent('1/3');
    expect(within(navigation).getByRole('button', { name: /^Calling/ })).toBeInTheDocument();
    expect(within(navigation).getByRole('button', { name: /^Discipline/ })).toBeInTheDocument();
    expect(within(navigation).getByRole('button', { name: /^Practice/ })).toBeInTheDocument();
    expect(within(navigation).queryByText('Empty branch')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('General')).not.toBeInTheDocument();
    expect(within(navigation).queryByText(/Selected|Folder/)).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Culture' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Culture choices' })).toBeInTheDocument();
    expect(screen.getByText('Local')).toBeInTheDocument();
    expect(screen.getByText('Outsider')).toBeInTheDocument();
    expect(screen.getAllByText('Where you came from.')).toHaveLength(2);
    // The group description renders as markdown: the emphasized word becomes an element, not literal asterisks.
    const shaped = screen.getByText('shaped', { selector: '[data-streamdown="strong"]' });
    expect(shaped.closest('main')).not.toBeNull();
    expect(within(screen.getByRole('main')).queryByText(/\*\*shaped\*\*/)).not.toBeInTheDocument();

    fireEvent.click(within(navigation).getByRole('button', { name: /^Practice/ }));
    expect(screen.getByRole('heading', { name: 'Practice' })).toBeInTheDocument();
    expect(screen.getByText('Artisan')).toBeInTheDocument();
  });

  it('activates exclusive radios and other checkboxes exactly once from the row or indicator', async () => {
    const user = userEvent.setup();
    const onTraitSelect = vi.fn();
    render(<Harness onTraitSelect={onTraitSelect} />);

    expect(fireEvent.click(screen.getByText('Local'))).toBe(true);
    expect(onTraitSelect).toHaveBeenLastCalledWith('local', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);

    onTraitSelect.mockClear();
    fireEvent.click(screen.getByRole('radio', { name: 'Local' }));
    expect(onTraitSelect).toHaveBeenLastCalledWith('local', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);

    onTraitSelect.mockClear();
    await user.click(screen.getByRole('radio', { name: 'Outsider' }));
    expect(onTraitSelect).toHaveBeenLastCalledWith('outsider', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Practice/ }));
    expect(screen.getByRole('checkbox', { name: 'Artisan' })).not.toBeChecked();
    onTraitSelect.mockClear();
    await user.click(screen.getByText('Artisan'));
    expect(onTraitSelect).toHaveBeenLastCalledWith('artisan', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);

    onTraitSelect.mockClear();
    await user.click(screen.getByRole('checkbox', { name: 'Artisan' }));
    expect(onTraitSelect).toHaveBeenLastCalledWith('artisan', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);
  });

  it('toggles a trait from the row frame itself, not only its indicator and text', async () => {
    const user = userEvent.setup();
    const onTraitSelect = vi.fn();
    render(<Harness onTraitSelect={onTraitSelect} />);

    // The frame is the indicator's parent: a click on its padding lands on it, not on a child.
    await user.click(screen.getByRole('radio', { name: 'Local' }).parentElement!);
    expect(onTraitSelect).toHaveBeenLastCalledWith('local', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Practice/ }));
    onTraitSelect.mockClear();
    await user.click(screen.getByRole('checkbox', { name: 'Artisan' }).parentElement!);
    expect(onTraitSelect).toHaveBeenLastCalledWith('artisan', null);
    expect(onTraitSelect).toHaveBeenCalledTimes(1);
  });

  it('keeps exclusive trait choices optional and changes them as one selection', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const local = screen.getByRole('radio', { name: 'Local' });
    const outsider = screen.getByRole('radio', { name: 'Outsider' });
    expect(local).toBeChecked();
    expect(outsider).not.toBeChecked();

    local.focus();
    await user.keyboard('[Space]');
    expect(local).not.toBeChecked();
    expect(outsider).not.toBeChecked();

    outsider.focus();
    await user.keyboard('[Space]');
    expect(local).not.toBeChecked();
    expect(outsider).toBeChecked();

    fireEvent.click(outsider);
    expect(outsider).not.toBeChecked();
  });

  it('uses Starting Location as the first category when a world has no traits', async () => {
    const user = userEvent.setup();
    const onLocationChange = vi.fn();
    render(
      <Harness
        traits={[]}
        traitGroups={[]}
        locations={[
          { id: 'harbor', name: 'Harbor', isStarting: true, playerDescription: 'A salty dock.' },
          { id: 'hill', name: 'Hill', isStarting: true },
        ]}
        onLocationChange={onLocationChange}
      />,
    );

    expect(screen.queryByText('General')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Starting Location' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
    expect(screen.getByText('A salty dock.')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Hill' }));
    expect(onLocationChange).toHaveBeenCalledOnce();
    expect(onLocationChange).toHaveBeenCalledWith('hill');
  });

  it('shows resolved trait descriptions and visible stat-effect previews', () => {
    render(
      <Harness
        traits={[
          {
            id: 'local', name: 'Local', groupId: 'culture', order: 0, modifiers: [{ id: 'r0', kind: 'stat', statId: 'favor', facet: 'value', amount: 5 }, { id: 'r1', kind: 'stat', statId: 'secret', facet: 'value', amount: -2 }],
            playerDescription: 'Known around TOKEN.',
          },
        ]}
        stats={[
          { id: 'favor', name: 'TOKEN Standing', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [] },
          { id: 'secret', name: 'Secret', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [], hidden: true },
        ]}
        resolveTraitText={(_trait, text) => text.replace('TOKEN', 'Sedge')}
      />,
    );

    expect(screen.getByText('Known around Sedge.')).toBeInTheDocument();
    expect(
      screen.getByText(
        (_, element) => element?.tagName === 'LI' && element.textContent === 'Sedge Standing +5',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Secret/)).not.toBeInTheDocument();
  });

  it('presents selectable entities and one source-labeled dictionary list with artwork fallbacks', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByRole('heading', { name: 'Entities' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dictionaries' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Mara Vale portrait' })).toBeInTheDocument();
    expect(screen.getByLabelText('Quiet Cartographer has no portrait')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'World Atlas cover' })).toBeInTheDocument();
    expect(screen.getByLabelText('Traveler Notes has no cover')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inspect Mara Vale' }));
    expect(screen.getByText('A practiced guide.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inspect Traveler Notes from Library' }));
    expect(screen.getByText('Collected rumors.')).toBeInTheDocument();

    const entity = screen.getByRole('checkbox', { name: 'Include Mara Vale' });
    const libraryBook = screen.getByRole('checkbox', { name: 'Enable Traveler Notes from Library' });
    expect(entity).not.toBeChecked();
    expect(libraryBook).not.toBeChecked();
    await user.click(entity);
    await user.click(libraryBook);
    expect(entity).toBeChecked();
    expect(libraryBook).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable World Atlas from World' })).toBeChecked();
  });

  it('filters presentation without clearing hidden selections', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Mara Vale' }));
    await user.click(screen.getByRole('checkbox', { name: 'Enable Traveler Notes from Library' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Library Additions' }), 'cartographer');

    expect(screen.getByText('Quiet Cartographer')).toBeInTheDocument();
    expect(screen.queryByText('Mara Vale')).not.toBeInTheDocument();
    expect(screen.queryByText('Traveler Notes')).not.toBeInTheDocument();

    await user.clear(screen.getByRole('searchbox', { name: 'Search Library Additions' }));
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Traveler Notes from Library' })).toBeChecked();
  });

  it('shows every addition again when the X clears the search, keeping hidden selections', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Mara Vale' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search Library Additions' }), 'cartographer');
    expect(screen.queryByText('Mara Vale')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear Search' }));

    expect(screen.getByRole('searchbox', { name: 'Search Library Additions' })).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).toBeChecked();
  });

  it('orders world and library dictionaries together without changing enablement', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const order = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(order).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('World Atlas'),
      expect.stringContaining('Traveler Notes'),
    ]);

    expect(within(order).queryByRole('button', { name: /^Move / })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inspect Traveler Notes from Library' }));
    await user.click(screen.getByRole('button', { name: 'Move Traveler Notes from Library Up' }));
    expect(within(order).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Traveler Notes'),
      expect.stringContaining('World Atlas'),
    ]);
    expect(screen.getByRole('checkbox', { name: 'Enable World Atlas from World' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Traveler Notes from Library' })).not.toBeChecked();

    const keyboardMove = screen.getByRole('button', { name: 'Move Traveler Notes from Library Down' });
    keyboardMove.focus();
    await user.keyboard('[Enter]');
    expect(within(order).getAllByRole('listitem')[0]).toHaveTextContent('World Atlas');
    await user.click(screen.getByRole('button', { name: 'Move Traveler Notes from Library Up' }));

    await user.type(screen.getByRole('searchbox', { name: 'Search Library Additions' }), 'Mara');
    await user.clear(screen.getByRole('searchbox', { name: 'Search Library Additions' }));
    const restoredOrder = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(restoredOrder).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Traveler Notes'),
      expect.stringContaining('World Atlas'),
    ]);
  });

  it('distinguishes ordering controls when world and library dictionary names match', async () => {
    const matchingNames: DictionarySelectionItem[] = [
      { ...dictionaryItems[0], book: { ...dictionaryItems[0].book, name: 'Shared Notes' } },
      { ...dictionaryItems[1], book: { ...dictionaryItems[1].book, name: 'Shared Notes' } },
    ];
    const user = userEvent.setup();
    render(<Harness dictionaryItems={matchingNames} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const order = screen.getByRole('list', { name: 'Dictionary Order' });
    await user.click(within(order).getByRole('button', { name: 'Inspect Shared Notes from World' }));
    expect(screen.getByRole('button', { name: 'Move Shared Notes from World Down' })).toBeEnabled();
    await user.click(within(order).getByRole('button', { name: 'Inspect Shared Notes from Library' }));
    expect(screen.getByRole('button', { name: 'Move Shared Notes from Library Up' })).toBeEnabled();
    expect(within(order).getByRole('button', { name: 'Drag Shared Notes from World' })).toBeInTheDocument();
    expect(within(order).getByRole('button', { name: 'Drag Shared Notes from Library' })).toBeInTheDocument();
  });

  it('marks the world row Linked and offers no library row for the same dictionary', async () => {
    const linkedCopy: DictionarySelectionItem[] = [{ ...dictionaryItems[0], linked: true }];
    const user = userEvent.setup();
    render(<Harness dictionaryItems={linkedCopy} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const order = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(order).getAllByRole('listitem')).toHaveLength(1);
    expect(within(order).getByText('Linked')).toBeInTheDocument();
    expect(within(order).queryByText('World')).toBeNull();
  });

  it('tells two library dictionaries of one name apart by their author and source lines', async () => {
    const sameName: DictionarySelectionItem[] = [
      {
        key: 'library:mine', source: 'library', enabled: false, entryCount: 1,
        authorLine: 'You', sourceLine: 'Your library',
        book: { id: 'mine', name: 'Sedge Lore', entries: [] },
      },
      {
        key: 'library:theirs', source: 'library', enabled: false, entryCount: 1,
        authorLine: 'Wren', sourceLine: 'Community Creations',
        book: { id: 'theirs', name: 'Sedge Lore', entries: [] },
      },
    ];
    const user = userEvent.setup();
    render(<Harness dictionaryItems={sameName} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const order = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(order).getByText('You · Your library')).toBeInTheDocument();
    expect(within(order).getByText('Wren · Community Creations')).toBeInTheDocument();
  });

  it('names the world under its own dictionaries and the account under a library character', async () => {
    const user = userEvent.setup();
    render(
      <Harness
        worldAuthor="Fen"
        libraryEntities={[{ id: 'portrait', name: 'Mara Vale', authorLine: 'Wren', sourceLine: 'Community Creations' }]}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const order = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(order).getByText('Fen · This world')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Entities' })).getByText('Wren · Community Creations'))
      .toBeInTheDocument();
  });

  it('drops the author half of the line when nobody is named', async () => {
    const user = userEvent.setup();
    render(<Harness dictionaryItems={[dictionaryItems[0]]} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(within(screen.getByRole('list', { name: 'Dictionary Order' })).getByText('This world'))
      .toBeInTheDocument();
  });

  it('keeps workspace actions outside scrolling content and updates ratios immediately', async () => {
    const user = userEvent.setup();
    const onIntroduction = vi.fn();
    const onCancel = vi.fn();
    const onContinue = vi.fn();
    render(
      <Harness
        onIntroduction={onIntroduction}
        onCancel={onCancel}
        onContinue={onContinue}
        continueLabel="Continue to Dictionaries"
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Enter Entry World' });
    const content = within(dialog).getByRole('main');
    const continueButton = within(dialog).getByRole('button', { name: 'Continue to Dictionaries' });
    expect(content).not.toContainElement(continueButton);

    await user.click(screen.getByRole('radio', { name: 'Local' }));
    expect(within(screen.getByRole('button', { name: /^Culture/ })).getByLabelText('0 of 3 selected')).toHaveTextContent('0/3');

    await user.click(within(dialog).getByRole('button', { name: 'Read Introduction' }));
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(continueButton);
    expect(onIntroduction).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onContinue).toHaveBeenCalledOnce();
  });
});

describe('subtree pages', () => {
  const nav = () => screen.getByRole('navigation', { name: 'World setup categories' });
  const main = () => screen.getByRole('main');
  const separators = () => within(main()).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent);

  it("opens a world parent group on its own traits, then each descendant group under a path separator", () => {
    render(<Harness />);
    expect(within(main()).getByRole('heading', { level: 2, name: 'Culture' })).toBeInTheDocument();
    expect(within(main()).getByText('Local')).toBeInTheDocument();
    expect(separators()).toEqual(['Calling / Discipline / Practice']);
    expect(within(main()).getByText('Artisan')).toBeInTheDocument();
  });

  it('opens a leaf group on only that group', () => {
    render(<Harness />);
    fireEvent.click(within(nav()).getByRole('button', { name: /^Practice/ }));
    expect(within(main()).getByRole('heading', { level: 2, name: 'Practice' })).toBeInTheDocument();
    expect(within(main()).getByText('Artisan')).toBeInTheDocument();
    expect(within(main()).queryByText('Local')).not.toBeInTheDocument();
    expect(separators()).toEqual([]);
  });

  it('opens a label-only group on its name and description, then its descendants, each with only its own description', () => {
    render(<Harness />);
    const origin = within(nav()).getByRole('button', { name: /^Origin/ });
    fireEvent.click(origin);
    expect(origin).toHaveAttribute('aria-current', 'page');
    expect(within(main()).getByRole('heading', { level: 2, name: 'Origin' })).toBeInTheDocument();
    expect(within(main()).getAllByText('Where you came from.')).toHaveLength(1);
    expect(within(main()).getByText('shaped', { selector: '[data-streamdown="strong"]' })).toBeInTheDocument();
    expect(separators()).toEqual(['Culture', 'Culture / Calling / Discipline / Practice']);
    expect(within(main()).getByText('Local')).toBeInTheDocument();
    expect(within(main()).getByText('Artisan')).toBeInTheDocument();
    expect(within(nav()).getByRole('button', { name: /^Practice/ })).toBeInTheDocument();
  });

  it("heads a nested label-only page with its whole group path's descriptions", () => {
    render(<Harness />);
    fireEvent.click(within(nav()).getByRole('button', { name: /^Calling/ }));
    expect(within(main()).getByRole('heading', { level: 2, name: 'Calling' })).toBeInTheDocument();
    expect(within(main()).getByText('Where you came from.')).toBeInTheDocument();
    expect(within(main()).getByText('shaped', { selector: '[data-streamdown="strong"]' })).toBeInTheDocument();
    expect(separators()).toEqual(['Discipline / Practice']);
  });

  it('names a label-only page on the phone category button', async () => {
    mockPhoneViewport();
    const user = userEvent.setup();
    render(<Harness />);
    const disclosure = screen.getByRole('button', { name: /Categories/ });
    await user.click(disclosure);
    await user.click(within(nav()).getByRole('button', { name: /^Origin/ }));
    expect(disclosure).toHaveTextContent('Origin');
  });

  it("opens an entity on its heading, then every one of its groups in authored order under paths below the entity", () => {
    const wolf: Entity = {
      id: 'wolf', name: 'Wolf', playerDescription: 'A grey wolf.',
      traitGroups: [
        { id: 'temper', name: 'Temper', parentId: null, order: 0 },
        { id: 'martial', name: 'Martial', parentId: null, order: 1, playerDescription: 'How it fights.' },
        { id: 'style', name: 'Weapon Style', parentId: 'martial', order: 0, playerDescription: 'Its weapon.' },
        { id: 'footwork', name: 'Footwork', parentId: 'martial', order: 1, playerDescription: 'How it moves.' },
      ],
      traits: [
        { id: 'calm', name: 'Calm', groupId: 'temper', modifiers: [] },
        { id: 'claws', name: 'Claws', groupId: 'style', modifiers: [] },
        { id: 'pounce', name: 'Pounce', groupId: 'footwork', modifiers: [] },
      ],
    };
    render(<Harness traitEntities={[wolf]} />);
    fireEvent.click(within(nav()).getByRole('button', { name: /^Wolf/ }));
    expect(within(main()).getByRole('heading', { level: 2, name: /^Wolf/ })).toBeInTheDocument();
    expect(within(main()).getByText('A grey wolf.')).toBeInTheDocument();
    expect(separators()).toEqual(['Temper', 'Martial / Weapon Style', 'Martial / Footwork']);
    expect(within(main()).getByText('Calm')).toBeInTheDocument();
    expect(within(main()).getByText('Claws')).toBeInTheDocument();
    expect(within(within(nav()).getByRole('button', { name: /^Wolf/ })).getByLabelText('0 of 3 selected')).toBeInTheDocument();
    // A label-only group's description shows once, on the first section under it, before that section's own.
    const sections = within(main()).getAllByRole('heading', { level: 3 }).map((h) => h.closest('section')!);
    expect(within(main()).getAllByText('How it fights.')).toHaveLength(1);
    expect(sections[1]).toHaveTextContent(/How it fights\..*Its weapon\./);
    expect(sections[2]).toHaveTextContent('How it moves.');
    expect(sections[2]).not.toHaveTextContent('How it fights.');
  });

  it("updates a section's hint, its parents' counts and markers, and Begin when a subtree page pick meets a minimum", async () => {
    const user = userEvent.setup();
    const counted = groups.map((g) => (g.id === 'practice' ? { ...g, minPicks: 1 } : g));
    render(<Harness traitGroups={counted} />);
    const row = (name: RegExp) => within(nav()).getByRole('button', { name });
    const begin = screen.getByRole('button', { name: 'Start Game' });
    expect(within(main()).getByText('Choose 1 more trait')).toBeInTheDocument();
    for (const name of [/^Origin/, /^Culture/, /^Practice/]) {
      expect(within(row(name)).getByRole('img', { name: 'Needs more picks' })).toBeInTheDocument();
    }
    expect(begin).toBeDisabled();

    await user.click(within(main()).getByRole('checkbox', { name: 'Artisan' }));
    expect(within(main()).queryByText('Choose 1 more trait')).not.toBeInTheDocument();
    expect(within(nav()).queryByRole('img', { name: 'Needs more picks' })).not.toBeInTheDocument();
    expect(within(row(/^Culture/)).getByLabelText('2 of 3 selected')).toBeInTheDocument();
    expect(within(row(/^Origin/)).getByLabelText('2 of 3 selected')).toBeInTheDocument();
    expect(begin).toBeEnabled();
  });

  it('shows the cascade notice once on a page of several sections', () => {
    render(<Harness traitCascade={{ off: ['Outsider'], because: { kind: 'name', name: 'Local' } }} onDismissTraitCascade={vi.fn()} />);
    fireEvent.click(within(nav()).getByRole('button', { name: /^Origin/ }));
    expect(within(main()).getAllByText(/Turned off/)).toHaveLength(1);
  });
});

describe('collapsible nav', () => {
  const nav = () => screen.getByRole('navigation', { name: 'World setup categories' });
  const main = () => screen.getByRole('main');
  const rowNames = () => within(nav()).getAllByRole('button')
    .filter((button) => !/^(Collapse|Expand) /.test(button.getAttribute('aria-label') ?? ''))
    .map((button) => button.textContent!.replace(/\d+\/\d+$/, ''));
  const row = (name: string) => within(nav()).getByRole('button', { name: new RegExp(`^${name}`) });
  const chevron = (name: RegExp) => within(nav()).getByRole('button', { name });

  it('gives parent rows a chevron and leaf rows an empty slot of the same width', () => {
    render(<Harness />);
    expect(chevron(/^Collapse Origin$/)).toHaveAttribute('aria-expanded', 'true');
    // Like every other expander, hover lights only the icon, never a fill behind it.
    expect(chevron(/^Collapse Origin$/)).toHaveClass('hover:text-foreground');
    expect(chevron(/^Collapse Origin$/).className).not.toMatch(/hover:bg-/);
    expect(within(nav()).queryByRole('button', { name: /Practice$/, expanded: true })).not.toBeInTheDocument();
    const leadOf = (name: string) => row(name).previousElementSibling!;
    expect(leadOf('Origin')).toHaveClass('w-6');
    expect(leadOf('Practice')).toHaveClass('w-6');
    expect(leadOf('Practice').tagName).toBe('SPAN');
  });

  it('folds and unfolds a row from its chevron without opening its page', () => {
    render(<Harness />);
    fireEvent.click(chevron(/^Collapse Calling$/));
    expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Library Additions']);
    expect(chevron(/^Expand Calling$/)).toHaveAttribute('aria-expanded', 'false');
    expect(row('Culture')).toHaveAttribute('aria-current', 'page');
    expect(within(main()).getByRole('heading', { level: 2, name: 'Culture' })).toBeInTheDocument();
    fireEvent.click(chevron(/^Expand Calling$/));
    expect(rowNames()).toContain('Practice');
  });

  it('opens a folded row on its whole page and leaves it folded', () => {
    render(<Harness />);
    fireEvent.click(chevron(/^Collapse Calling$/));
    fireEvent.click(row('Calling'));
    expect(row('Calling')).toHaveAttribute('aria-current', 'page');
    expect(within(main()).getByRole('heading', { level: 2, name: 'Calling' })).toBeInTheDocument();
    expect(within(main()).getByText('Artisan')).toBeInTheDocument();
    expect(chevron(/^Expand Calling$/)).toBeInTheDocument();
    expect(rowNames()).not.toContain('Practice');
  });

  it('folds to the top-level rows with Collapse All, highlights the folded row that holds the page, and opens every level with Expand All', () => {
    render(<Harness />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Collapse All' }));
    expect(rowNames()).toEqual(['Origin', 'Library Additions']);
    // The page stays Culture, so its folded ancestor carries the highlight without claiming to be the page.
    expect(row('Origin')).toHaveClass('bg-primary');
    expect(row('Origin')).not.toHaveAttribute('aria-current');
    expect(within(main()).getByRole('heading', { level: 2, name: 'Culture' })).toBeInTheDocument();
    fireEvent.click(within(nav()).getByRole('button', { name: 'Expand All' }));
    expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Practice', 'Library Additions']);
    expect(within(nav()).getByRole('button', { name: 'Collapse All' })).toBeInTheDocument();
  });

  it('keeps the folds while the player switches pages', () => {
    render(<Harness />);
    fireEvent.click(chevron(/^Collapse Calling$/));
    fireEvent.click(row('Origin'));
    fireEvent.click(row('Culture'));
    expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Library Additions']);
  });

  it('starts fully open in a fresh setup', () => {
    const { unmount } = render(<Harness />);
    fireEvent.click(within(nav()).getByRole('button', { name: 'Collapse All' }));
    unmount();
    render(<Harness />);
    expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Practice', 'Library Additions']);
  });

  it('shows a folded row its whole subtree count and the short marker of a group hidden inside it', () => {
    const counted = groups.map((g) => (g.id === 'practice' ? { ...g, minPicks: 1 } : g));
    render(<Harness traitGroups={counted} />);
    fireEvent.click(chevron(/^Collapse Origin$/));
    expect(rowNames()).not.toContain('Practice');
    expect(within(row('Origin')).getByLabelText('1 of 3 selected')).toBeInTheDocument();
    expect(within(row('Origin')).getByRole('img', { name: 'Needs more picks' })).toBeInTheDocument();
  });

  it('offers Expand All once every parent the player can see is folded', () => {
    render(<Harness />);
    fireEvent.click(chevron(/^Collapse Origin$/));
    expect(within(nav()).queryByRole('button', { name: 'Collapse All' })).not.toBeInTheDocument();
    fireEvent.click(within(nav()).getByRole('button', { name: 'Expand All' }));
    expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Practice', 'Library Additions']);
  });

  it('ends a clicked page once the index leaves it, so an outside index later opens its own node', () => {
    const { rerender } = render(<Harness categoryIndex={0} />);
    fireEvent.click(row('Origin'));
    expect(within(main()).getByRole('heading', { level: 2, name: 'Origin' })).toBeInTheDocument();
    rerender(<Harness categoryIndex={2} />);
    rerender(<Harness categoryIndex={1} />);
    expect(within(main()).getByRole('heading', { level: 2, name: 'Practice' })).toBeInTheDocument();
    expect(row('Practice')).toHaveAttribute('aria-current', 'page');
  });

  it('offers no Collapse All when no row has children', () => {
    render(<Harness traitGroups={[{ id: 'culture', name: 'Culture', parentId: null, order: 0 }]} />);
    expect(within(nav()).queryByRole('button', { name: /^(Collapse|Expand) All$/ })).not.toBeInTheDocument();
  });

  describe('fitted to the sidebar', () => {
    // Every nav line is 40 px tall; the sidebar's height is `available`.
    const ROW = 40;
    let available = 1000;
    const mockNavLayout = () => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
        if (this.tagName === 'NAV') return ROW * this.children.length;
        return this.parentElement?.tagName === 'NAV' ? ROW : 0;
      });
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function height(this: Element) {
        const navigation = document.querySelector('nav');
        return navigation && this !== navigation && this.contains(navigation) ? available : 0;
      });
    };
    const resize = (height: number) => {
      available = height;
      act(() => { window.dispatchEvent(new Event('resize')); });
    };

    // Expanded: 3 fixed lines + 5 rows = 320. Folding Calling's level leaves 240; Culture's leaves 200.
    it('folds the deepest levels until the nav fits, and refits on every resize before any toggle', () => {
      available = 250;
      mockNavLayout();
      render(<Harness />);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Library Additions']);
      resize(1000);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Practice', 'Library Additions']);
      resize(250);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Library Additions']);
    });

    it("never folds the current page's ancestors, even when the nav still scrolls", () => {
      available = 120;
      mockNavLayout();
      render(<Harness />);
      expect(chevron(/^Collapse Origin$/)).toBeInTheDocument();
      expect(chevron(/^Expand Culture$/)).toBeInTheDocument();
      expect(row('Culture')).toHaveAttribute('aria-current', 'page');
    });

    it('leaves the nav alone on a resize once the player has toggled a chevron', () => {
      available = 250;
      mockNavLayout();
      render(<Harness />);
      fireEvent.click(chevron(/^Expand Calling$/));
      // The fitted folds carry over, so Discipline, folded with Calling's level, stays folded.
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Library Additions']);
      resize(1000);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Library Additions']);
      resize(100);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Library Additions']);
    });

    it('fits the closed phone drawer to its capped height, so it opens already fitted', () => {
      // The sidebar's height would fit everything, so only the drawer's own cap can fold rows.
      available = 1000;
      mockPhoneViewport();
      mockNavLayout();
      // The drawer's 45% cap is its max-height; its 1 px top border takes from the room.
      const real = window.getComputedStyle;
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = real(element, pseudo);
        if (!(element as Element).contains(document.querySelector('nav')) || element === document.querySelector('nav')) return style;
        // 240 px would just fit Calling's level folded; the border leaves 239, so Culture's level folds too.
        const drawer: Record<string, string> = { maxHeight: '240px', borderTopWidth: '1px', borderBottomWidth: '0px' };
        return new Proxy(style, {
          get: (target, key) => (typeof key === 'string' && key in drawer
            ? drawer[key]
            : Reflect.get(target, key, target) as unknown),
        });
      });
      render(<Harness />);
      fireEvent.click(screen.getByRole('button', { name: /Categories/ }));
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Library Additions']);
    });

    it('opens what a page set from outside needs, and folds nothing back when the page moves on', () => {
      available = 250;
      mockNavLayout();
      const { rerender } = render(<Harness categoryIndex={0} />);
      expect(rowNames()).not.toContain('Practice');
      rerender(<Harness categoryIndex={1} />);
      expect(row('Practice')).toHaveAttribute('aria-current', 'page');
      rerender(<Harness categoryIndex={0} />);
      expect(rowNames()).toEqual(['Origin', 'Culture', 'Calling', 'Discipline', 'Practice', 'Library Additions']);
    });
  });
});

describe('Begin and group minimums', () => {
  const counted = groups.map((g) => (g.id === 'culture' ? { ...g, minPicks: 1 } : g.id === 'practice' ? { ...g, minPicks: 1 } : g));

  it('stays disabled while any group is short, on any page, and enables once every group meets its minimum', async () => {
    const user = userEvent.setup();
    render(<Harness traitGroups={counted} />);
    const begin = screen.getByRole('button', { name: 'Start Game' });
    expect(begin).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /^Practice/ }));
    expect(screen.getByText('Choose 1 more trait')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Artisan' }));
    expect(begin).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /^Culture/ }));
    await user.click(screen.getByRole('radio', { name: 'Local' }));
    expect(begin).toBeDisabled();
  });

  it('leaves out a page with no row the player sees, and still holds Begin for its short group', () => {
    const omens = { id: 'omens', name: 'Omens', parentId: null, order: 2, minPicks: 1 };
    const unseen: Trait[] = [
      { id: 'sign', name: 'Sign', groupId: 'omens', order: 0, mode: 'alwaysOn', requires: [{ all: [{ kind: 'trait', id: 'outsider' }] }], modifiers: [] },
      { id: 'veil', name: 'Veil', groupId: 'practice', order: 1, mode: 'hidden', modifiers: [] },
    ];
    render(<Harness traitGroups={[...groups, omens]} traits={[...traits, ...unseen]} />);
    expect(screen.queryByRole('button', { name: /^Omens/ })).toBeNull();
    expect(within(screen.getByRole('button', { name: /^Practice/ })).getByLabelText('0 of 1 selected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Game' })).toBeDisabled();
  });
});

describe('Enter World library inspection', () => {
  it('stages every narrow detail entry offscreen and cancels replaced or resized entries', () => {
    const containers = mockContainerWidths(1000, 680);
    const frames = mockAnimationFrames();
    render(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: /Categories/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    const layout = screen.getByTestId('enter-world-library-layout');
    const list = screen.getByRole('region', { name: 'Library Additions List' });
    const details = document.querySelector<HTMLElement>('section[aria-label="Addition Details"]')!;

    fireEvent.click(screen.getByRole('button', { name: 'Inspect Mara Vale' }));
    expect(within(details).getByRole('heading', { name: 'Mara Vale', hidden: true })).toBeInTheDocument();
    expect(details).toHaveClass('translate-x-full');
    expect(details).toHaveAttribute('inert');
    expect(list).not.toHaveAttribute('inert');
    expect(frames.pending).toBe(1);

    frames.step();
    expect(details).toHaveClass('translate-x-full');
    expect(frames.pending).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: 'Inspect Quiet Cartographer' }));
    expect(within(details).getByRole('heading', { name: 'Quiet Cartographer', hidden: true })).toBeInTheDocument();
    frames.step();
    frames.step();
    expect(details).toHaveClass('translate-x-0');
    expect(details).not.toHaveAttribute('inert');
    expect(list).toHaveClass('-translate-x-1/4');
    expect(within(details).getByRole('heading', { name: 'Quiet Cartographer' })).toHaveFocus();

    fireEvent.click(within(details).getByRole('button', { name: 'Back to Additions' }));
    expect(details).toHaveClass('translate-x-full');
    expect(list).not.toHaveClass('-translate-x-1/4');
    expect(screen.getByRole('button', { name: 'Inspect Quiet Cartographer' })).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Inspect Quiet Cartographer' }));
    frames.step();
    containers.resize(1000, 800);
    frames.step();
    expect(layout).toHaveAttribute('data-pane-mode', 'split');
    expect(details).not.toHaveClass('translate-x-full');
    expect(details).not.toHaveClass('translate-x-0');
    expect(list).not.toHaveClass('-translate-x-1/4');
    expect(details).not.toHaveAttribute('inert');
    expect(list).not.toHaveAttribute('inert');
    expect(frames.pending).toBe(0);

    containers.resize(1000, 680);
    expect(layout).toHaveAttribute('data-pane-mode', 'single');
    expect(details).toHaveClass('translate-x-0');
    expect(details).not.toHaveAttribute('inert');
  });

  it('keeps narrow navigation outcomes while reduced motion skips staged entry', () => {
    mockContainerWidths(1000, 680);
    const frames = mockAnimationFrames();
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    render(<Harness />);

    fireEvent.click(screen.getByRole('button', { name: /Categories/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Library Additions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Mara Vale' }));

    const details = screen.getByRole('region', { name: 'Addition Details' });
    expect(details).toHaveClass('translate-x-0');
    expect(within(details).getByRole('heading', { name: 'Mara Vale' })).toHaveFocus();
    expect(frames.pending).toBe(0);

    fireEvent.click(within(details).getByRole('button', { name: 'Back to Additions' }));
    expect(screen.getByRole('button', { name: 'Inspect Mara Vale' })).toHaveFocus();
  });

  it('keeps inspection independent from row and detail inclusion controls', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('button', { name: 'Inspect Mara Vale' }));

    const details = screen.getByRole('region', { name: 'Addition Details' });
    expect(within(details).getByRole('heading', { name: 'Mara Vale' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).not.toBeChecked();

    await user.click(screen.getByRole('checkbox', { name: 'Enable Traveler Notes from Library' }));
    expect(within(details).getByRole('heading', { name: 'Mara Vale' })).toBeInTheDocument();
    expect(screen.getByText('2 of 2 dictionaries enabled')).toBeInTheDocument();

    await user.click(within(details).getByRole('checkbox', { name: 'Include Mara Vale in This Game' }));
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).toBeChecked();
    expect(screen.getByText('1 of 2 entities included')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Inspect Traveler Notes from Library' }));
    expect(within(details).getByText('Library Dictionary')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inspect World Atlas from World' }));
    expect(within(details).getByText('World Dictionary')).toBeInTheDocument();
  });

  it('keeps inspected details and choices while search changes presentation', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Mara Vale' }));
    await user.click(screen.getByRole('button', { name: 'Inspect Mara Vale' }));
    const search = screen.getByRole('searchbox', { name: 'Search Library Additions' });
    await user.type(search, 'no matching addition');

    expect(screen.getByText('No entities match your search.')).toBeInTheDocument();
    expect(screen.getByText('No dictionaries match your search.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Addition Details' })).toHaveTextContent('Mara Vale');

    await user.clear(search);
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).toBeChecked();
  });

  it('distinguishes an empty library from empty search results', async () => {
    const user = userEvent.setup();
    const first = render(<Harness libraryEntities={[]} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByText('No entities are available.')).toBeInTheDocument();
    expect(screen.queryByText(/match your search/i)).not.toBeInTheDocument();

    first.unmount();
    render(<Harness initialDictionaryItems={[]} />);
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.getByText('No dictionaries are available.')).toBeInTheDocument();
    expect(screen.queryByText(/match your search/i)).not.toBeInTheDocument();
  });

  it('keeps a truncated row name available in full through inspection', async () => {
    const longName = 'The Cartographer Whose Complete Ceremonial Name Cannot Fit on One Library Row';
    const user = userEvent.setup();
    render(<Harness libraryEntities={[{ id: 'long-name', name: longName, description: 'The full record.' }]} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('button', { name: `Inspect ${longName}` }));

    expect(within(screen.getByRole('region', { name: 'Addition Details' }))
      .getByRole('heading', { name: longName })).toBeInTheDocument();
  });

  it('uses complete dictionary order for details controls and keeps disabled items in place', async () => {
    const orderedItems: DictionarySelectionItem[] = [
      dictionaryItems[0],
      { ...dictionaryItems[1], key: 'library:hidden', book: { ...dictionaryItems[1].book, id: 'hidden', name: 'Hidden Notes' } },
      { ...dictionaryItems[0], key: 'world:third', book: { ...dictionaryItems[0].book, id: 'third', name: 'Third Atlas' } },
      { ...dictionaryItems[1], key: 'library:last', book: { ...dictionaryItems[1].book, id: 'last', name: 'Last Notes' } },
    ];
    const user = userEvent.setup();
    render(<Harness initialDictionaryItems={orderedItems} />);

    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const list = screen.getByRole('list', { name: 'Dictionary Order' });
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('World Atlas'),
      expect.stringContaining('Hidden Notes'),
      expect.stringContaining('Third Atlas'),
      expect.stringContaining('Last Notes'),
    ]);

    await user.click(screen.getByRole('button', { name: 'Inspect Third Atlas from World' }));
    const details = screen.getByRole('region', { name: 'Addition Details' });
    expect(within(details).getByText(/Position 3 of 4/)).toBeInTheDocument();
    await user.click(within(details).getByRole('button', { name: 'Move Third Atlas from World Up' }));
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('World Atlas'),
      expect.stringContaining('Third Atlas'),
      expect.stringContaining('Hidden Notes'),
      expect.stringContaining('Last Notes'),
    ]);

    await user.click(screen.getByRole('checkbox', { name: 'Enable Hidden Notes from Library' }));
    expect(within(list).getAllByRole('listitem')[2]).toHaveTextContent('Hidden Notes');
    expect(within(details).getByText(/Position 2 of 4/)).toBeInTheDocument();
  });

  it('uses a full-width detail pane on phones and restores focus to the inspected row', async () => {
    mockPhoneViewport();
    const frames = mockAnimationFrames();
    const user = userEvent.setup();
    render(<Harness />);

    const categories = screen.getByRole('button', { name: /Categories/ });
    await user.click(categories);
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    const opener = screen.getByRole('button', { name: 'Inspect Mara Vale' });
    await user.click(opener);
    frames.step();
    frames.step();

    expect(document.querySelector('section[aria-label="Library Additions List"]')).toHaveAttribute('inert');
    const details = screen.getByRole('region', { name: 'Addition Details' });
    expect(details).not.toHaveAttribute('inert');
    expect(within(details).getByRole('heading', { name: 'Mara Vale' })).toHaveFocus();

    await user.click(within(details).getByRole('button', { name: 'Back to Additions' }));
    expect(screen.getByRole('region', { name: 'Library Additions List' })).not.toHaveAttribute('inert');
    expect(opener).toHaveFocus();

    await user.click(opener);
    frames.step();
    frames.step();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search Library Additions', hidden: true }), {
      target: { value: 'no visible opener' },
    });
    await user.click(within(details).getByRole('button', { name: 'Back to Additions' }));
    expect(screen.getByRole('searchbox', { name: 'Search Library Additions' })).toHaveFocus();
  });
});

const personas = libraryEntities.map(({ id, name, image }) => ({ id, name, image }));

// The host's side of the one-role rule: a persona pick drops that entity from the added characters.
function PersonaHarness(props: Partial<ComponentProps<typeof EnterWorldWorkspace>>) {
  const [persona, setPersona] = useState<PersonaRef>({ source: 'none' });
  const [selectedEntityIds, setSelectedEntityIds] = useState(new Set<string>());
  return (
    <Harness
      personas={personas}
      persona={persona}
      onPersonaChange={(ref) => {
        setPersona(ref);
        setSelectedEntityIds((current) => withoutPersona(current, ref));
      }}
      selectedEntityIds={selectedEntityIds}
      onEntityToggle={(id, selected) => setSelectedEntityIds((current) => {
        const next = new Set(current);
        if (selected) next.add(id); else next.delete(id);
        return next;
      })}
      {...props}
    />
  );
}

describe('the Persona category', () => {
  it('opens first and lists None and each persona with its portrait and name', () => {
    render(<PersonaHarness />);
    expect(screen.getByRole('heading', { name: 'Persona' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'World setup categories' });
    expect(within(nav).getAllByRole('button')[0]).toHaveTextContent('Persona');
    expect(screen.getByRole('radio', { name: 'None' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Mara Vale' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Quiet Cartographer' })).toBeInTheDocument();
    expect(document.querySelector('img[src="data:image/png;base64,portrait"]')).toBeInTheDocument();
  });

  it('is hidden when no persona is available', () => {
    render(<PersonaHarness personas={[]} />);
    expect(screen.queryByRole('button', { name: 'Persona' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'None' })).not.toBeInTheDocument();
  });

  it('removes a picked persona from the characters', async () => {
    const user = userEvent.setup();
    render(<PersonaHarness />);
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Mara Vale' }));
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    // An added character leaves the picker until it is removed again.
    expect(screen.queryByRole('radio', { name: 'Mara Vale' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Mara Vale' }));
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Quiet Cartographer' }));
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    expect(screen.queryByRole('checkbox', { name: 'Include Quiet Cartographer' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Include Mara Vale' })).not.toBeChecked();
  });

  it('removes an added character from the picker', async () => {
    const user = userEvent.setup();
    render(<PersonaHarness />);
    await user.click(screen.getByRole('button', { name: 'Library Additions' }));
    await user.click(screen.getByRole('checkbox', { name: 'Include Quiet Cartographer' }));
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    expect(screen.queryByRole('radio', { name: 'Quiet Cartographer' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Mara Vale' })).toBeInTheDocument();
  });
});

const worldEntities: Entity[] = [
  { id: 'warden', name: 'Harbor Warden', aiDescription: '', persona: true, locations: ['inn', 'dock'] },
  { id: 'drifter', name: 'Road Drifter', aiDescription: '', persona: true, locations: ['road'] },
  { id: 'stranger', name: 'Stranger', aiDescription: '', persona: true },
];
const worldLocations: GameLocation[] = [
  { id: 'gate', name: 'Town Gate', description: '', isStarting: true },
  { id: 'road', name: 'Old Road', description: '' },
  { id: 'dock', name: 'Harbor Dock', description: '', isStarting: true },
];
const worldPersonas = worldEntities.map((entity) => {
  const start = personaStartLocation(entity, worldLocations);
  return { id: entity.id, name: entity.name, startsAt: worldLocations.find((l) => l.id === start)?.name };
});

// The host's side of the pick rules, through the same draft functions the main menu uses.
function WorldPersonaHarness(props: Partial<ComponentProps<typeof EnterWorldWorkspace>>) {
  const [draft, setDraft] = useState(emptyEntryDraft);
  const context = { worldEntities, locations: worldLocations };
  return (
    <Harness
      worldPersonas={worldPersonas}
      personas={personas}
      persona={draft.persona}
      onPersonaChange={(ref) => setDraft((current) => withPersonaPick(current, ref, context))}
      locations={offeredStartLocations(draft.persona, context)}
      selectedLocationId={draft.locationId}
      onLocationChange={(id) => setDraft((current) => withLocationPick(current, id))}
      {...props}
    />
  );
}

describe('world personas in the Persona category', () => {
  it("lists None, then the world's personas and the library personas under their own headings", () => {
    render(<WorldPersonaHarness />);
    const picker = screen.getByRole('radiogroup', { name: 'Persona' });
    const order = [...picker.querySelectorAll('[role="radio"], h3')].map((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(order).toEqual(['None', 'From This World', 'Harbor Warden', 'Road Drifter', 'Stranger', 'Your Personas', 'Mara Vale', 'Quiet Cartographer']);
  });

  it('shows the category for world personas alone, with no library heading', () => {
    render(<WorldPersonaHarness personas={[]} />);
    expect(screen.getByRole('heading', { name: 'From This World' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your Personas' })).not.toBeInTheDocument();
  });

  it('preselects the starting location of a picked world persona, and the location stays editable', async () => {
    const user = userEvent.setup();
    render(<WorldPersonaHarness />);
    await user.click(screen.getByRole('radio', { name: 'Harbor Warden' }));
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: 'Harbor Dock' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Town Gate' }));
    expect(screen.getByRole('radio', { name: 'Town Gate' })).toBeChecked();
  });

  it('leaves a hand-chosen location in place', async () => {
    const user = userEvent.setup();
    render(<WorldPersonaHarness />);
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    await user.click(screen.getByRole('radio', { name: 'Town Gate' }));
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Harbor Warden' }));
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: 'Town Gate' })).toBeChecked();
  });

  it('says where each persona with a location begins', () => {
    render(<WorldPersonaHarness />);
    const drifter = screen.getByRole('radio', { name: 'Road Drifter' }).closest('div')!;
    expect(within(drifter).getByText('Starts at Old Road')).toBeInTheDocument();
    const warden = screen.getByRole('radio', { name: 'Harbor Warden' }).closest('div')!;
    expect(within(warden).getByText('Starts at Harbor Dock')).toBeInTheDocument();
    const stranger = screen.getByRole('radio', { name: 'Stranger' }).closest('div')!;
    expect(within(stranger).queryByText(/Starts at/)).not.toBeInTheDocument();
  });

  it("lists a persona's unflagged location only while it is picked, and a switch away drops it", async () => {
    const user = userEvent.setup();
    render(<WorldPersonaHarness />);
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.queryByRole('radio', { name: 'Old Road' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Road Drifter' }));
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.getByRole('radio', { name: 'Old Road' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'None' }));
    await user.click(screen.getByRole('button', { name: 'Starting Location' }));
    expect(screen.queryByRole('radio', { name: 'Old Road' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Random' })).toBeChecked();
  });
});

describe('EnterWorldWorkspace cast pages', () => {
  const owned = (id: string, extra: Partial<Trait> = {}): Trait => ({ id, name: id[0].toUpperCase() + id.slice(1), modifiers: [], ...extra });
  const ash: Entity = {
    id: 'ash', name: 'Ash', persona: true, images: [{ data: 'data:image/png;base64,ash' }], playerDescription: 'A grey wolf.',
    traitPlacement: { groupId: 'origin', order: 1 },
    traits: [owned('tamed', { isDefault: true }), owned('guard', { requires: [{ all: [{ kind: 'playingAs', id: 'ash' }] }] })],
  };
  const bob: Entity = { id: 'bob', name: 'Bob', persona: true, traits: [owned('gruff')] };
  const castWorld: EntryTraitWorld = entryWorldOf({ traits, traitGroups: groups, entities: [ash, bob], library: [] });
  const optionOf = (e: Entity) => ({ id: e.id, name: e.name });

  function CastHarness({ persona: initialPersona = { source: 'world', entityId: 'ash' } as PersonaRef, cast = castWorld }: {
    persona?: PersonaRef; cast?: EntryTraitWorld;
  }) {
    const [draft, setDraft] = useState<EntryDraft>(() => ({
      ...emptyEntryDraft(), ...entryDefaults(cast, initialPersona), persona: initialPersona,
    }));
    const [categoryIndex, setCategoryIndex] = useState(0);
    const [cascade, setCascade] = useState<TraitCascade | null>(null);
    const input = entryGateInput(cast, draft);
        const settled = (base: EntryDraft, result: SettleResult, because: string) => {
      setDraft(withSettledTraits(base, result));
      const off = result.turnedOff.map((r) => gateTreeOf(input, r.ownerId)!.traits.find((t) => t.id === r.traitId)!.name);
      setCascade(off.length ? { off, because: { kind: 'name', name: because } } : null);
    };
    return (
      <Harness
        traits={[...cast.traits]}
        traitGroups={[...cast.traitGroups]}
        traitEntities={cast.entities}
        resolveEntityText={(_entity, text) => text}
        // The owner the workspace hands over is the Entity Name in a trait's own text.
        resolveTraitText={(_trait, text, owner) => text.replace('{{char}}', owner?.name ?? 'you')}
        selectedTraits={scoped(draft.traitIds, draft.ownedTraitIds)}
        onTraitSelect={(id, ownerId) => {
          const result = switchTrait(input, ownerId, id, cascadeOffInput(draft.cascadeOffTraitIds));
          if (result) settled(draft, result, id);
        }}
        traitGates={gateStates(input)}
        traitCascade={cascade}
        onDismissTraitCascade={() => setCascade(null)}
        worldPersonas={cast.entities.filter((e) => e.persona).map(optionOf)}
        persona={draft.persona}
        onPersonaChange={(ref) => {
          const next = { ...draft, persona: ref };
          settled(next, settle(entryGateInput(cast, next), cascadeOffInput(next.cascadeOffTraitIds)), ref.source === 'none' ? 'None' : ref.entityId);
        }}
        categoryIndex={categoryIndex}
        onCategoryChange={setCategoryIndex}
      />
    );
  }

  const nav = () => screen.getByRole('navigation', { name: 'World setup categories' });
  /** The You pill inside `host`, found by what the player reads. */
  const pill = (host: HTMLElement) => within(host).getByText('You');

  it("opens an entity's page with its portrait, name, description and owned traits, defaults picked", async () => {
    const user = userEvent.setup();
    render(<CastHarness />);
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { name: /^Ash/ })).toBeInTheDocument();
    expect(within(main).getByTestId('persona-portrait').querySelector('img')).toHaveAttribute('src', 'data:image/png;base64,ash');
    expect(within(main).getByTestId('persona-portrait')).toHaveClass('aspect-[2/3]');
    expect(within(main).getByText('A grey wolf.')).toBeInTheDocument();
    expect(within(main).getByRole('checkbox', { name: 'Tamed' })).toBeChecked();
    expect(within(main).getByRole('checkbox', { name: 'Guard' })).not.toBeDisabled();
  });

  it("shows an owned trait's change to its owner's own stat on the owner's page", async () => {
    const user = userEvent.setup();
    const howling: Entity = {
      ...ash,
      stats: [{ id: 'howl', name: 'Howl', min: 0, max: 10, value: 1 } as Stat],
      traits: [owned('tamed', { isDefault: true, modifiers: [{ id: 'r0', kind: 'stat', statId: 'howl', facet: 'value', amount: 2 }] })],
    };
    render(<CastHarness cast={{ ...castWorld, entities: [howling, bob] }} />);
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    expect(within(screen.getByRole('main')).getByRole('listitem')).toHaveTextContent('Howl +2');
  });

  it("shows an owned trait's change to its owner's own stat on a group page under the owner", async () => {
    const user = userEvent.setup();
    const howling: Entity = {
      ...ash,
      stats: [{ id: 'howl', name: 'Howl', min: 0, max: 10, value: 1 } as Stat],
      traitGroups: [{ id: 'pack', name: 'Pack', parentId: null }],
      traits: [owned('alpha', { groupId: 'pack', modifiers: [{ id: 'r0', kind: 'stat', statId: 'howl', facet: 'regen', amount: 4 }] })],
    };
    render(<CastHarness cast={{ ...castWorld, entities: [howling, bob] }} />);
    await user.click(within(nav()).getByRole('button', { name: /^Pack/ }));
    expect(within(screen.getByRole('main')).getByRole('listitem')).toHaveTextContent('Howl +4 / h');
  });

  it("shows slot 0 on an entity's page even when slot 0 carries a Visibility rule that would hide it in play", async () => {
    const user = userEvent.setup();
    const ruled: Entity = {
      ...ash,
      images: [
        { data: 'data:image/png;base64,ash', requires: [{ all: [{ kind: 'trait', id: 'knight', name: 'Knight' }] }] },
        { data: 'data:image/png;base64,other' },
      ],
    };
    render(<CastHarness cast={{ ...castWorld, entities: [ruled, bob] }} />);
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    const main = screen.getByRole('main');
    expect(within(main).getByTestId('persona-portrait').querySelector('img')).toHaveAttribute('src', 'data:image/png;base64,ash');
  });

  it('places a world entity node where the author put it, with the user icon, and ends the top level with the rest', () => {
    render(<CastHarness />);
    const text = nav().textContent!;
    // Ash sits in Origin after Culture's branch; Bob, unplaced, ends the top level.
    expect(text.indexOf('Origin')).toBeLessThan(text.indexOf('Practice'));
    expect(text.indexOf('Practice')).toBeLessThan(text.indexOf('Ash'));
    expect(text.indexOf('Ash')).toBeLessThan(text.indexOf('Bob'));
    const ashRow = within(nav()).getByRole('button', { name: /^Ash/ });
    // The row and its leading slot indent together, 12 px per depth level.
    expect(ashRow.parentElement).toHaveStyle({ paddingLeft: '12px' });
    expect(within(nav()).getByRole('button', { name: /^Bob/ }).parentElement).toHaveStyle({ paddingLeft: '0px' });
    expect(ashRow.querySelector('svg.lucide-user')).not.toBeNull();
  });

  it('marks the played entity with the You pill in its place, and moves the pill on a persona switch', async () => {
    const user = userEvent.setup();
    render(<CastHarness />);
    const ashRow = within(nav()).getByRole('button', { name: /^Ash/ });
    expect(ashRow).toHaveTextContent(/^AshYou/);
    expect(pill(ashRow)).toBeInTheDocument();
    expect(within(nav()).getByRole('button', { name: /^Bob/ })).not.toHaveTextContent('You');

    await user.click(within(nav()).getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Bob' }));
    expect(within(nav()).getByRole('button', { name: /^Ash/ })).not.toHaveTextContent('You');
    await user.click(within(nav()).getByRole('button', { name: /^Bob/ }));
    // The selected row's pill inverts its colors, which no DOM read shows; the static frames carry that.
    expect(pill(within(nav()).getByRole('button', { name: /^Bob/ }))).toBeInTheDocument();
    const heading = within(screen.getByRole('main')).getByRole('heading', { name: /^Bob/ });
    expect(heading).toHaveTextContent(/^BobYou$/);
    expect(pill(heading)).toBeInTheDocument();
  });

  it("disables Begin while an entity owner's group is short, and enables it once that owner picks enough", async () => {
    const bonded = {
      ...ash, traitGroups: [{ id: 'bond', name: 'Bond', parentId: null, minPicks: 1 }],
      traits: [...ash.traits!, owned('wild', { groupId: 'bond' })],
    };
    const user = userEvent.setup();
    render(<CastHarness cast={{ ...castWorld, entities: [bonded, bob] }} />);
    const begin = screen.getByRole('button', { name: 'Start Game' });
    expect(begin).toBeDisabled();
    await user.click(within(nav()).getByRole('button', { name: /^Bond/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Wild' }));
    expect(begin).toBeEnabled();
  });

  it('locks a "playing as" owned trait after a switch away, with the banner on its page, and brings it back on the return', async () => {
    const user = userEvent.setup();
    render(<CastHarness />);
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Guard' }));
    expect(screen.getByRole('checkbox', { name: 'Guard' })).toBeChecked();

    await user.click(within(nav()).getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Bob' }));
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    expect(screen.getByRole('checkbox', { name: 'Guard' })).toBeDisabled();
    expect(screen.getByText('Requires: you are Ash.')).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent('Turned off Guard, because of bob.');

    await user.click(within(nav()).getByRole('button', { name: 'Persona' }));
    await user.click(screen.getByRole('radio', { name: 'Ash' }));
    await user.click(within(nav()).getByRole('button', { name: /^Ash/ }));
    expect(screen.getByRole('checkbox', { name: 'Tamed' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Guard' })).toBeChecked();
  });

  describe('with links', () => {
    // Blueprints › Classes holds Paladin (default) and Wizard. Ash links Classes, Bob links Paladin, and the
    // Custom Persona entity links Wizard for a player with no world persona.
    const blueprints = { id: 'blueprints', name: 'Blueprints', parentId: null, order: 2, system: 'blueprints' as const };
    const classes = { id: 'classes', name: 'Classes', parentId: 'blueprints', order: 0, maxPicks: 1 };
    const link = (id: string, originalId: string, kind: 'trait' | 'group') =>
      ({ id, originalId, kind, originalName: originalId, groupId: null, order: 5 });
    const linked: EntryTraitWorld = entryWorldOf({
      traits: [
        ...traits,
        owned('paladin', { groupId: 'classes', order: 0, isDefault: true, playerDescription: '{{char}} keeps an oath.' }),
        owned('wizard', { groupId: 'classes', order: 1 }),
      ],
      traitGroups: [...groups, blueprints, classes],
      entities: [
        { ...ash, traitLinks: [link('l-ash', 'classes', 'group')] },
        { ...bob, traitLinks: [link('l-bob', 'paladin', 'trait')] },
        { id: 'you', name: 'Wanderer', customPersona: true, traitLinks: [link('l-you', 'wizard', 'trait')] },
      ],
      library: [],
    });
    const NONE: PersonaRef = { source: 'none' };

    it("shows an owner's linked group as its own page under the owner, defaults picked, and never at the top level", async () => {
      const user = userEvent.setup();
      render(<CastHarness cast={linked} persona={NONE} />);
      const names = within(nav()).getAllByRole('button').map((b) => b.textContent ?? '');
      expect(names.filter((n) => n.startsWith('Classes'))).toHaveLength(1);
      expect(names.some((n) => n.startsWith('Blueprints'))).toBe(false);
      expect(names.indexOf(names.find((n) => n.startsWith('Ash'))!)).toBeLessThan(names.indexOf(names.find((n) => n.startsWith('Classes'))!));
      await user.click(within(nav()).getByRole('button', { name: /^Classes/ }));
      const main = screen.getByRole('main');
      expect(within(main).getByRole('radio', { name: 'Paladin' })).toBeChecked();
      expect(within(main).getByRole('radio', { name: 'Wizard' })).not.toBeChecked();
      expect(within(main).getByText('Ash keeps an oath.')).toBeInTheDocument();
      // Bob's link to Paladin lands on Bob's own page, as a second row of the one original.
      await user.click(within(nav()).getByRole('button', { name: /^Bob/ }));
      expect(within(screen.getByRole('main')).getByRole('checkbox', { name: 'Paladin' })).toBeChecked();
      expect(within(screen.getByRole('main')).getByText('Bob keeps an oath.')).toBeInTheDocument();
    });

    it("changes one owner's pick without touching another owner's row of the same original", async () => {
      const user = userEvent.setup();
      render(<CastHarness cast={linked} persona={NONE} />);
      await user.click(within(nav()).getByRole('button', { name: /^Classes/ }));
      await user.click(screen.getByRole('radio', { name: 'Wizard' }));
      expect(screen.getByRole('radio', { name: 'Wizard' })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Paladin' })).not.toBeChecked();
      await user.click(within(nav()).getByRole('button', { name: /^Bob/ }));
      expect(within(screen.getByRole('main')).getByRole('checkbox', { name: 'Paladin' })).toBeChecked();
    });

    it("lists the Custom Persona entity's node under None, its links on its page, and drops it under a world persona", async () => {
      const user = userEvent.setup();
      render(<CastHarness cast={linked} persona={NONE} />);
      expect(within(nav()).queryByRole('button', { name: /^General/ })).toBeNull();
      await user.click(within(nav()).getByRole('button', { name: /^Wanderer/ }));
      expect(within(screen.getByRole('main')).getByRole('checkbox', { name: 'Wizard' })).toBeInTheDocument();
      await user.click(within(nav()).getByRole('button', { name: 'Persona' }));
      expect(screen.queryByRole('radio', { name: 'Wanderer' })).toBeNull();
      await user.click(screen.getByRole('radio', { name: 'Ash' }));
      expect(within(nav()).queryByRole('button', { name: /^Wanderer/ })).toBeNull();
      expect(within(nav()).getByRole('button', { name: /^Ash/ })).toHaveTextContent('You');
    });
  });
});

describe('EnterWorldWorkspace World Options', () => {
  const options: WorldOption[] = [
    {
      id: 'o-style', name: 'Style', type: 'choice', shownToPlayer: true, midGame: false, default: 'v-plain', playerDescription: 'How replies read',
      values: [{ id: 'v-plain', name: 'Plain' }, { id: 'v-lush', name: 'Lush' }],
    },
    { id: 'o-flag', name: 'Secret Flag', type: 'boolean', shownToPlayer: false, midGame: false, default: false },
    { id: 'o-heat', name: 'Heat', type: 'number', shownToPlayer: true, midGame: false, min: 0, max: 10, default: 3 },
  ];

  it('opens on a World Options page above the traits with every shown Option on its value', () => {
    render(<Harness options={options} optionValues={{ 'o-style': 'v-lush' }} onOptionChange={vi.fn()} />);
    const nav = screen.getByRole('navigation', { name: 'World setup categories' });
    const buttons = within(nav).getAllByRole('button').map((b) => b.textContent ?? '');
    expect(buttons[0]).toMatch(/^World Options/);
    expect(screen.getByRole('heading', { name: 'World Options' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Lush' })).toBeChecked();
    expect(screen.getByText('How replies read')).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Heat' })).toHaveAttribute('aria-valuenow', '3');
  });

  it('lists each value’s stat rows under it in the trait-list form and leaves out hidden stats', () => {
    const stat = (id: string, name: string, hidden = false) => ({ id, name, type: 'number', min: 0, max: 100, value: 0, hidden } as unknown as Stat);
    const rowed: WorldOption[] = [{
      id: 'o-diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: false, default: 'v-easy',
      values: [
        { id: 'v-easy', name: 'Easy', modifiers: optionRows([{ statId: 'gold', type: 'starting', value: 100 }, { statId: 'luck', type: 'starting', value: 5 }]) },
        { id: 'v-hard', name: 'Hard', modifiers: optionRows([{ statId: 'gold', type: 'regen', value: -1 }, { statId: 'gone', type: 'max', value: 1 }]) },
      ],
    }, {
      id: 'o-mode', name: 'Hardcore', type: 'boolean', shownToPlayer: true, midGame: false, default: false,
      onModifiers: optionRows([{ statId: 'hp', type: 'regen', value: -2, ownerId: 'wolf' }, { statId: 'hp', type: 'max', value: 9, ownerId: 'ghost' }]),
    }];
    const wolf = { id: 'wolf', name: 'Wolf', stats: [stat('hp', 'Health')] } as unknown as Entity;
    render(<Harness options={rowed} stats={[stat('gold', 'Gold'), stat('luck', 'Luck', true)]} traitEntities={[wolf]} onOptionChange={vi.fn()} />);
    const lines = (name: string) => Array.from(screen.getByRole('radio', { name }).closest('label')!.querySelectorAll('li')).map((li) => li.textContent);
    expect(lines('Easy')).toEqual(['Gold +100']);
    expect(lines('Hard')).toEqual(['Gold -1 / h']);
    expect(screen.getByRole('checkbox', { name: /Hardcore/ }).closest('label')!.textContent).toMatch(/Health -2 \/ h · Wolf$/);
  });

  it("lists each value's Starting Items after its stat rows, by recipient, and leaves out hidden and broken rows", () => {
    const give = (itemId: string, quantity: number, where: Placement['where'] = { kind: 'you' }, hidden?: boolean): Placement =>
      ({ id: `${itemId}-${quantity}`, where, quantity, source: { kind: 'item', itemId }, ...(hidden && { hidden }) });
    const items = [
      { id: 'potion', name: 'Potion' }, { id: 'rope', name: 'Rope' }, { id: 'orb', name: 'Orb', unidentifiedName: 'Strange Sphere' },
    ] as Item[];
    const kit: WorldOption[] = [{
      id: 'o-kit', name: 'Kit', type: 'choice', shownToPlayer: true, midGame: false, default: 'v-full',
      values: [{
        id: 'v-full', name: 'Full', modifiers: optionRows([{ statId: 'gold', type: 'starting', value: 5 }]),
        placements: [
          give('potion', 3), give('rope', 1, { kind: 'entity', id: 'wolf' }), give('rope', 2, { kind: 'location', id: 'den' }),
          give('orb', 1), give('potion', 9, { kind: 'you' }, true), give('gone', 1), give('rope', 1, { kind: 'entity', id: 'ghost' }),
        ],
      }],
    }];
    const gold = { id: 'gold', name: 'Gold', type: 'number', min: 0, max: 100, value: 0 } as unknown as Stat;
    const wolf = { id: 'wolf', name: 'Wolf' } as Entity;
    render(
      <Harness
        options={kit} stats={[gold]} traitEntities={[wolf]} items={items}
        allLocations={[{ id: 'den', name: 'Den' } as GameLocation]} onOptionChange={vi.fn()}
      />,
    );
    const lines = Array.from(screen.getByRole('radio', { name: 'Full' }).closest('label')!.querySelectorAll('li')).map((li) => li.textContent);
    expect(lines).toEqual(['Gold +5', 'Potion ×3', 'Wolf: Rope', 'Den: Rope ×2', 'Strange Sphere']);
  });

  it("lists a Starting Item where the new game puts it under the picked persona, and drops one an out-of-play entity would get", () => {
    const rope = { id: 'rope', name: 'Rope' } as Item;
    const toWolf: Placement = { id: 'w', where: { kind: 'entity', id: 'wolf' }, quantity: 1, source: { kind: 'item', itemId: 'rope' } };
    const toShade: Placement = { ...toWolf, id: 's', where: { kind: 'entity', id: 'shade' } };
    const kit: WorldOption[] = [{
      id: 'o-kit', name: 'Kit', type: 'choice', shownToPlayer: true, midGame: false, default: 'v-full',
      values: [{ id: 'v-full', name: 'Full', placements: [toWolf, toShade] }],
    }];
    const wolf = { id: 'wolf', name: 'Wolf', persona: true } as Entity;
    const shade = { id: 'shade', name: 'Shade', persona: true, personaOnly: true } as Entity;
    const lines = () => Array.from(screen.getByRole('radio', { name: 'Full' }).closest('label')!.querySelectorAll('li')).map((li) => li.textContent);
    const { rerender } = render(<Harness options={kit} traitEntities={[wolf, shade]} items={[rope]} onOptionChange={vi.fn()} />);
    expect(lines()).toEqual(['Wolf: Rope']);
    rerender(<Harness options={kit} traitEntities={[wolf, shade]} items={[rope]} persona={{ source: 'world', entityId: 'wolf' }} onOptionChange={vi.fn()} />);
    expect(lines()).toEqual(['Rope']);
  });

  it('never shows an Option that is not Shown to Player', () => {
    render(<Harness options={options} onOptionChange={vi.fn()} />);
    expect(screen.queryByText('Secret Flag')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Secret Flag/ })).toBeNull();
  });

  it('draws no World Options category when no Option is shown', () => {
    render(<Harness options={options.map((o) => ({ ...o, shownToPlayer: false }))} onOptionChange={vi.fn()} />);
    const nav = screen.getByRole('navigation', { name: 'World setup categories' });
    expect(within(nav).queryByRole('button', { name: /World Options/ })).toBeNull();
  });

  it('reports a pick by Option id', async () => {
    const onOptionChange = vi.fn();
    render(<Harness options={options} onOptionChange={onOptionChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Lush' }));
    expect(onOptionChange).toHaveBeenCalledWith('o-style', 'v-lush');
  });
});

