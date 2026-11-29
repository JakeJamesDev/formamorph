import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { renderItemsTab } from '@/test/itemsTabBench';
import { panelWorld } from '@/test/panelBench';
import { blankItem } from '@/lib/items';
import type { Effect, Entity, World } from '@/types';

/** The Items tab's Effects entry, and an item's After Use Effects rows. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

const hero: Entity = {
  id: 'hero', name: 'Hero', locations: [],
  stats: [{ id: 'nerve', name: 'Nerve', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [] }],
} as Entity;
const steady: Effect = {
  id: 'steady', name: 'Steady', description: 'Calm hands.', duration: { kind: 'time', hours: 2 },
  statRows: [{ id: 'r', statId: 'nerve', facet: 'value', amount: 5 }], traitRows: [{ id: 't', traitId: 'brave' }],
};
const world = (over: Partial<World> = {}): World => panelWorld({ entities: [hero], items: [blankItem('tonic', 'Tonic')], ...over } as Partial<World>);

const openEffects = () => fireEvent.click(screen.getByRole('button', { name: 'Select Effects' }));
const openSelect = (label: string, scope: HTMLElement = document.body) =>
  act(() => { fireEvent.keyDown(within(scope).getByRole('combobox', { name: label }), { key: 'Enter' }); });
const pickOption = (label: string, option: string, scope?: HTMLElement) => {
  openSelect(label, scope);
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};

beforeEach(() => { localStorage.clear(); });

describe('the Effects entry', () => {
  it('keeps a world\'s Effects through the editor exactly', () => {
    expect(renderItemsTab(world({ effects: [steady] }), 'advanced').ctx().getWorldData().effects).toEqual([steady]);
  });

  it('leaves a world without Effects unchanged', () => {
    expect(renderItemsTab(world(), 'advanced').ctx().getWorldData()).not.toHaveProperty('effects');
  });

  it('marks an Effect Hidden, keeps it in the world file, and drops the field when unmarked', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'simple');
    openEffects();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hidden' }));
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, hidden: true }]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hidden' }));
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('tells the AI by default, stores the off state, and drops the field when switched back on', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'simple');
    openEffects();
    const tell = () => screen.getByRole('checkbox', { name: 'Tell the AI' });
    expect(tell()).toBeChecked();
    fireEvent.click(tell());
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, tellNarrator: false }]);
    fireEvent.click(tell());
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('reads an untold Effect from a world file', () => {
    const untold = { ...steady, tellNarrator: false as const };
    expect(renderItemsTab(world({ effects: [untold] }), 'simple').ctx().getWorldData().effects).toEqual([untold]);
  });

  it('reads a Hidden Effect from a world file', () => {
    const hidden = { ...steady, hidden: true };
    expect(renderItemsTab(world({ effects: [hidden] }), 'simple').ctx().getWorldData().effects).toEqual([hidden]);
  });

  it('creates an Effect, names it, sets its duration and a stat row', () => {
    const { ctx } = renderItemsTab(world(), 'simple');
    openEffects();
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    expect(ctx().effects).toEqual([expect.objectContaining({ name: 'New Effect', duration: { kind: 'time', hours: 1 } })]);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Steady' } });
    pickOption('Duration', 'Permanent');
    fireEvent.click(screen.getByRole('button', { name: 'Add Stat' }));
    pickOption('Stat', 'Nerve');
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '5' } });
    expect(ctx().effects[0]).toMatchObject({
      name: 'Steady', duration: { kind: 'permanent' }, statRows: [{ statId: 'nerve', facet: 'value', amount: 5 }],
    });
  });

  it('deletes an Effect, and an item applying it loses that row', () => {
    const tonic = { ...blankItem('tonic', 'Tonic'), effectApplies: [{ id: 'a', effectId: 'steady' }] };
    const { ctx } = renderItemsTab(world({ effects: [steady], items: [tonic] }), 'advanced');
    openEffects();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Steady' }));
    expect(ctx().effects).toEqual([]);
    expect(ctx().items[0]).not.toHaveProperty('effectApplies');
  });

  it('adds a tag to an Effect, keeps it through a reload, and drops a repeat in another case', () => {
    const { ctx } = renderItemsTab(world({ effects: [{ ...steady, tags: ['calm'] }] }), 'advanced');
    expect(ctx().effects[0].tags).toEqual(['calm']);
    openEffects();
    const field = screen.getByPlaceholderText('Add tag');
    fireEvent.change(field, { target: { value: 'Poison' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(ctx().effects[0].tags).toEqual(['calm', 'Poison']);
    fireEvent.change(field, { target: { value: 'CALM' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(ctx().effects[0].tags).toEqual(['calm', 'Poison']);
  });

  it('offers a stack mode, with Max Copies under Stack only, and stores nothing for Refresh', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'simple');
    openEffects();
    const pickMode = (name: string) => fireEvent.click(within(screen.getByRole('radiogroup', { name: 'When Applied Again' })).getByRole('radio', { name }));
    /** The field while it shows; outside Stack it only holds its space. */
    const maxCopies = () => (screen.getByTestId('effect-max-copies').classList.contains('invisible') ? null : screen.getByRole('spinbutton', { name: 'Max Copies' }));
    expect(maxCopies()).toBeNull();
    pickMode('Extend');
    expect(ctx().effects[0]).toEqual({ ...steady, stackMode: 'extend' });
    expect(maxCopies()).toBeNull();
    pickMode('Stack');
    fireEvent.change(maxCopies()!, { target: { value: '3' } });
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, stackMode: 'stack', maxCopies: 3 }]);
    fireEvent.change(maxCopies()!, { target: { value: '0' } });
    expect(ctx().effects[0].maxCopies).toBe(1);
    fireEvent.change(maxCopies()!, { target: { value: '' } });
    expect(ctx().effects[0]).toStrictEqual({ ...steady, stackMode: 'stack' });
    fireEvent.change(maxCopies()!, { target: { value: '3' } });
    pickMode('Refresh');
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('reads stack fields from a world file and drops an unusable mode or cap', () => {
    const loaded = (over: object) => renderItemsTab(world({ effects: [{ ...steady, ...over } as Effect] }), 'simple').ctx().effects[0];
    expect(loaded({ stackMode: 'stack', maxCopies: 5 })).toStrictEqual({ ...steady, stackMode: 'stack', maxCopies: 5 });
    cleanup();
    for (const bad of [{ stackMode: 'ignore' }, { stackMode: 'refresh', maxCopies: 2 }]) {
      expect(loaded(bad)).toStrictEqual(steady);
      cleanup();
    }
    for (const maxCopies of [0, 1.5, '2']) {
      expect(loaded({ stackMode: 'stack', maxCopies })).toStrictEqual({ ...steady, stackMode: 'stack' });
      cleanup();
    }
    expect(loaded({ stackMode: 'extend', maxCopies: 2 })).toStrictEqual({ ...steady, stackMode: 'extend' });
  });

  it('drops an Effect record without an id on load', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady, { name: 'Broken' } as Effect] }), 'advanced');
    expect(ctx().effects).toEqual([steady]);
  });
});

describe('an item\'s After Use Effects', () => {
  it('adds a row on the first Effect with the Effect\'s duration, then overrides it', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'advanced');
    fireEvent.click(within(screen.getAllByLabelText('Drag to reorder or nest').map((g) => g.parentElement as HTMLElement)
      .find((r) => within(r).queryByText('Tonic', { exact: true }))!).getByText('Tonic', { exact: true }));
    fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add After Use Effect' }));
    expect(ctx().items[0].effectApplies).toEqual([{ id: expect.any(String), effectId: 'steady' }]);
    pickOption('Duration', 'Hour');
    expect(ctx().items[0].effectApplies?.[0].duration).toEqual({ kind: 'time', hours: 1 });
    pickOption('Duration', 'Effect\'s Duration');
    expect(ctx().items[0].effectApplies?.[0]).not.toHaveProperty('duration');
  });
});
