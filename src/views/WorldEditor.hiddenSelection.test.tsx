import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, screen, fireEvent } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** A selection the world changes under: its tab need not be the open one. */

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

const entity = (id: string, name: string, placeholders: { id: string; name: string }[] = []) => ({
  id, name, playerDescription: '', aiDescription: '', locations: [],
  placeholders: placeholders.map((p) => ({ ...p, values: [] })),
});

const WORLD: World = benchEditorWorld({
  entities: [entity('molly', 'Molly', [{ id: 'eyes', name: 'Eyes' }]), entity('odd', 'Odd Wick')],
  effects: [{ id: 'burn', name: 'Burn', duration: { kind: 'instant' }, order: 0 }],
  skills: [{ id: 'swim', name: 'Swim', target: { kind: 'self' }, order: 0 }],
} as unknown as Partial<World>);

beforeEach(() => { localStorage.clear(); });

type Ctx = ReturnType<ReturnType<typeof renderWorldEditorBench>['ctx']>;

describe('an item deleted while its tab is hidden', () => {
  // The same item comes back, so only a selection cleared in between leaves the tab with none.
  it.each<[string, RegExp, string, string, (ctx: Ctx) => void, (ctx: Ctx, world: World) => void]>([
    ['entity', /Entities/, 'Molly', 'Entity Fields', (ctx) => ctx.removeEntity('molly'), (ctx, w) => ctx.setEntities(w.entities)],
    ['effect', /Effects/, 'Burn', 'Effect Fields', (ctx) => ctx.removeEffect('burn'), (ctx, w) => ctx.setEffects(w.effects!)],
    ['skill', /Skills/, 'Swim', 'Skill Fields', (ctx) => ctx.removeSkill('swim'), (ctx, w) => ctx.setSkills(w.skills!)],
  ])('clears the %s selection', (_kind, tab, name, fields, remove, restore) => {
    const { ctx } = renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(tab);
    fireEvent.click(screen.getAllByText(name)[0]);
    expect(screen.getByRole('tablist', { name: fields })).toBeInTheDocument();

    openEditorTab(/Stats/);
    act(() => remove(ctx()));
    act(() => restore(ctx(), WORLD));
    openEditorTab(tab);
    expect(screen.queryByRole('tablist', { name: fields })).toBeNull();
  });
});

describe('a selected placeholder moved between owners', () => {
  /** Eyes leaves Molly for the world list, in one batch over two lists. */
  const moveEyes = (ctx: Ctx) => {
    const eyes = WORLD.entities[0].placeholders![0];
    ctx.addPlaceholder(eyes);
    ctx.editEntity('molly', (e) => ({ ...e, placeholders: [] }));
  };

  const select = () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(/Placeholders/);
    fireEvent.change(screen.getByPlaceholderText('Filter Placeholders'), { target: { value: 'Eyes' } });
    fireEvent.click(screen.getByRole('button', { name: 'Select Molly › Eyes' }));
    expect(screen.getAllByDisplayValue('Eyes').length).toBeGreaterThan(0);
    return bench;
  };

  it('stays selected on the open tab', () => {
    const { ctx } = select();
    act(() => moveEyes(ctx()));
    expect(screen.getAllByDisplayValue('Eyes').length).toBeGreaterThan(0);
  });

  it('stays selected on a hidden tab', () => {
    const { ctx } = select();
    openEditorTab(/Stats/);
    act(() => moveEyes(ctx()));
    openEditorTab(/Placeholders/);
    expect(screen.getAllByDisplayValue('Eyes').length).toBeGreaterThan(0);
  });
});
