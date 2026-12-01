import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { benchEditorWorld, renderWorldEditorBench, searchWorldField } from '@/test/worldEditorBench';
import { effectTreeRow, selectEffectRow } from '@/test/effectsTabBench';
import { blankItem } from '@/lib/items';
import type { CodeCardNavigation } from '@/lib/codeCardNavigation';
import type { CodeUse } from '@/lib/codeUses';
import type { Effect, World } from '@/types';

/** The Effects tab in the World Editor: where it sits, and every path that lands on an Effect. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

interface BoxProps { value: string; ariaLabel: string; navigation?: CodeCardNavigation; revealLine?: number }

// CodeMirror arrives on its own chunk; a plain field stands in for it and records what each box was handed.
const boxes = vi.hoisted(() => new Map<string, BoxProps>());
vi.mock('@/components/prompt/CodeArea', () => ({
  CodeArea: (props: BoxProps) => {
    boxes.set(props.ariaLabel, props);
    return <textarea aria-label={props.ariaLabel} value={props.value} readOnly />;
  },
}));

const effect = (id: string, name: string, extra: Partial<Effect> = {}): Effect =>
  ({ id, name, description: '', duration: { kind: 'permanent' }, statRows: [], traitRows: [], ...extra });
const WORLD: World = benchEditorWorld({
  items: [blankItem('tonic', 'Tonic')],
  effects: [
    effect('calm', 'Calm', { scripts: [{ id: 'hush', timing: 'eachTurn', code: 'return 1;' }] }),
    effect('venom', 'Venom', { description: 'Burning veins.', scripts: [{ id: 'tick', timing: 'eachTurn', code: '// first\nstats.Gust.value -= 1;' }] }),
  ],
} as Partial<World>);

const sections = () => within(screen.getByRole('tablist', { name: 'Editor Sections' }));
const openSection = (name: string) => fireEvent.mouseDown(sections().getByRole('tab', { name: new RegExp(`^${name}`) }));
const selectedSection = () => sections().getByRole('tab', { selected: true }).textContent;
const effectFields = () => within(screen.getByRole('tablist', { name: 'Effect Fields' }));
const selectedEffectTab = () => effectFields().getByRole('tab', { selected: true }).textContent;
const nameField = () => screen.getByLabelText('Name') as HTMLInputElement;

const realScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  localStorage.clear();
  boxes.clear();
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { Element.prototype.scrollIntoView = realScroll; });

describe('the Items tab', () => {
  it('leaves the Items list without an Effects row', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openSection('Items');
    expect(screen.getByRole('button', { name: 'Select Currencies' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select Effects' })).toBeNull();
  });
});

describe('a path to an Effect', () => {
  it('opens the Effects tab from an item’s Add menu in a world with no Effects', () => {
    renderWorldEditorBench({ ...WORLD, effects: [] }, 'advanced');
    openSection('Items');
    fireEvent.click(screen.getByText('Tonic', { exact: true }));
    fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Modifiers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    fireEvent.click(screen.getByRole('button', { name: /^After Use/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Effects' }));
    expect(selectedSection()).toBe('Effects');
  });

  it('lands a Find All Uses row on the Effect’s Scripts tab, at the line', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openSection('Effects');
    selectEffectRow('Calm');
    fireEvent.mouseDown(effectFields().getByRole('tab', { name: 'Scripts' }));
    const goToUse = [...boxes.values()][0]?.navigation?.goToUse;
    expect(goToUse, 'the box has Find All Uses').toBeTypeOf('function');
    // So the Scripts tab the row lands on is its own doing.
    fireEvent.mouseDown(effectFields().getByRole('tab', { name: 'Profile' }));
    openSection('Items');
    boxes.clear();
    const use = { entityId: null, rowId: 'venom', effect: true, timing: 'eachTurn', scriptId: 'tick', line: 2 } as CodeUse;
    act(() => goToUse!(use));
    expect(selectedSection()).toBe('Effects');
    await waitFor(() => expect(selectedEffectTab()).toBe('Scripts'));
    await waitFor(() => expect([...boxes.values()].find((box) => box.value.startsWith('// first'))?.revealLine).toBe(2));
  });

  it('returns to the Effects tab on undo of an Effect edit', async () => {
    const bench = renderWorldEditorBench(WORLD, 'advanced');
    openSection('Effects');
    selectEffectRow('Venom');
    fireEvent.change(nameField(), { target: { value: 'Venom II' } });
    openSection('Items');
    act(() => bench.history().undo());
    expect(bench.ctx().effects.map((e) => e.name)).toContain('Venom');
    await waitFor(() => expect(selectedSection()).toBe('Effects'));
  });

  it('finds an Effect group by name, opens it and its closed parent', async () => {
    renderWorldEditorBench({
      ...WORLD,
      effectGroups: [
        { id: 'debuffs', name: 'Debuffs', parentId: null, order: 0 },
        { id: 'poisons', name: 'Toxin Shelf', parentId: 'debuffs', order: 0 },
      ],
    }, 'advanced');
    openSection('Effects');
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all Effects' }));
    expect(screen.queryByText('Toxin Shelf')).toBeNull();
    openSection('Overview');
    fireEvent.change(searchWorldField(), { target: { value: 'Toxin' } });
    await waitFor(() => expect(selectedSection()).toBe('Effects'));
    await waitFor(() => expect(screen.getByDisplayValue('Toxin Shelf')).toBeTruthy());
    await waitFor(() => expect(effectTreeRow('Toxin Shelf')).toBeDefined());
  });

  it('returns to the Effects tab on undo of a group edit', async () => {
    const bench = renderWorldEditorBench({ ...WORLD, effectGroups: [{ id: 'debuffs', name: 'Debuffs', parentId: null, order: 0 }] }, 'advanced');
    openSection('Effects');
    fireEvent.click(screen.getByText('Debuffs', { exact: true }));
    fireEvent.change(screen.getByDisplayValue('Debuffs'), { target: { value: 'Curses' } });
    openSection('Items');
    act(() => bench.history().undo());
    expect(bench.ctx().effectGroups.map((g) => g.name)).toEqual(['Debuffs']);
    await waitFor(() => expect(selectedSection()).toBe('Effects'));
  });

  it('opens the right Effect and tab for a find bar hit', async () => {
    renderWorldEditorBench(WORLD, 'advanced');
    openSection('Effects');
    selectEffectRow('Calm');
    fireEvent.mouseDown(effectFields().getByRole('tab', { name: 'Changes' }));
    openSection('Overview');
    fireEvent.change(searchWorldField(), { target: { value: 'Burning veins' } });
    await waitFor(() => expect(selectedSection()).toBe('Effects'));
    await waitFor(() => expect(selectedEffectTab()).toBe('Profile'));
    expect(nameField().value).toBe('Venom');
    fireEvent.change(searchWorldField(), { target: { value: 'Gust.value' } });
    await waitFor(() => expect(selectedEffectTab()).toBe('Scripts'));
  });
});
