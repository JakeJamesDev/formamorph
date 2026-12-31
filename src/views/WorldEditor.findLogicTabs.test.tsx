import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { benchEditorWorld, renderWorldEditorBench, searchWorldField } from '@/test/worldEditorBench';
import { blankItem } from '@/lib/items';
import { bodyFixture } from '@/test/bodyFixture';
import { blankTool } from '@/lib/tools/toolDraft';
import type { World } from '@/types';

/** Guards Search World on the Items, Scripts, Tools and Options tabs: a hit opens its tab with its row selected. */

const getWorldMetadata = vi.fn();

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: () => getWorldMetadata(),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(),
  parseJsonText: vi.fn(),
  terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

const WORLD = benchEditorWorld({
  items: [{
    ...blankItem('key', 'Brass Key'),
    unidentifiedDescription: 'It hums near bells.',
    scripts: [{ id: 'is1', name: 'Ring', timing: 'used', code: 'stats.Chime = 1;' }],
  }],
  scripts: [{ id: 'ws1', name: 'Dusk Toll', timing: 'before', code: 'narration.say("the bells toll");' }],
  tools: [{ ...blankTool('tool'), name: 'find_bell', description: 'Looks up a bell by its tower.' }],
});

/** The match counter's text, once the debounced search has run. */
const counter = () => screen.getByText(/^\d+ \/ \d+$/).textContent;
const selectedRow = () => document.querySelector('[data-editor-row-selected]');
const search = (query: string) => fireEvent.change(searchWorldField(), { target: { value: query } });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  getWorldMetadata.mockResolvedValue([]);
});

describe('Search World on the Items, Scripts and Tools tabs', () => {
  it('opens the Items tab on the hit item, on the panel tab that holds the field', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    search('hums near');
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Items/, selected: true })).toBeInTheDocument());
    await waitFor(() => expect(selectedRow()).toHaveTextContent('Brass Key'));
    await waitFor(() => expect(screen.getByRole('tab', { name: /Descriptions/, selected: true })).toBeInTheDocument());
  });

  it('opens an item script on the item panel’s Scripts tab', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    search('stats.Chime');
    await waitFor(() => expect(selectedRow()).toHaveTextContent('Brass Key'));
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Scripts/, selected: true })).toBeInTheDocument());
    expect(screen.getByRole('tab', { name: /^Items/, selected: true })).toBeInTheDocument();
  });

  it('opens the Scripts tab on the hit script', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    search('bells toll');
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Scripts/, selected: true })).toBeInTheDocument());
    await waitFor(() => expect(selectedRow()).toHaveTextContent('Dusk Toll'));
  });

  it('opens the Tools tab on the hit Tool', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    search('by its tower');
    await waitFor(() => expect(screen.getByRole('tab', { name: /^Tools/, selected: true })).toBeInTheDocument());
    await waitFor(() => expect(selectedRow()).toHaveTextContent('find_bell'));
  });

  it('counts the item, script and Tool hits in Advanced mode', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    search('bell');
    await waitFor(() => expect(counter()).toBe('1 / 4'));
  });

  it('finds no hit in an item script in Simple mode, which hides the item’s Scripts tab', async () => {
    renderWorldEditorBench(WORLD, 'simple');
    search('stats.Chime');
    await waitFor(() => expect(screen.getByText('No results')).toBeInTheDocument());
    expect(selectedRow()).toBeNull();
  });

  it('finds only the item in Simple mode, which hides the Scripts and Tools tabs', async () => {
    renderWorldEditorBench(WORLD, 'simple');
    search('bell');
    await waitFor(() => expect(counter()).toBe('1 / 1'));
    await waitFor(() => expect(selectedRow()).toHaveTextContent('Brass Key'));
  });
});

describe('Search World on Currencies, Bodies, Slots and World Options', () => {
  // Three of each carded kind: a list this long opens collapsed, so an open card was opened by the hit.
  const NAMED = benchEditorWorld({
    currencies: [{ id: 'c1', name: 'Copper', backing: { kind: 'name' } }, { id: 'c2', name: 'Reed Mark', backing: { kind: 'name' } }, { id: 'c3', name: 'Gold', backing: { kind: 'name' } }],
    slots: [{ id: 'h1', name: 'Head' }, { id: 'h2', name: 'Reed Belt' }],
    bodies: [bodyFixture({ id: 'b1', name: 'Human', entries: [] }), bodyFixture({ id: 'b2', name: 'Reed Walker', entries: [] }), bodyFixture({ id: 'b3', name: 'Beast', entries: [] })],
    options: [{ id: 'o1', type: 'boolean', name: 'Winter', default: false }, { id: 'o2', type: 'boolean', name: 'Reed Season', default: false }] as World['options'],
  });

  it.each([
    { kind: 'Currency', query: 'Reed Mark', shown: () => screen.getByRole('button', { name: 'Collapse Reed Mark' }) },
    { kind: 'Slot', query: 'Reed Belt', shown: () => screen.getByDisplayValue('Head') },
    { kind: 'Body', query: 'Reed Walker', shown: () => screen.getByRole('button', { name: 'Collapse Reed Walker' }) },
    { kind: 'World Option', query: 'Reed Season', shown: () => screen.getAllByDisplayValue('Reed Season').find((el) => el !== searchWorldField()) },
  ])('opens the row of the hit $kind', async ({ query, shown }) => {
    renderWorldEditorBench(NAMED, 'advanced');
    searchWorldField().focus();
    search(query);
    await waitFor(() => expect(shown()).toBeInTheDocument());
    // A card's own landing would take the focus a frame after it opens, and the author is still typing.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(searchWorldField()).toHaveFocus();
  });

  it('opens each card in turn when two rows of one kind hold the same match', async () => {
    renderWorldEditorBench(benchEditorWorld({
      currencies: ['Copper', 'Reed Coin', 'Reed Bar'].map((name, i) => ({ id: `c${i}`, name, backing: { kind: 'name' as const } })),
    }), 'advanced');
    search('Reed');
    expect(await screen.findByRole('button', { name: 'Collapse Reed Coin' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    expect(await screen.findByRole('button', { name: 'Collapse Reed Bar' })).toBeInTheDocument();
  });

  it('takes a Replace All over all four back with one undo', async () => {
    const { ctx, history } = renderWorldEditorBench(NAMED, 'advanced');
    const names = () => [ctx().currencies[1].name, ctx().slots[1].name, ctx().bodies[1].name, ctx().options[1].name];
    const before = ['Reed Mark', 'Reed Belt', 'Reed Walker', 'Reed Season'];
    search('Reed');
    await waitFor(() => expect(counter()).toBe('1 / 4'));
    // Docked, the replace row is the bar's expanded face, which Ctrl+H opens.
    fireEvent.keyDown(window, { key: 'h', ctrlKey: true });
    fireEvent.change(await screen.findByRole('textbox', { name: 'Replace with' }), { target: { value: 'Bog' } });
    fireEvent.click(screen.getByRole('button', { name: 'Replace all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Replace All' }));
    await waitFor(() => expect(names()).toEqual(before.map((n) => n.replace('Reed', 'Bog'))));

    act(() => { history().undo(); });
    expect(names()).toEqual(before);
  });
});
