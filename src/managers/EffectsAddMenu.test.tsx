import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, act } from '@testing-library/react';
import { renderEffectsTab, openEffectFieldsTab } from '@/test/effectsTabBench';
import { panelWorld } from '@/test/panelBench';
import { blankEffect } from '@/lib/effects';
import type { Entity, World } from '@/types';

/** The Effects tab's + menu and its presets. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

const entity = (id: string, name: string, statId: string, statName: string): Entity => ({
  id, name, locations: [], stats: [{ id: statId, name: statName, type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [] }],
} as Entity);
const world = (): World => panelWorld({ entities: [entity('hero', 'Hero', 'nerve', 'Nerve'), entity('wolf', 'Wolf', 'fury', 'Fury')] } as Partial<World>);

const PRESETS = ['Damage over Time', 'Heal over Time', 'Stat Buff', 'Stat Debuff', 'Instant Damage', 'Instant Heal'];
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const menuRows = () => within(screen.getByRole('dialog')).getAllByRole('button').map((b) => b.textContent!.trim());

beforeEach(() => { localStorage.clear(); });

describe('the Effects + menu', () => {
  it('lists a blank Effect and the six presets, with Add Group in Advanced only', () => {
    const { unmount } = renderEffectsTab(world(), 'simple');
    openMenu();
    expect(menuRows()).toEqual(['Add Effect', ...PRESETS]);
    unmount();
    renderEffectsTab(world(), 'advanced');
    openMenu();
    expect(menuRows()).toEqual(['Add Group', 'Add Effect', ...PRESETS]);
  });

  it('offers no preset in a world with no stats', () => {
    renderEffectsTab(panelWorld({}), 'simple');
    openMenu();
    expect(menuRows()).toEqual(['Add Effect']);
  });

  it('asks for a stat grouped by entity, and creates nothing before the pick', () => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    openMenu();
    click('Stat Buff');
    expect(within(screen.getByRole('group', { name: 'Hero' })).getByRole('button', { name: 'Nerve' })).toBeTruthy();
    expect(within(screen.getByRole('group', { name: 'Wolf' })).getByRole('button', { name: 'Fury' })).toBeTruthy();
    expect(ctx().effects).toEqual([]);
    click('Stat Buff'); // the Back row
    expect(menuRows()).toEqual(['Add Effect', ...PRESETS]);
    expect(ctx().effects).toEqual([]);
  });

  it.each([
    ['Damage over Time', 'regen', -1, { kind: 'time', hours: 1 }],
    ['Heal over Time', 'regen', 1, { kind: 'time', hours: 1 }],
    ['Stat Buff', 'value', 5, { kind: 'time', hours: 1 }],
    ['Stat Debuff', 'value', -5, { kind: 'time', hours: 1 }],
    ['Instant Damage', 'value', -5, { kind: 'instant' }],
    ['Instant Heal', 'value', 5, { kind: 'instant' }],
  ] as const)('creates %s on the picked stat as an ordinary Effect, and opens it', (preset, facet, amount, duration) => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    openMenu();
    click(preset);
    click('Fury');
    const [made] = ctx().effects;
    // Exactly a blank Effect's fields plus the row and duration: no preset type is stored.
    expect(made).toStrictEqual({
      ...blankEffect(preset), id: made.id, order: 0, duration,
      modifiers: [{ id: expect.any(String), kind: 'stat', statId: 'fury', facet, amount }],
    });
    expect(screen.getByLabelText('Name')).toHaveValue(preset);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('names the Effect from the search text', () => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    fireEvent.change(screen.getByPlaceholderText('Filter Effects'), { target: { value: 'Snake Venom' } });
    openMenu();
    click('Damage over Time');
    click('Nerve');
    expect(ctx().effects[0].name).toBe('Snake Venom');
  });

  it('edits a preset Effect like any other', () => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    openMenu();
    click('Instant Heal');
    click('Nerve');
    openEffectFieldsTab('Modifiers');
    expect(screen.getByText(/^Modify/)).toHaveTextContent('Modify Nerve by +5.');
    fireEvent.click(screen.getByRole('button', { name: /^Amount:/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '12' } });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Amount' }), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Stat:/ }));
    act(() => { fireEvent.keyDown(screen.getByRole('combobox', { name: 'Facet' }), { key: 'Enter' }); });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Regen' }), { key: 'Enter' });
    expect(ctx().effects[0].modifiers[0]).toMatchObject({ statId: 'nerve', facet: 'regen', amount: 12 });
  });
});
