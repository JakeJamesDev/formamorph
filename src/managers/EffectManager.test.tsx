import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, act, cleanup } from '@testing-library/react';
import { renderEffectsTab, openEffectFieldsTab, effectTreeRow, effectTreeRows, selectEffectRow as selectEffect } from '@/test/effectsTabBench';
import { renderItemsTab } from '@/test/itemsTabBench';
import { panelWorld } from '@/test/panelBench';
import { blankItem } from '@/lib/items';
import { effectTabForField } from '@/views/effectPanelTabs';
import { effectsInTabOrder } from '@/lib/effectGroupTree';
import type { DragEndEvent } from '@dnd-kit/core';
import type { Effect, EffectModifierRow, Entity, Item, World } from '@/types';
import { bodyFixture } from '@/test/bodyFixture';

/** The Effects tab's list and Effect panel, and an item's After Use Effects rows. */

vi.mock('../services/WorldStorageService', () => ({
  default: { initialize: vi.fn(), getWorldMetadata: vi.fn().mockResolvedValue([]), storeWorld: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('@/lib/jsonFileWorkerUtils', () => ({ serializeJsonBlob: vi.fn(), parseJsonText: vi.fn(), terminateWorker: vi.fn() }));
vi.mock('react-toastify', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() }, ToastContainer: () => null }));

// dnd-kit's pointer path needs layout jsdom does not have, so a drop is played through the context's own
// `onDragEnd`; the list still renders through the real context.
const drops = vi.hoisted(() => ({ last: null as ((event: DragEndEvent) => void) | null }));
vi.mock('@/components/dnd/EditorDndContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/dnd/EditorDndContext')>();
  return {
    ...actual,
    EditorDndContext: (props: Parameters<typeof actual.EditorDndContext>[0]) => {
      drops.last = props.onDragEnd ?? null;
      return <actual.EditorDndContext {...props} />;
    },
  };
});

const hero: Entity = {
  id: 'hero', name: 'Hero', locations: [],
  stats: [{ id: 'nerve', name: 'Nerve', type: 'number', description: '', min: 0, max: 100, regen: 0, descriptors: [] }],
} as Entity;
const steady: Effect = {
  id: 'steady', name: 'Steady', description: 'Calm hands.', duration: { kind: 'time', hours: 2 },
  modifiers: [{ id: 'r', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }, { id: 't', kind: 'trait', traitId: 'brave' }],
};
const venom: Effect = { id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [] };
const world = (over: Partial<World> = {}): World => panelWorld({ entities: [hero], items: [blankItem('tonic', 'Tonic')], ...over } as Partial<World>);

const listedNames = () => screen.queryAllByRole('button', { name: /^Select / }).map((row) => row.getAttribute('aria-label')!.slice('Select '.length));
const openSelect = (label: string, scope: HTMLElement = document.body) =>
  act(() => { fireEvent.keyDown(within(scope).getByRole('combobox', { name: label }), { key: 'Enter' }); });
const pickOption = (label: string, option: string, scope?: HTMLElement) => {
  openSelect(label, scope);
  fireEvent.keyDown(screen.getByRole('option', { name: option }), { key: 'Enter' });
};
const openAddMenu = () => fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
const addModifier = (kind: string) => {
  openAddMenu();
  fireEvent.click(screen.getByRole('button', { name: `Add ${kind}` }));
};
const panelTabs = () => within(screen.getByRole('tablist', { name: 'Effect Fields' })).getAllByRole('tab').map((t) => t.textContent);

beforeEach(() => { localStorage.clear(); });

describe('the Effects list', () => {
  it('lists each Effect with its duration', () => {
    renderEffectsTab(world({ effects: [steady, venom] }), 'simple');
    expect(effectTreeRows()).toEqual([effectTreeRow('Steady'), effectTreeRow('Venom')]);
    expect(within(effectTreeRow('Steady')!).getByText('2 h')).toBeTruthy();
    expect(within(effectTreeRow('Venom')!).getByText('Until Removed')).toBeTruthy();
  });

  it('labels an Instant Effect', () => {
    renderEffectsTab(world({ effects: [{ ...venom, duration: { kind: 'instant' } }] }), 'simple');
    expect(within(effectTreeRow('Venom')!).getByText('Instant')).toBeTruthy();
  });

  it('adds an Effect and selects it at once', () => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    expect(ctx().effects).toEqual([expect.objectContaining({ name: 'New Effect', duration: { kind: 'time', hours: 1 } })]);
    expect(screen.getByLabelText('Name')).toHaveValue('New Effect');
  });

  it('duplicates an Effect right after it, with fresh row ids, and selects the copy', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady, venom] }), 'simple');
    fireEvent.click(screen.getAllByRole('button', { name: 'Duplicate' })[0]);
    expect(ctx().effects.map((e) => e.name)).toEqual(['Steady', 'Steady (Copy)', 'Venom']);
    const copy = ctx().effects[1];
    expect(copy.id).not.toBe('steady');
    expect(copy.modifiers[0]).toMatchObject({ statId: 'nerve', amount: 5 });
    expect(copy.modifiers[0].id).not.toBe('r');
    expect(copy.modifiers[1].id).not.toBe('t');
    expect(screen.getByLabelText('Name')).toHaveValue('Steady (Copy)');
  });

  it('deletes an Effect, and an item applying it loses that row', () => {
    const tonic: Item = { ...blankItem('tonic', 'Tonic'), modifiers: [{ id: 'a', kind: 'effect', effectId: 'steady', when: 'used' }] };
    const { ctx } = renderEffectsTab(world({ effects: [steady], items: [tonic] }), 'advanced');
    selectEffect('Steady');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(ctx().effects).toEqual([]);
    expect(ctx().items[0].modifiers).toEqual([]);
    expect(screen.queryByLabelText('Name')).toBeNull();
  });

  it('moves an Effect to where it is dropped', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady, venom] }), 'simple');
    act(() => drops.last!({ active: { id: 'venom' }, over: { id: 'steady' } } as DragEndEvent));
    // The tree writes sibling order; the world's list keeps its own.
    expect(effectsInTabOrder(ctx().effectGroups, ctx().effects).map((e) => e.id)).toEqual(['venom', 'steady']);
    expect(effectTreeRows()).toEqual([effectTreeRow('Venom'), effectTreeRow('Steady')]);
  });

  it('filters the list by name', () => {
    renderEffectsTab(world({ effects: [steady, venom] }), 'simple');
    fireEvent.change(screen.getByPlaceholderText('Filter Effects'), { target: { value: 'ven' } });
    expect(listedNames()).toEqual(['Venom']);
  });
});

describe('the Effect panel', () => {
  it('splits the fields into Profile, Modifiers and Scripts, with Scripts in Advanced only', () => {
    renderEffectsTab(world({ effects: [steady] }), 'advanced');
    selectEffect('Steady');
    expect(panelTabs()).toEqual(['Profile', 'Modifiers', 'Scripts']);
    for (const label of ['Name', 'Description', 'Max Copies']) expect(screen.getByLabelText(label)).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Hidden' })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'When Applied Again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add a modifier…' })).toBeNull();
    openEffectFieldsTab('Modifiers');
    expect(screen.getByRole('button', { name: 'Add a modifier…' })).toBeTruthy();
    expect(screen.queryByLabelText('Name')).toBeNull();
    cleanup();
    renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    expect(panelTabs()).toEqual(['Profile', 'Modifiers']);
  });

  it('keeps the chosen tab when another Effect is selected', () => {
    renderEffectsTab(world({ effects: [steady, venom] }), 'simple');
    selectEffect('Steady');
    openEffectFieldsTab('Modifiers');
    selectEffect('Venom');
    expect(within(screen.getByRole('tablist', { name: 'Effect Fields' })).getByRole('tab', { selected: true })).toHaveTextContent('Modifiers');
  });
});

describe('an Effect\'s fields', () => {
  it('keeps a world\'s Effects through the editor exactly', () => {
    expect(renderEffectsTab(world({ effects: [steady] }), 'advanced').ctx().getWorldData().effects).toEqual([steady]);
  });

  it('leaves a world without Effects unchanged', () => {
    expect(renderEffectsTab(world(), 'advanced').ctx().getWorldData()).not.toHaveProperty('effects');
  });

  it('marks an Effect Hidden, keeps it in the world file, and drops the field when unmarked', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hidden' }));
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, hidden: true }]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hidden' }));
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('tells the AI by default, stores the off state, and drops the field when switched back on', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    const tell = () => screen.getByRole('checkbox', { name: 'Tell the AI' });
    expect(tell()).toBeChecked();
    fireEvent.click(tell());
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, tellNarrator: false }]);
    fireEvent.click(tell());
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('keeps an Effect Separate by Source, and drops the field when unchecked', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Separate by Source' }));
    expect(ctx().getWorldData().effects).toEqual([{ ...steady, perSource: true }]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Separate by Source' }));
    expect(ctx().getWorldData().effects).toStrictEqual([steady]);
  });

  it('offers an Instant duration', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    pickOption('Duration', 'Instant');
    expect(ctx().effects[0].duration).toEqual({ kind: 'instant' });
    expect(screen.queryByRole('spinbutton', { name: 'Duration Amount' })).toBeNull();
  });

  it('reads an untold Effect from a world file', () => {
    const untold = { ...steady, tellNarrator: false as const };
    expect(renderEffectsTab(world({ effects: [untold] }), 'simple').ctx().getWorldData().effects).toEqual([untold]);
  });

  it('reads a Hidden Effect from a world file', () => {
    const hidden = { ...steady, hidden: true };
    expect(renderEffectsTab(world({ effects: [hidden] }), 'simple').ctx().getWorldData().effects).toEqual([hidden]);
  });

  it('keeps the caret in the middle of the text while the author types there', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
    const field = screen.getByLabelText<HTMLTextAreaElement>('Description');
    const setText = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    // As a browser does: the text and the caret change, then the event fires.
    const type = (letter: string) => {
      const at = field.selectionStart;
      setText.call(field, field.value.slice(0, at) + letter + field.value.slice(at));
      field.setSelectionRange(at + 1, at + 1);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    field.focus();
    field.setSelectionRange(5, 5);
    act(() => { type('l'); type('y'); });
    expect(field).toHaveValue('Calm lyhands.');
    expect(field.selectionStart).toBe(7);
    expect(ctx().effects[0].description).toBe(field.value);
  });

  it('names a new Effect, sets its duration and a stat row', () => {
    const { ctx } = renderEffectsTab(world(), 'simple');
    fireEvent.click(screen.getByRole('button', { name: 'Add to Effects' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Steady' } });
    pickOption('Duration', 'Until Removed');
    openEffectFieldsTab('Modifiers');
    addModifier('Stat');
    fireEvent.click(screen.getByRole('button', { name: /^Stat:/ }));
    pickOption('Stat', 'Nerve');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Stat' }), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Amount:/ }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: '5' } });
    expect(ctx().effects[0]).toMatchObject({
      name: 'Steady', duration: { kind: 'permanent' }, modifiers: [{ kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 }],
    });
  });

  it('adds a tag to an Effect, keeps it through a reload, and drops a repeat in another case', () => {
    const { ctx } = renderEffectsTab(world({ effects: [{ ...steady, tags: ['calm'] }] }), 'advanced');
    expect(ctx().effects[0].tags).toEqual(['calm']);
    selectEffect('Steady');
    const field = screen.getByPlaceholderText('Add tag');
    fireEvent.change(field, { target: { value: 'Poison' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(ctx().effects[0].tags).toEqual(['calm', 'Poison']);
    fireEvent.change(field, { target: { value: 'CALM' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(ctx().effects[0].tags).toEqual(['calm', 'Poison']);
  });

  it('offers a stack mode, with Max Copies under Stack only, and stores nothing for Refresh', () => {
    const { ctx } = renderEffectsTab(world({ effects: [steady] }), 'simple');
    selectEffect('Steady');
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
    const loaded = (over: object) => renderEffectsTab(world({ effects: [{ ...steady, ...over } as Effect] }), 'simple').ctx().effects[0];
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
    const { ctx } = renderEffectsTab(world({ effects: [steady, { name: 'Broken' } as Effect] }), 'advanced');
    expect(ctx().effects).toEqual([steady]);
  });
});

describe("an Effect's Modifiers tab", () => {
  const wolf = bodyFixture({ id: 'wolf', name: 'Wolf', entries: [] });
  const openModifiers = (effect: Effect, over: Partial<World> = {}) => {
    const { ctx } = renderEffectsTab(world({ effects: [effect], ...over }), 'simple');
    selectEffect(effect.name);
    openEffectFieldsTab('Modifiers');
    return () => ctx().effects[0].modifiers;
  };
  const sentences = () => screen.queryAllByRole('paragraph').map((p) => p.textContent).filter((text) => text?.endsWith('.'));
  const mixed: Effect = {
    ...venom,
    modifiers: [
      { id: 'b', kind: 'body', pick: { kind: 'body', id: 'wolf' } },
      { id: 't', kind: 'trait', traitId: 'brave' },
      { id: 's', kind: 'stat', statId: 'nerve', facet: 'value', amount: 5 },
    ],
  };
  const traits = { entities: [{ ...hero, traits: [{ id: 'brave', name: 'Brave', modifiers: [] }] }], bodies: [wolf] } as Partial<World>;

  it('reads each kind as a sentence in the stored order, with no When and no duration', () => {
    openModifiers(mixed, traits);
    expect(sentences()).toEqual(['Set the Body to Wolf.', 'Give Brave.', 'Modify Nerve by +5.']);
    expect(screen.queryByRole('button', { name: /^When:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Duration:/ })).toBeNull();
  });

  it('keeps rows of mixed kinds in the order they were added in, through the world file', () => {
    const { ctx } = renderEffectsTab(world({ effects: [venom], ...traits }), 'simple');
    selectEffect('Venom');
    openEffectFieldsTab('Modifiers');
    for (const kind of ['Trait', 'Stat', 'Body', 'Trait']) addModifier(kind);
    const kinds = ['trait', 'stat', 'body', 'trait'];
    expect(ctx().effects[0].modifiers.map((row) => row.kind)).toEqual(kinds);
    expect(ctx().getWorldData().effects![0].modifiers.map((row) => row.kind)).toEqual(kinds);
  });

  it('offers Stat, Trait and Body, and never Effect', () => {
    openModifiers(venom, traits);
    openAddMenu();
    expect(screen.getAllByRole('button', { name: /^Add (Stat|Trait|Body|Effect)$/ }).map((b) => b.textContent)).toEqual(['Add Stat', 'Add Trait', 'Add Body']);
    expect(screen.queryByText(/No Effects yet/)).toBeNull();
  });

  it('shows "No modifiers yet" on an empty list, and the label\'s More info', () => {
    openModifiers(venom);
    expect(screen.getByText('No modifiers yet')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More about Modifiers' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('until it ends');
  });

  it('removes one row and keeps the rest', () => {
    const rows = openModifiers(mixed, traits);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Trait' }));
    expect(rows()).toEqual([mixed.modifiers[0], mixed.modifiers[2]]);
  });

  it('holds the modifiers search field', () => {
    expect(effectTabForField('modifiers')).toBe('changes');
  });
});

describe('an item\'s Apply Effect rows', () => {
  /** Opens Tonic's Modifiers tab and adds an Apply Effect row under `when`; returns a reader of that row in the store. */
  const addApply = (ctx: () => { items: Item[] }, when = 'After Use') => {
    fireEvent.click(within(screen.getAllByLabelText('Drag to reorder or nest').map((g) => g.parentElement as HTMLElement)
      .find((r) => within(r).queryByText('Tonic', { exact: true }))!).getByText('Tonic', { exact: true }));
    fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Modifiers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${when}`) }));
    fireEvent.click(screen.getByRole('button', { name: 'Add Effect' }));
    return () => ctx().items[0].modifiers.find((row) => row.kind === 'effect') as EffectModifierRow & { when: string };
  };
  const afterUse = () => screen.getByRole('region', { name: 'After Use' });
  const openToken = (name: RegExp, scope: HTMLElement) => fireEvent.click(within(scope).getByRole('button', { name }));

  it('adds a row on the first Effect with the Effect\'s duration, then overrides it', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'advanced');
    const row = addApply(ctx);
    expect(row()).toEqual({ id: expect.any(String), kind: 'effect', effectId: 'steady', when: 'used' });
    expect(within(afterUse()).getByRole('paragraph')).toHaveTextContent("After use, apply Steady at full power for the Effect's duration.");
    openToken(/^Duration:/, afterUse());
    pickOption('Duration', 'Hour');
    expect(row().duration).toEqual({ kind: 'time', hours: 1 });
    pickOption('Duration', 'Effect\'s Duration');
    expect(row()).not.toHaveProperty('duration');
    pickOption('Duration', 'Instant');
    expect(row().duration).toEqual({ kind: 'instant' });
  });

  it('holds a While Equipped row while worn, so it sets no duration', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'advanced');
    const row = addApply(ctx, 'While Equipped');
    expect(row()).toEqual({ id: expect.any(String), kind: 'effect', effectId: 'steady', when: 'equipped' });
    expect(within(screen.getByRole('region', { name: 'While Equipped' })).queryByRole('button', { name: /^Duration:/ })).toBeNull();
  });

  it('sets a row\'s power, refuses 0 and below, and drops it when blank', () => {
    const { ctx } = renderItemsTab(world({ effects: [steady] }), 'advanced');
    const row = addApply(ctx);
    openToken(/^Power:/, afterUse());
    const power = () => screen.getByRole('spinbutton', { name: 'Power' });
    fireEvent.change(power(), { target: { value: '2.5' } });
    expect(row().power).toBe(2.5);
    for (const refused of ['0', '-1']) {
      fireEvent.change(power(), { target: { value: refused } });
      expect(row().power).toBe(2.5);
    }
    fireEvent.change(power(), { target: { value: '' } });
    expect(row()).not.toHaveProperty('power');
  });
});

describe('Body rows on items and Effects', () => {
  const bodies = [bodyFixture({ id: 'wolf', name: 'Wolf', entries: [] })];

  it('adds one Body row per item When, timed only where the row acts once', () => {
    const { ctx } = renderItemsTab(world({ bodies }), 'advanced');
    fireEvent.click(within(screen.getAllByLabelText('Drag to reorder or nest').map((g) => g.parentElement as HTMLElement)
      .find((r) => within(r).queryByText('Tonic', { exact: true }))!).getByText('Tonic', { exact: true }));
    fireEvent.mouseDown(within(screen.getByRole('tablist', { name: 'Item Fields' })).getByRole('tab', { name: 'Modifiers' }));
    const pickWhen = (when: string) => {
      fireEvent.click(screen.getByRole('button', { name: 'Add a modifier…' }));
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${when}`) }));
    };
    const equipped = () => screen.getByRole('region', { name: 'While Equipped' });
    const afterUse = () => screen.getByRole('region', { name: 'After Use' });
    pickWhen('While Equipped');
    fireEvent.click(screen.getByRole('button', { name: 'Add Body' }));
    pickWhen('While Equipped');
    expect(screen.getByRole('button', { name: /^Add Body/ })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Add Body/ }), { key: 'Escape' });
    expect(within(equipped()).queryByRole('button', { name: /^Duration:/ })).toBeNull();
    fireEvent.click(within(equipped()).getByRole('button', { name: /^Body:/ }));
    pickOption('Body', 'Wolf');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Body' }), { key: 'Escape' });
    pickWhen('After Use');
    fireEvent.click(screen.getByRole('button', { name: 'Add Body' }));
    fireEvent.click(within(afterUse()).getByRole('button', { name: /^Duration:/ }));
    pickOption('Duration', 'Hour');
    expect(ctx().items[0].modifiers).toEqual([
      { id: expect.any(String), kind: 'body', pick: { kind: 'body', id: 'wolf' }, when: 'equipped' },
      { id: expect.any(String), kind: 'body', when: 'used', duration: { kind: 'time', hours: 1 } },
    ]);
  });

  it('adds one Body row to an Effect, keeps it through the world file, and removes it', () => {
    const { ctx } = renderEffectsTab(world({ effects: [venom], bodies }), 'simple');
    selectEffect('Venom');
    openEffectFieldsTab('Modifiers');
    addModifier('Body');
    openAddMenu();
    expect(screen.getByRole('button', { name: /^Add Body/ })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Add Body/ }), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: /^Body:/ }));
    pickOption('Body', 'None');
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Body' }), { key: 'Escape' });
    expect(ctx().getWorldData().effects).toEqual([{ ...venom, modifiers: [{ id: expect.any(String), kind: 'body', pick: { kind: 'none' } }] }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Body' }));
    expect(ctx().getWorldData().effects).toStrictEqual([venom]);
  });

  it('offers no Body row in a world without Bodies', () => {
    renderEffectsTab(world({ effects: [venom] }), 'simple');
    selectEffect('Venom');
    openEffectFieldsTab('Modifiers');
    openAddMenu();
    expect(screen.getByRole('button', { name: 'Add Trait' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Add Body/ })).toBeNull();
  });
});
