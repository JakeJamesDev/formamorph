import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { renderEffectsTab, effectTreeRow as treeRow, effectTreeRows } from '@/test/effectsTabBench';
import { renderItemsTab } from '@/test/itemsTabBench';
import { panelWorld } from '@/test/panelBench';
import { footerButton, footerButtons } from '@/test/detailFooter';
import { blankEffect } from '@/lib/effects';
import { effectScriptBoxes } from '@/lib/statCodeTargets';
import { planCodeRename } from '@/lib/statCodeRename';
import { statCodeWorldNames } from '@/lib/statCodeBoxOptions';
import { blankItem } from '@/lib/items';
import type { Effect, EffectGroup, World } from '@/types';

/** Effect groups on the Effects tab, in the world file, and in the lists that name Effects. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

const effect = (id: string, name: string, extra: Partial<Effect> = {}): Effect => ({ ...blankEffect(name), id, ...extra });
const GROUPS: EffectGroup[] = [
  { id: 'debuffs', name: 'Debuffs', parentId: null, order: 0 },
  { id: 'poisons', name: 'Poisons', parentId: 'debuffs', order: 0 },
];
// The list holds Calm first; the tree shows Venom and Curse above it.
const EFFECTS: Effect[] = [
  effect('calm', 'Calm', { order: 1 }),
  effect('curse', 'Curse', { groupId: 'debuffs', order: 1, scripts: [{ id: 'c', timing: 'eachTurn', code: 'return 1;' }] }),
  effect('venom', 'Venom', { groupId: 'poisons', order: 0, scripts: [{ id: 'v', timing: 'eachTurn', code: 'return 2;' }] }),
];
const TREE_ORDER = ['Venom', 'Curse', 'Calm'];
const grouped = (): World => panelWorld({ effects: EFFECTS, effectGroups: GROUPS, items: [blankItem('tonic', 'Tonic')] } as Partial<World>);

const openRow = (name: string) => fireEvent.click(within(treeRow(name)!).getByText(name, { exact: true }));
const listedNames = () => screen.queryAllByRole('button', { name: /^Select / }).map((row) => row.getAttribute('aria-label')!.slice('Select '.length));

beforeEach(() => { localStorage.clear(); });

describe('Effect groups on the Effects tab', () => {
  it('adds a group from the + menu in Advanced, opens its panel and renames it', () => {
    const { ctx } = renderEffectsTab(panelWorld({}), 'advanced');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Group' }));
    expect(ctx().effectGroups).toEqual([{ id: expect.any(String), name: 'New Group', parentId: null, order: 0 }]);
    fireEvent.change(screen.getByDisplayValue('New Group'), { target: { value: 'Blessings' } });
    expect(ctx().getWorldData().effectGroups?.[0].name).toBe('Blessings');
    expect(treeRow('Blessings')).toBeDefined();
  });

  it('places a new Effect after the groups at the root', () => {
    const { ctx } = renderEffectsTab(grouped(), 'advanced');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    expect(ctx().effects.at(-1)).toMatchObject({ name: 'New Effect', order: 2 });
  });

  it('offers no Add Group in Simple, where the world’s groups still show', () => {
    const { ctx } = renderEffectsTab(grouped(), 'simple');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    expect(screen.queryByRole('button', { name: 'Add Group' })).toBeNull();
    expect(ctx().effectGroups).toEqual(GROUPS);
    expect(treeRow('Poisons')).toBeDefined();
  });

  it('draws a group as an organizing row with its direct-child count', () => {
    renderEffectsTab(grouped(), 'advanced');
    expect(treeRow('Debuffs')).toHaveClass('text-muted-foreground');
    // Curse and Poisons; Venom sits one level further down.
    expect(treeRow('Debuffs')!.textContent).toBe('Debuffs2');
    expect(treeRow('Calm')).not.toHaveClass('text-muted-foreground');
  });

  it('shows each tree row’s duration', () => {
    renderEffectsTab(grouped(), 'advanced');
    expect(within(treeRow('Venom')!).getByText('1 h')).toBeTruthy();
    expect(within(treeRow('Poisons')!).queryByText('1 h')).toBeNull();
  });

  it('collapses and expands every group from the toolbar', () => {
    renderEffectsTab(grouped(), 'advanced');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all Effects' }));
    expect(treeRow('Venom')).toBeUndefined();
    expect(treeRow('Calm')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Expand all Effects' }));
    expect(treeRow('Venom')).toBeDefined();
  });

  it('deletes a group from its panel footer, moving its rows into its place', () => {
    const { ctx, selectedId } = renderEffectsTab(grouped(), 'advanced');
    openRow('Debuffs');
    expect(within(treeRow('Debuffs')!).queryByRole('button', { name: /Duplicate|Delete/ })).toBeNull();
    expect(footerButtons()).toEqual(['Delete Group', 'Duplicate']);
    fireEvent.click(footerButton('Delete Group'));
    expect(selectedId()).toBeNull();
    expect(ctx().effectGroups).toEqual([expect.objectContaining({ id: 'poisons', parentId: null })]);
    expect(ctx().effects).toHaveLength(3);
    expect(ctx().effects.find((e) => e.id === 'curse')?.groupId).toBeNull();
    expect(screen.queryByText('Group Name')).toBeNull();
  });

  it('duplicates a group with its Effects from its panel footer, and opens the copy', () => {
    const { ctx } = renderEffectsTab(grouped(), 'advanced');
    openRow('Poisons');
    fireEvent.click(footerButton('Duplicate'));
    expect(ctx().effectGroups.map((g) => g.name)).toEqual(['Debuffs', 'Poisons', 'Poisons (Copy)']);
    expect(ctx().effects.filter((e) => e.name === 'Venom')).toHaveLength(2);
    expect(screen.getByDisplayValue('Poisons (Copy)')).toBeTruthy();
  });

  it('lists search results in tree order, with no group rows and no drag grip', () => {
    renderEffectsTab(grouped(), 'advanced');
    fireEvent.change(screen.getByPlaceholderText('Filter Effects'), { target: { value: 'm' } });
    expect(listedNames()).toEqual(['Venom', 'Calm']);
    expect(screen.queryByLabelText(/Drag to reorder/)).toBeNull();
  });
});

describe('Effect groups in the world file', () => {
  it('keeps nested groups, each Effect’s group and order through an export and a load', () => {
    const first = renderEffectsTab(grouped(), 'advanced');
    const exported = JSON.parse(JSON.stringify(first.ctx().getWorldData())) as World;
    expect(first.ctx().isWorldDirty).toBe(false);
    cleanup();
    const { ctx } = renderEffectsTab(exported, 'advanced');
    expect(ctx().getWorldData().effectGroups).toEqual(GROUPS);
    expect(ctx().getWorldData().effects).toEqual(EFFECTS);
  });

  it('opens a world without groups with every Effect at the top level, in its order, and adds nothing to it', () => {
    const plain = [effect('b', 'Bravo'), effect('a', 'Alpha')];
    const { ctx } = renderEffectsTab(panelWorld({ effects: plain } as Partial<World>), 'advanced');
    expect(effectTreeRows()).toEqual([treeRow('Bravo'), treeRow('Alpha')]);
    expect(ctx().getWorldData()).not.toHaveProperty('effectGroups');
    expect(ctx().getWorldData().effects).toStrictEqual(plain);
  });
});

describe('author-facing Effect lists', () => {
  it('offers an item’s Effect rows in tree order', () => {
    renderItemsTab(grouped(), 'advanced');
    openRow('Tonic');
    fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Modifiers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    fireEvent.click(screen.getByRole('button', { name: /^After Use/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    fireEvent.click(within(screen.getByRole('region', { name: 'After Use' })).getByRole('button', { name: /^Effect:/ }));
    act(() => { fireEvent.keyDown(screen.getByRole('combobox', { name: 'Effect' }), { key: 'Enter' }); });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(TREE_ORDER);
    expect(screen.getByRole('combobox', { name: 'Effect', hidden: true })).toHaveTextContent('Venom');
  });

  it('names Effects to script boxes in tree order', () => {
    const names = statCodeWorldNames({ playStats: [], playEntities: [], traits: [], traitGroups: [], placeholders: [], effects: EFFECTS, effectGroups: GROUPS });
    expect(names.effects.map((e) => e.name)).toEqual(TREE_ORDER);
  });

  it('lists a rename’s Effect scripts in tree order', () => {
    const scripts = [{ id: 's', timing: 'eachTurn' as const, code: 'return stats.Gust.value;' }];
    const plan = planCodeRename({
      root: 'stats', oldName: 'Gust', newName: 'Gale', otherNames: [],
      stats: [], traits: [], entities: [], placeholders: { list: [] },
      effects: EFFECTS.map((e) => (e.id === 'calm' || e.id === 'venom' ? { ...e, scripts } : e)), effectGroups: GROUPS,
    } as unknown as Parameters<typeof planCodeRename>[0]);
    expect(plan?.edits.map((edit) => edit.name)).toEqual(['Venom', 'Calm']);
  });

  it('walks Effect scripts in tree order', () => {
    expect(effectScriptBoxes({ effects: EFFECTS, effectGroups: GROUPS }).map((box) => box.effect.name)).toEqual(['Venom', 'Curse']);
  });
});
