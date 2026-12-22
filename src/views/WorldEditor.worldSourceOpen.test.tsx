import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { benchEditorWorld, entityFieldsTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import { clearTourRecord, reloadTourProgress, writeTourRecord } from '@/lib/authoringTour/progress';
import { readEditorMode } from '@/lib/editorMode';
import { helpWorld } from '@/lib/formaquestion/helpWorld';
import type { WorldItemKind, WorldSource } from '@/lib/formaquestion/helpWorldSource';
import { blankItem } from '@/lib/items';
import type { World } from '@/types';

/** A Formaquestion world source opens its item in the World Editor. */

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

const stat = (id: string, name: string) => ({ id, name, type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [] });

const WORLD: World = benchEditorWorld({
  placeholders: [{ id: 'ph-tide', name: 'Tide', values: [{ id: 't-low', text: 'Low' }, { id: 't-high', text: 'High' }] }],
  stats: [stat('s1', 'Warmth')],
  traits: [{ id: 't1', name: 'Brave', modifiers: [] }],
  items: [{ ...blankItem('i1', 'Sword'), placeholders: [{ id: 'ph-edge', name: 'Edge', values: [{ id: 'e-keen', text: 'Keen' }] }] }],
  effects: [{ id: 'x1', name: 'Sea Chill', description: '', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [{ id: 'k1', name: 'Mend', description: '', target: 'one', rows: [] }],
  options: [
    { id: 'o1', name: 'Harsh Winter', type: 'boolean', shownToPlayer: true, midGame: false, default: false },
    { id: 'o2', name: 'Magic Level', type: 'boolean', shownToPlayer: true, midGame: false, default: false },
  ],
  scripts: [{ id: 'w1', name: 'Dawn Bell', timing: 'start', code: 'return;' }],
  tools: [{ id: 'roll', name: 'roll_fate', description: 'Rolls a die.', params: [], emptyResult: '', offeredTo: ['narration'], handler: { kind: 'script', code: 'return 1;' } }],
  dictionaries: [{ id: 'b1', name: 'Fen Lore', placeholders: [{ id: 'ph-ink', name: 'Ink', values: [{ id: 'i-black', text: 'Black' }] }], enabled: true, entries: [{ id: 'e1', name: 'Ashen Pact', key: ['pact'], value: 'An oath.' }] }],
  entities: [
    { id: 'resident', name: 'Odd Wick', playerDescription: 'The lamp-keeper.', aiDescription: 'Keeps the lamps.', locations: ['harbor'] },
    { id: 'mara', name: 'Mara', playerDescription: 'A ferrier.', aiDescription: 'Runs the ferry.', locations: ['harbor'], stats: [stat('m-grit', 'Grit')], traits: [{ id: 'm-shy', name: 'Shy', modifiers: [] }], placeholders: [{ id: 'ph-mood', name: 'Mood', values: [{ id: 'm-calm', text: 'Calm' }] }] },
  ],
} as Partial<World>);

const source = (worldKind: WorldSource['worldKind'], id: string, name: string): WorldSource => ({ kind: 'world', worldKind, id, name });
const selectedRows = () => [...document.querySelectorAll<HTMLElement>('[data-editor-row-selected]')];
const sectionTab = (name: RegExp) => within(screen.getByRole('tablist', { name: 'Editor Sections' })).getByRole('tab', { name });
/** The mode on screen, read from the Tools tab, which Simple hides. */
const shownMode = () => (within(screen.getByRole('tablist', { name: 'Editor Sections' })).queryByRole('tab', { name: /Tools/ }) ? 'advanced' : 'simple');
const customPromptsTab = () => screen.getByRole('tab', { name: 'Custom Prompts' });
/** The prompt whose row is selected on Custom Prompts. */
const shownPrompt = () => within(screen.getByRole('list', { name: 'Custom Prompt Kinds' })).getAllByRole('button')
  .find((button) => button.getAttribute('aria-current') === 'true')?.getAttribute('aria-label')?.split(',')[0];

let scrolled: Element[];
const realScroll = Element.prototype.scrollIntoView;
beforeEach(() => {
  localStorage.clear();
  reloadTourProgress();
  scrolled = [];
  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push(this); };
});
afterEach(() => {
  Element.prototype.scrollIntoView = realScroll;
});

describe('a world source opened from Formaquestion', () => {
  it('registers the editor lean with an opener and the live world', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    const open = helpWorld.get();
    expect(open?.lean).toBe('editor');
    expect(open?.open).toBeTypeOf('function');
    expect(open?.world?.().entities.map((entity) => entity.name)).toEqual(['Odd Wick', 'Mara']);
  });

  // One case per kind: a new kind with no case here fails typecheck. The prompts and the World details, with no row to select, follow below.
  const ROWS: Record<Exclude<WorldItemKind, 'prompt' | 'details'>, [WorldSource, RegExp, string]> = {
    stat: [source('stat', 's1', 'Warmth'), /Stats/, 'Warmth'],
    trait: [source('trait', 't1', 'Brave'), /Traits/, 'Brave'],
    entity: [source('entity', 'mara', 'Mara'), /Entities/, 'Mara'],
    location: [source('location', 'harbor', 'Harbor Steps'), /Locations/, 'Harbor Steps'],
    item: [source('item', 'i1', 'Sword'), /Items/, 'Sword'],
    effect: [source('effect', 'x1', 'Sea Chill'), /Effects/, 'Sea Chill'],
    skill: [source('skill', 'k1', 'Mend'), /Skills/, 'Mend'],
    dictionary: [source('dictionary', 'e1', 'Ashen Pact'), /Dictionar/, 'Ashen Pact'],
    book: [source('book', 'b1', 'Fen Lore'), /Dictionar/, 'Fen Lore'],
    option: [source('option', 'o2', 'Magic Level'), /Options/, 'Magic Level'],
    script: [source('script', 'w1', 'Dawn Bell'), /Scripts/, 'Dawn Bell'],
    tool: [source('tool', 'roll', 'roll_fate'), /Tools/, 'roll_fate'],
    equipment: [source('equipment', 'equipment', 'Equipment'), /Items/, 'Equipment Settings'],
    placeholder: [source('placeholder', 'ph-tide', 'Tide'), /Placeholders/, 'Tide'],
  };
  it.each(Object.entries(ROWS).map(([kind, row]) => [kind, ...row] as const))('selects and reveals a source of kind %s', async (_, item, tab, name) => {
    renderWorldEditorBench(WORLD, 'advanced');
    act(() => helpWorld.get()!.open!(item));
    expect(sectionTab(tab)).toHaveAttribute('aria-selected', 'true');
    const row = selectedRows().find((candidate) => candidate.textContent?.includes(name));
    expect(row, `${name}'s row is selected`).toBeTruthy();
    await waitFor(() => expect(scrolled).toContain(row));
  });

  it.each([
    ['narration', 'Narration Prompt', 'Narration'],
    ['choices', 'Choices Prompt', 'Choices'],
    ['statUpdates', 'Stat Updates Prompt', 'Stats'],
  ])('opens the %s prompt on Custom Prompts', (id, name, row) => {
    renderWorldEditorBench(WORLD, 'advanced');
    act(() => helpWorld.get()!.open!(source('stat', 's1', 'Warmth')));
    act(() => helpWorld.get()!.open!(source('prompt', id, name)));
    expect(sectionTab(/Overview/)).toHaveAttribute('aria-selected', 'true');
    expect(customPromptsTab()).toHaveAttribute('aria-selected', 'true');
    expect(shownPrompt()).toBe(row);
  });

  it.each(['advanced', 'simple'] as const)('opens the World details on Overview > Details, and leaves %s mode', (mode) => {
    renderWorldEditorBench(WORLD, mode);
    act(() => helpWorld.get()!.open!(source('stat', 's1', 'Warmth')));
    act(() => helpWorld.get()!.open!(source('details', 'details', 'World Details')));
    expect(sectionTab(/Overview/)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Narrate the fen.')).toBeInTheDocument();
    expect(shownMode()).toBe(mode);
  });

  it('opens the AI-Facing Description on Details', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    act(() => helpWorld.get()!.open!(source('prompt', 'choices', 'Choices Prompt')));
    act(() => helpWorld.get()!.open!(source('stat', 's1', 'Warmth')));
    act(() => helpWorld.get()!.open!(source('prompt', 'systemPrompt', 'AI-Facing Description')));
    expect(sectionTab(/Overview/)).toHaveAttribute('aria-selected', 'true');
    expect(customPromptsTab()).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText('Narrate the fen.')).toBeInTheDocument();
  });

  it('opens an owned placeholder on its owner’s Placeholders tab', () => {
    renderWorldEditorBench(WORLD, 'simple');
    act(() => helpWorld.get()!.open!(source('placeholder', 'ph-mood', 'Mood')));
    expect(shownMode()).toBe('advanced');
    expect(sectionTab(/Entities/)).toHaveAttribute('aria-selected', 'true');
    expect(entityFieldsTab('Placeholders')).toHaveAttribute('aria-selected', 'true');
    expect(selectedRows().some((row) => row.textContent?.includes('Mood'))).toBe(true);
  });

  it.each([
    ['item', 'ph-edge', 'Edge', /Items/],
    ['dictionary', 'ph-ink', 'Ink', /Dictionar/],
  ])('opens a placeholder owned by the %s on that owner’s Placeholders tab', (_, id, name, tab) => {
    renderWorldEditorBench(WORLD, 'advanced');
    act(() => helpWorld.get()!.open!(source('placeholder', id, name)));
    expect(sectionTab(tab)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Placeholders', selected: true })).toBeInTheDocument();
    expect(selectedRows().some((row) => row.textContent?.includes(name))).toBe(true);
  });

  describe('in Simple mode', () => {
    it('opens a custom prompt in Advanced', () => {
      renderWorldEditorBench(WORLD, 'simple');
      act(() => helpWorld.get()!.open!(source('prompt', 'choices', 'Choices Prompt')));
      expect(customPromptsTab()).toHaveAttribute('aria-selected', 'true');
      expect(shownPrompt()).toBe('Choices');
    });

    it.each<[string, WorldSource, RegExp, string]>([
      ['a World Script', source('script', 'w1', 'Dawn Bell'), /Scripts/, 'Dawn Bell'],
      ['a World Tool', source('tool', 'roll', 'roll_fate'), /Tools/, 'roll_fate'],
    ])('opens %s in Advanced', (_, item, tab, name) => {
      renderWorldEditorBench(WORLD, 'simple');
      act(() => helpWorld.get()!.open!(item));
      expect(sectionTab(tab)).toHaveAttribute('aria-selected', 'true');
      expect(selectedRows().some((row) => row.textContent?.includes(name))).toBe(true);
    });

    it.each<[string, WorldSource, string, string]>([
      ['an entity’s own stat', source('stat', 'm-grit', 'Grit'), 'Stats', 'Grit'],
      ['an entity’s own trait', source('trait', 'm-shy', 'Shy'), 'Traits', 'Shy'],
    ])('opens %s in Advanced', (_, item, tab, name) => {
      renderWorldEditorBench(WORLD, 'simple');
      act(() => helpWorld.get()!.open!(item));
      expect(sectionTab(/Entities/)).toHaveAttribute('aria-selected', 'true');
      expect(entityFieldsTab(tab)).toHaveAttribute('aria-selected', 'true');
      expect(selectedRows().some((row) => row.textContent?.includes(name))).toBe(true);
    });

    it('keeps the stored mode, and stays in Simple for a source Simple shows', () => {
      renderWorldEditorBench(WORLD, 'simple');
      act(() => helpWorld.get()!.open!(source('option', 'o2', 'Magic Level')));
      expect(sectionTab(/Options/)).toHaveAttribute('aria-selected', 'true');
      act(() => helpWorld.get()!.open!(source('stat', 's1', 'Warmth')));
      expect(sectionTab(/Stats/)).toHaveAttribute('aria-selected', 'true');
      act(() => helpWorld.get()!.open!(source('prompt', 'systemPrompt', 'AI-Facing Description')));
      expect(shownMode()).toBe('simple');
      act(() => helpWorld.get()!.open!(source('tool', 'roll', 'roll_fate')));
      expect(shownMode()).toBe('advanced');
      expect(readEditorMode()).toBe('simple');
    });

    it('leaves Simple on during the Authoring Tour and after it', () => {
      writeTourRecord(WORLD.id, { step: 'play', items: {} });
      renderWorldEditorBench(WORLD, 'simple');
      act(() => helpWorld.get()!.open!(source('tool', 'roll', 'roll_fate')));
      expect(shownMode()).toBe('simple');
      act(() => clearTourRecord(WORLD.id));
      expect(shownMode()).toBe('simple');
    });
  });

  it('opens an entity’s own stat on the entity', () => {
    renderWorldEditorBench(WORLD, 'advanced');
    act(() => helpWorld.get()!.open!(source('stat', 'm-grit', 'Grit')));
    expect(sectionTab(/Entities/)).toHaveAttribute('aria-selected', 'true');
    expect(entityFieldsTab('Stats')).toHaveAttribute('aria-selected', 'true');
    expect(selectedRows().some((row) => row.textContent?.includes('Grit'))).toBe(true);
  });
});
