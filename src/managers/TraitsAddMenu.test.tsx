import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { panelWorld } from '@/test/panelBench';
import { renderTraitsTab } from '@/test/traitsTabBench';
import type { World } from '@/types';

/** The Traits tab's faster authoring: the + menu's add-to-entity drill-in and the link button's flyout. */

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

// Entities tab: Heroes (Albus, who links Paladin; Mira; City Guard (Tomas)), Vex, then Wanderer, the Custom
// Persona entity. Brave sits at the top level.
const WORLD: World = panelWorld({
  entities: [
    { id: 'e-vex', name: 'Vex', groupId: null, order: 1 },
    { id: 'e-you', name: 'Wanderer', customPersona: true, groupId: null, order: 2 },
    { id: 'e-mira', name: 'Mira', groupId: 'g-heroes', order: 1 },
    { id: 'e-tomas', name: 'Tomas', groupId: 'g-guard', order: 0 },
    {
      id: 'e-albus', name: 'Albus', groupId: 'g-heroes', order: 0,
      traits: [{ id: 't-oath', name: 'Oath', modifiers: [], groupId: null, order: 0 }],
      traitLinks: [{ id: 'l-paladin', originalId: 't-paladin', kind: 'trait', originalName: 'Paladin', groupId: null, order: 1 }],
    },
  ],
  entityGroups: [{ id: 'g-heroes', name: 'Heroes', parentId: null, order: 0 }, { id: 'g-guard', name: 'City Guard', parentId: 'g-heroes', order: 2 }],
  traits: [
    { id: 't-brave', name: 'Brave', modifiers: [], groupId: null, order: 1 },
    { id: 't-paladin', name: 'Paladin', modifiers: [], groupId: 'g-blueprints', order: 0 },
  ],
  traitGroups: [{ id: 'g-blueprints', name: 'Blueprints', parentId: null, order: 0, system: 'blueprints' }],
} as Partial<World>);

const openTraitTab = (name: string) =>
  fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Trait Fields' })).getByRole('tab', { name }));
const openAddMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Add to Traits' }));
const menuButton = (name: string) => screen.queryByRole('button', { name });

/** A tree row found by its drag grip, so the panel's own copy of the name never matches. */
const treeRow = (name: string) => screen.queryAllByLabelText('Drag to reorder or nest')
  .map((grip) => grip.parentElement as HTMLElement)
  .find((row) => within(row).queryByText(name, { exact: true }));

/** A flyout level's rows in order: `#` marks a group that opens a level, `✓` a held owner. */
const flyoutRows = (label: string) => [...screen.getByRole('group', { name: label }).children].map((row) =>
  `${row.querySelector('.lucide-chevron-right') ? '#' : ''}${row.getAttribute('aria-disabled') === 'true' ? '✓' : ''}${row.textContent}`);
const flyoutRow = (label: string, name: string) => within(screen.getByRole('group', { name: label })).getByRole('button', { name });

beforeEach(() => { localStorage.clear(); });

describe('the + menu', () => {
  it('offers both drill-ins in Advanced', () => {
    renderTraitsTab(WORLD, 'advanced');
    openAddMenu();
    expect(menuButton('Add Trait')).toBeInTheDocument();
    expect(menuButton('Add Trait to Entity')).toBeInTheDocument();
    expect(menuButton('Add Group to Entity')).toBeInTheDocument();
  });

  it('adds a trait in one click in Basic, even with entities to offer', () => {
    const { ctx } = renderTraitsTab(WORLD, 'simple');
    openAddMenu();
    expect(menuButton('Add Trait to Entity')).toBeNull();
    expect(ctx().traits.map((t) => t.name)).toContain('New Trait');
  });

  it('adds an owned trait to an entity with no node, which gets one with the new row selected', () => {
    const { ctx } = renderTraitsTab(WORLD, 'advanced');
    expect(treeRow('Mira')).toBeUndefined();
    openAddMenu();
    fireEvent.click(menuButton('Add Trait to Entity')!);
    // The Custom Persona entity is an ordinary entity, so the add list offers it in its place.
    expect(flyoutRows('Entities')).toEqual(['#Heroes', 'Vex', 'Wanderer']);
    fireEvent.click(flyoutRow('Entities', 'Heroes'));
    expect(flyoutRows('Entities')).toEqual(['Albus', 'Mira', '#City Guard']);
    fireEvent.click(flyoutRow('Entities', 'Mira'));

    const mira = ctx().entities.find((e) => e.id === 'e-mira')!;
    expect(mira.traits).toEqual([expect.objectContaining({ name: 'New Trait', groupId: null, order: 0 })]);
    expect(treeRow('Mira')).toBeDefined();
    expect(treeRow('New Trait')).toHaveAttribute('data-editor-row-selected');
    expect(screen.getByText(/Owned by/)).toHaveTextContent('Owned by Mira');
    expect(screen.queryByRole('group', { name: 'Entities' })).toBeNull();
  });

  it('adds an owned group in Advanced, revealing it inside a collapsed entity node', () => {
    const { ctx } = renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Albus')!).getByRole('button', { name: 'Collapse entity' }));
    expect(treeRow('Oath')).toBeUndefined();
    openAddMenu();
    fireEvent.click(menuButton('Add Group to Entity')!);
    fireEvent.click(flyoutRow('Entities', 'Heroes'));
    fireEvent.click(flyoutRow('Entities', 'Albus'));

    // It follows Oath and the Paladin link at Albus's top level.
    expect(ctx().entities.find((e) => e.id === 'e-albus')!.traitGroups)
      .toEqual([expect.objectContaining({ name: 'New Group', parentId: null, order: 2 })]);
    expect(treeRow('New Group')).toHaveAttribute('data-editor-row-selected');
    expect(treeRow('Oath')).toBeDefined();
  });

  it('goes back one level at a time, from a nested group to the menu', () => {
    renderTraitsTab(WORLD, 'advanced');
    openAddMenu();
    fireEvent.click(menuButton('Add Trait to Entity')!);
    fireEvent.click(flyoutRow('Entities', 'Heroes'));
    fireEvent.click(flyoutRow('Entities', 'City Guard'));
    expect(flyoutRows('Entities')).toEqual(['Tomas']);
    fireEvent.click(menuButton('City Guard')!);
    expect(flyoutRows('Entities')).toEqual(['Albus', 'Mira', '#City Guard']);
    fireEvent.click(menuButton('Heroes')!);
    expect(flyoutRows('Entities')).toEqual(['#Heroes', 'Vex', 'Wanderer']);
    fireEvent.click(menuButton('Add Trait to Entity')!);
    expect(menuButton('Add Blueprints Group')).toBeNull();
    expect(menuButton('Add Group to Entity')).toBeInTheDocument();
  });
});

describe('the link button', () => {
  const openLinkFlyout = () => fireEvent.click(screen.getByRole('button', { name: 'Link To…' }));

  it('lists entities by group with the Custom Persona entity marked, and owners that have the original checked and disabled', () => {
    const { ctx } = renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Paladin')!).getByText('Paladin'));
    openLinkFlyout();
    expect(flyoutRows('Link To')).toEqual(['#Heroes', 'Vex', 'Wanderer']);
    expect(flyoutRow('Link To', 'Wanderer').querySelector('.lucide-circle-user-round')).not.toBeNull();
    expect(flyoutRow('Link To', 'Vex').querySelector('.lucide-circle-user-round')).toBeNull();
    fireEvent.click(flyoutRow('Link To', 'Heroes'));
    expect(flyoutRows('Link To')).toEqual(['✓Albus', 'Mira', '#City Guard']);
    expect(flyoutRow('Link To', 'Albus')).toHaveAttribute('aria-pressed', 'true');
    expect(flyoutRow('Link To', 'Albus')).toHaveAttribute('aria-description', 'Already links Paladin');
    expect(flyoutRow('Link To', 'Mira')).not.toHaveAttribute('aria-description');

    // A refused row stays focusable and a click on it changes nothing.
    flyoutRow('Link To', 'Albus').focus();
    expect(flyoutRow('Link To', 'Albus')).toHaveFocus();
    fireEvent.click(flyoutRow('Link To', 'Albus'));
    expect(ctx().entities.find((e) => e.id === 'e-albus')!.traitLinks).toHaveLength(1);

    // A pick links through the drag's path; the flyout stays open with the new owner checked.
    fireEvent.click(flyoutRow('Link To', 'Mira'));
    expect(ctx().entities.find((e) => e.id === 'e-mira')!.traitLinks).toEqual([
      expect.objectContaining({ originalId: 't-paladin', kind: 'trait', groupId: null, order: 0 }),
    ]);
    expect(flyoutRows('Link To')).toEqual(['✓Albus', '✓Mira', '#City Guard']);

    fireEvent.click(menuButton('Heroes')!);
    fireEvent.click(flyoutRow('Link To', 'Wanderer'));
    expect(ctx().entities.find((e) => e.id === 'e-you')!.traitLinks).toEqual([expect.objectContaining({ originalId: 't-paladin', order: 0 })]);
    expect(flyoutRows('Link To')).toEqual(['#Heroes', 'Vex', '✓Wanderer']);
  });

  it('is absent on a top-level trait, since only Blueprints items link (Q1)', () => {
    renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Brave')!).getByText('Brave'));
    expect(screen.queryByRole('button', { name: 'Link To…' })).not.toBeInTheDocument();
    fireEvent.click(within(treeRow('Paladin')!).getByText('Paladin'));
    expect(screen.getByRole('button', { name: 'Link To…' })).toBeInTheDocument();
  });

  it('is absent on a selected link, which offers Edit Blueprint for its original', () => {
    renderTraitsTab(WORLD, 'advanced');
    const link = screen.getAllByLabelText('Drag to reorder or nest')
      .map((grip) => grip.parentElement as HTMLElement)
      .find((row) => within(row).queryByRole('button', { name: 'Open Paladin' }))!;
    fireEvent.click(within(link).getByText('Paladin'));
    expect(screen.getByText(/Linked from/)).toBeInTheDocument();
    expect(menuButton('Link To…')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Edit Blueprint' }));
    openLinkFlyout();
    fireEvent.click(flyoutRow('Link To', 'Heroes'));
    expect(flyoutRows('Link To')).toEqual(['✓Albus', 'Mira', '#City Guard']);
  });

  it('sits below every panel tab, not only Details', () => {
    renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Paladin')!).getByText('Paladin'));
    // Frozen: the button is outside every scroll viewport, so the tab content scrolls under it.
    expect(menuButton('Link To…')!.closest('[data-radix-scroll-area-viewport]')).toBeNull();
    for (const tab of ['Modifiers', 'Pins']) {
      openTraitTab(tab);
      openLinkFlyout();
      expect(flyoutRows('Link To')).toEqual(['#Heroes', 'Vex', 'Wanderer']);
      fireEvent.keyDown(screen.getByRole('group', { name: 'Link To' }), { key: 'Escape' });
      expect(screen.queryByRole('group', { name: 'Link To' })).toBeNull();
    }
  });

  it('stays off a selected link on a non-Details tab, with the Linked-from line left on Details', () => {
    renderTraitsTab(WORLD, 'advanced');
    const link = screen.getAllByLabelText('Drag to reorder or nest')
      .map((grip) => grip.parentElement as HTMLElement)
      .find((row) => within(row).queryByRole('button', { name: 'Open Paladin' }))!;
    fireEvent.click(within(link).getByText('Paladin'));
    openTraitTab('Modifiers');
    expect(screen.queryByText(/Linked from/)).toBeNull();
    expect(menuButton('Link To…')).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit Blueprint' })).toBeInTheDocument();
  });

  it('never shows on a non-Details tab in Basic or on an owned trait', () => {
    const { unmount } = renderTraitsTab(WORLD, 'simple');
    fireEvent.click(within(treeRow('Brave')!).getByText('Brave'));
    openTraitTab('Modifiers');
    expect(menuButton('Link To…')).toBeNull();
    unmount();

    renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Oath')!).getByText('Oath'));
    openTraitTab('Pins');
    expect(menuButton('Link To…')).toBeNull();
  });

  it('never shows in Basic, on an owned trait, or on Blueprints', () => {
    const { unmount } = renderTraitsTab(WORLD, 'simple');
    fireEvent.click(within(treeRow('Brave')!).getByText('Brave'));
    expect(menuButton('Link To…')).toBeNull();
    unmount();

    renderTraitsTab(WORLD, 'advanced');
    fireEvent.click(within(treeRow('Oath')!).getByText('Oath'));
    expect(screen.getByText(/Owned by/)).toBeInTheDocument();
    expect(menuButton('Link To…')).toBeNull();
    fireEvent.click(within(treeRow('Blueprints')!).getByText('Blueprints'));
    expect(menuButton('Link To…')).toBeNull();
  });
});
