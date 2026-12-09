import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { blankItem } from '@/lib/items';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench, searchWorldField } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** A World Editor tab's tree opens folded just enough to fit its list, and the author's own fold then holds. */

vi.mock('../services/WorldStorageService', () => ({
  default: {
    initialize: vi.fn(),
    getWorldMetadata: vi.fn().mockResolvedValue([]),
    storeWorld: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/lib/jsonFileWorkerUtils', () => ({
  serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn(),
}));

vi.mock('react-toastify', () => ({
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() },
  ToastContainer: () => null,
}));

const entity = (id: string, name: string, groupId: string | null, order: number, note = 'Works the coast.') => (
  { id, name, playerDescription: note, aiDescription: note, locations: [], groupId, order }
);

// Coast > Harbor Crew > (Ash Wren, Bram Tull); Coast > Cass Morrow; Uplands > Shepherds > Dell Fane; Eda Voss.
const WORLD: World = benchEditorWorld({
  entityGroups: [
    { id: 'coast', name: 'Coast', parentId: null, order: 0 },
    { id: 'crew', name: 'Harbor Crew', parentId: 'coast', order: 0 },
    { id: 'uplands', name: 'Uplands', parentId: null, order: 1 },
    { id: 'shepherds', name: 'Shepherds', parentId: 'uplands', order: 0 },
  ],
  entities: [
    entity('ash', 'Ash Wren', 'crew', 0, 'Mends nets with quillwort twine.'),
    entity('bram', 'Bram Tull', 'crew', 1),
    entity('cass', 'Cass Morrow', 'coast', 1),
    entity('dell', 'Dell Fane', 'shepherds', 0),
    entity('eda', 'Eda Voss', null, 2),
  ],
  itemGroups: [{ id: 'gear', name: 'Gear', parentId: null, order: 0 }],
  items: [{ ...blankItem('lamp', 'Lamp'), groupId: 'gear' }, { ...blankItem('rope', 'Rope'), groupId: 'gear' }],
} as Partial<World>);

// Nine entity rows. Every row is 40 px tall plus the list's 4 px gap; the rest of the list is 40 px.
// Expanded: 40 + 9 × 44 = 436. Depth 1 folded: 40 + 6 × 44 = 304. Depth 0 folded: 40 + 3 × 44 = 172.
const ALL = ['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'shepherds', 'dell', 'eda'];
const DEEP_FOLDED = ['coast', 'crew', 'cass', 'uplands', 'shepherds', 'eda'];
const TOP_FOLDED = ['coast', 'uplands', 'eda'];
const ROW = 40;
const FIXED = 40;
let available = 1000;
/** Rows a virtual list leaves unmounted, which its box still sizes at the 56 px estimate plus the gap. */
let unmounted = 0;

/** The frame a group body draws around its rows, on top of them. */
const FRAME = 20;
const isViewport = (el: Element | null) => !!el?.hasAttribute('data-radix-scroll-area-viewport');
/** Rows at 40 px plus the gap, and a frame per body, the body itself included. */
const blockHeight = (el: Element, self: number) => (
  el.querySelectorAll('[data-tree-row]').length * (ROW + 4) + (el.querySelectorAll('[data-tree-body]').length + self) * FRAME
);
const mockListLayout = () => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
    if (this.hasAttribute('data-tree-row')) return ROW;
    if (this.hasAttribute('data-tree-body')) return blockHeight(this, 1);
    if (!isViewport(this.parentElement)) return 0;
    return this.querySelector('[data-tree-row]') ? FIXED + blockHeight(this, 0) + unmounted * 60 : 0;
  });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function height(this: Element) {
    return isViewport(this) && this.querySelector('[data-tree-row]') ? available : 0;
  });
};
const resize = (height: number) => {
  available = height;
  act(() => { window.dispatchEvent(new Event('resize')); });
};

/** The ids of the tree rows the list shows, in order. */
const shownRows = () => [...document.querySelectorAll<HTMLElement>('[data-tree-row]')].map((row) => row.dataset.treeRow);
const rowOf = (id: string) => document.querySelector<HTMLElement>(`[data-tree-row="${id}"]`)!;
const toggle = (id: string) => fireEvent.click(within(rowOf(id)).getByRole('button', { name: /^(Expand|Collapse) / }));
const openEntities = () => openEditorTab(/Entities/);

beforeEach(() => {
  localStorage.clear();
  available = 1000;
  unmounted = 0;
  mockListLayout();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('World Editor tree auto-fold', () => {
  it('opens a tree that fits with every group open', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    expect(shownRows()).toEqual(ALL);
  });

  it('folds the deepest parent level first when the tree overflows', () => {
    available = 350;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    expect(shownRows()).toEqual(DEEP_FOLDED);
  });

  it('stops at the top level even when the folded tree still overflows', () => {
    available = 100;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    expect(shownRows()).toEqual(TOP_FOLDED);
  });

  it("holds the selection's groups open, folding a shallower level elsewhere to make room", () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    fireEvent.click(screen.getByText('Ash Wren'));
    // Coast and Harbor Crew are held, so Shepherds alone cannot fit 350 (392); Uplands folds too (348).
    resize(350);
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'eda']);
  });

  it("opens a reveal's groups from another tab and keeps the rest of the fit", async () => {
    available = 100;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    expect(shownRows()).toEqual(TOP_FOLDED);
    openEditorTab(/Items/);

    // A Find hit in Ash Wren's description lands on her row in Entities.
    fireEvent.keyDown(window, { key: 'f', ctrlKey: true });
    await waitFor(() => expect(document.activeElement).toBe(searchWorldField()));
    fireEvent.change(searchWorldField(), { target: { value: 'quillwort' } });
    await waitFor(() => expect(shownRows()).toContain('ash'));
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'eda']);
    // Still the fit's: a resize refits around the held groups and never folds them back.
    resize(1000);
    expect(shownRows()).toEqual(ALL);
    resize(100);
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'eda']);
  });

  it('refits on every resize before the first toggle', () => {
    available = 350;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    resize(1000);
    expect(shownRows()).toEqual(ALL);
    resize(100);
    expect(shownRows()).toEqual(TOP_FOLDED);
    resize(350);
    expect(shownRows()).toEqual(DEEP_FOLDED);
  });

  it('leaves the fold alone on a resize once the author toggles a group', () => {
    available = 350;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    toggle('crew');
    // The fitted folds carry over, so Shepherds, folded with Harbor Crew's level, stays folded.
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'shepherds', 'eda']);
    resize(1000);
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'shepherds', 'eda']);
    resize(100);
    expect(shownRows()).toEqual(['coast', 'crew', 'ash', 'bram', 'cass', 'uplands', 'shepherds', 'eda']);
  });

  it("labels Collapse All for the fitted tree, and a click holds against resizes", () => {
    available = 100;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    // Every group is folded, so the button offers to open them.
    fireEvent.click(screen.getByRole('button', { name: 'Expand all entities' }));
    expect(shownRows()).toEqual(ALL);
    resize(350);
    expect(shownRows()).toEqual(ALL);

    fireEvent.click(screen.getByRole('button', { name: 'Collapse all entities' }));
    expect(shownRows()).toEqual(TOP_FOLDED);
    resize(1000);
    expect(shownRows()).toEqual(TOP_FOLDED);
  });

  it('shows every match while a search is typed, and the fold again once it clears', () => {
    available = 100;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    const filter = screen.getByPlaceholderText('Filter Entities');
    fireEvent.change(filter, { target: { value: 'r' } });
    // The flat match list draws plain rows, none of them the tree's.
    expect(shownRows()).toEqual([]);
    for (const name of ['Ash Wren', 'Bram Tull', 'Cass Morrow']) expect(screen.getByText(name)).toBeInTheDocument();
    fireEvent.change(filter, { target: { value: '' } });
    expect(shownRows()).toEqual(TOP_FOLDED);
  });

  it('fits each tab on its first show, and a tab shown again keeps the fold left there', () => {
    available = 350;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    expect(shownRows()).toEqual(DEEP_FOLDED);
    toggle('shepherds');
    // Items' own tree fits in 350 (40 + 3 × 44), so it opens whole.
    openEditorTab(/Items/);
    expect(shownRows()).toEqual(['gear', 'lamp', 'rope']);
    openEntities();
    expect(shownRows()).toEqual(['coast', 'crew', 'cass', 'uplands', 'shepherds', 'dell', 'eda']);
  });

  it('fits a tree still in the fit again when it shows at another height', () => {
    available = 350;
    renderWorldEditorBench(WORLD, 'advanced');
    openEntities();
    openEditorTab(/Items/);
    available = 1000;
    openEntities();
    expect(shownRows()).toEqual(ALL);
  });

  it('folds Dictionary zones before books, counting the frames that fold with them', () => {
    const entry = (id: string, name: string, position: 'before' | 'after') => ({ id, name, key: [name.toLowerCase()], value: name, position });
    const book = (id: string, name: string) => ({
      id, name, enabled: true, entries: [entry(`${id}-bg`, `${name} Lore`, 'before'), entry(`${id}-fg`, `${name} Rumor`, 'after')],
    });
    const dictionaryWorld = benchEditorWorld({ dictionaries: [book('fen', 'Fen'), book('mire', 'Mire')] } as Partial<World>);
    // Expanded: 40 + 10 rows × 44 + 6 frames × 20 = 600. Zones folded: 40 + 6 × 44 + 2 × 20 = 344. Books: 128.
    available = 400;
    renderWorldEditorBench(dictionaryWorld, 'advanced');
    openEditorTab(/Dictionar/);
    expect(shownRows()).toEqual(['fen', 'fen:before', 'fen:after', 'mire', 'mire:before', 'mire:after']);
  });

  it('counts the rows a virtual list leaves unmounted at its row estimate', () => {
    // 250 crew under Coast > Harbor Crew: past the 200 rows a list draws in full.
    const crew = Array.from({ length: 250 }, (_, i) => entity(`hand${i}`, `Hand ${i}`, 'crew', i));
    const big = benchEditorWorld({
      entityGroups: [{ id: 'coast', name: 'Coast', parentId: null, order: 0 }, { id: 'crew', name: 'Harbor Crew', parentId: 'coast', order: 0 }],
      entities: [...crew, entity('eda', 'Eda Voss', null, 1)],
    } as Partial<World>);
    // The fit sees only the mounted rows in the DOM; the rest of the 253 size the list's box at the estimate.
    let mountedAtMeasure = 0;
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height(this: HTMLElement) {
      if (this.hasAttribute('data-tree-row')) return ROW;
      if (!isViewport(this.parentElement)) return 0;
      mountedAtMeasure = this.querySelectorAll('[data-tree-row]').length;
      return mountedAtMeasure ? FIXED + mountedAtMeasure * (ROW + 4) + (253 - mountedAtMeasure) * 60 : 0;
    });
    // Room for the mounted rows alone, not for all 253.
    available = 3000;
    renderWorldEditorBench(big, 'advanced');
    openEntities();
    expect(mountedAtMeasure).toBeLessThan(253);
    expect(shownRows()).toEqual(['coast', 'crew', 'eda']);
  });
});
