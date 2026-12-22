import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/react';
import { benchEditorWorld, entityFieldsTab, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import { selectRowOf } from '@/test/selectRow';
import { SurfaceLayer, SurfaceReporterContext } from '@/components/ui/surface';
import { surfaceRegistry } from '@/lib/surface/surfaceRegistry';
import { helpFocus, type HelpFocus, type HelpFocusKind } from '@/lib/formaquestion/helpFocus';
import { openFocus } from '@/lib/formaquestion/surfaceHint';
import { blankItem } from '@/lib/items';
import { encodePlaceholderToken } from '@/lib/placeholders';
import { phValues } from '@/test/placeholderValues';
import type { EditorMode } from '@/lib/editorMode';
import type { World } from '@/types';

/** The open item each World Editor panel reports to Formaquestion: the innermost one, while its panel shows. */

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
  toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), warn: vi.fn() },
  ToastContainer: () => null,
}));
// CodeMirror arrives on its own chunk; a plain box stands in.
vi.mock('@/components/prompt/CodeArea', () => ({
  CodeArea: ({ value, ariaLabel }: { value: string; ariaLabel: string }) => <textarea aria-label={ariaLabel} value={value} readOnly />,
}));

const stat = (id: string, name: string, extra: object = {}) =>
  ({ id, name, type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [], ...extra });
const chip = encodePlaceholderToken({ id: 'ph-order', mode: 'world', placementId: 'p1' });

const WORLD: World = benchEditorWorld({
  placeholders: [{ id: 'ph-order', name: 'Order', values: phValues(['Ash', 'Salt']) }],
  stats: [stat('warmth', 'Warmth', { scripts: [{ id: 's-warm', timing: 'after', code: 'return 4;', name: 'Thaw' }] })],
  traits: [{ id: 'brave', name: 'Brave', modifiers: [], scripts: [{ id: 's-brave', timing: 'after', code: 'return 1;', name: 'Rally' }] }, { id: 'knight', name: `Knight of ${chip}`, modifiers: [] }],
  entities: [{
    id: 'resident', name: 'Odd Wick', locations: ['harbor'],
    openings: [{ id: 'o-wick', text: 'The lamp is lit.', kind: 'narration' }],
    stats: [stat('rage', 'Rage', { scripts: [{ id: 's-rage', timing: 'after', code: 'return 2;', name: 'Temper' }] })],
    traits: [{ id: 'feral', name: 'Feral', modifiers: [] }],
  }],
  dictionaries: [{ id: 'book', name: 'Lore', entries: [{ id: 'pact', name: '', key: ['ashen pact'], value: 'An oath sworn in smoke.' }] }],
  items: [{ ...blankItem('sword', 'Sword'), scripts: [{ id: 's-swing', name: 'Swing', timing: 'used', code: 'return 1;' }] }],
  effects: [{ id: 'venom', name: 'Venom', description: '', duration: { kind: 'permanent' }, modifiers: [], scripts: [{ id: 's-tick', name: 'Tick', timing: 'eachTurn', code: 'return 5;' }] }],
  skills: [{ id: 'mend', name: 'Mend', description: '', target: 'one', rows: [] }],
  options: [{ id: 'secret', name: 'Secret', type: 'boolean', shownToPlayer: true, midGame: false, default: false }],
  scripts: [{ id: 'weather', name: 'Weather Roll', timing: 'after', code: 'return 2;' }],
  tools: [{
    id: 'surf', name: 'surf', description: 'Rides the tide.', params: [], emptyResult: '{}', offeredTo: ['narration'],
    handler: { kind: 'script', timing: 'after', code: 'return 6;' },
  }],
} as Partial<World>);

const open = (mode: EditorMode = 'advanced', world: World = WORLD) => renderWorldEditorBench(world, mode, {}, (tree) => (
  <SurfaceReporterContext.Provider value={surfaceRegistry}><SurfaceLayer id="worldEditor">{tree}</SurfaceLayer></SurfaceReporterContext.Provider>
));

/** The item a question asked now would be about. */
const openItem = () => openFocus(surfaceRegistry.get(), helpFocus.get());
/** Selects the list row that shows `label`, past the tab strips that may share the word. */
const select = (label: string | RegExp) =>
  selectRowOf(screen.getAllByText(label).find((el) => !el.closest('[role="tablist"], [role="group"]'))!);

/** Switches the Scripts tab's list to another of its views. */
const showScripts = (view: string) => fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Scripts View' })).getByRole('radio', { name: view }));

beforeEach(() => { localStorage.clear(); });

describe('the open item of a World Editor panel', () => {
  // One panel per focus kind: a new kind with no case here fails typecheck.
  const PANELS: Record<Exclude<HelpFocusKind, 'prompt' | 'details' | 'equipment'>, [tab: RegExp, label: string | RegExp, name: Omit<HelpFocus, 'kind'>]> = {
    stat: [/^Stats/, 'Warmth', { id: 'warmth', name: 'Warmth' }],
    // Its name holds a chip.
    trait: [/^Traits/, /Knight of/, { id: 'knight', name: `Knight of ${chip}`, shownName: 'Knight of {Order}' }],
    entity: [/^Entities/, 'Odd Wick', { id: 'resident', name: 'Odd Wick' }],
    location: [/^Locations/, 'Harbor Steps', { id: 'harbor', name: 'Harbor Steps' }],
    // It has only keywords.
    dictionary: [/^Dictionary/, 'ashen pact', { id: 'pact', name: '' }],
    book: [/^Dictionary/, 'Lore', { id: 'book', name: 'Lore' }],
    item: [/^Items/, 'Sword', { id: 'sword', name: 'Sword' }],
    effect: [/^Effects/, 'Venom', { id: 'venom', name: 'Venom' }],
    skill: [/^Skills/, 'Mend', { id: 'mend', name: 'Mend' }],
    option: [/^Options/, 'Secret', { id: 'secret', name: 'Secret' }],
    tool: [/^Tools/, 'surf', { id: 'surf', name: 'surf' }],
    script: [/^Scripts/, 'Weather Roll', { id: 'weather', name: 'Weather Roll' }],
    placeholder: [/^Placeholders/, 'Order', { id: 'ph-order', name: 'Order' }],
  };
  it.each(Object.entries(PANELS).map(([kind, [tab, label, name]]) => [kind, tab, label, { kind, ...name }] as const))('is the %s its panel shows', (_, tab, label, expected) => {
    open();
    openEditorTab(tab);
    expect(openItem()).toBeUndefined();
    select(label);
    expect(openItem()).toEqual(expected);
  });

  it.each([
    ['stat', '', 'Thaw', { kind: 'stat', id: 'warmth' }],
    ['stat an entity owns', '', 'Temper', { kind: 'stat', id: 'rage' }],
    ['trait', '', 'Rally', { kind: 'trait', id: 'brave' }],
    ['item', 'Items', 'Swing', { kind: 'item', id: 'sword' }],
    ['World Tool', '', 'surf', { kind: 'tool', id: 'surf' }],
    ['Effect', 'Each Turn', 'Tick', { kind: 'effect', id: 'venom' }],
  ])('is the owner of a script on the Scripts tab: %s', (_, view, label, expected) => {
    open();
    openEditorTab(/^Scripts/);
    if (view) showScripts(view);
    select(label);
    expect(openItem()).toMatchObject(expected);
  });

  it("is an entity's own stat or trait while one is open, and the entity again after", () => {
    open();
    openEditorTab(/^Entities/);
    select('Odd Wick');
    fireEvent.mouseDown(entityFieldsTab('Stats'));
    select('Rage');
    expect(openItem()).toEqual({ kind: 'stat', id: 'rage', name: 'Rage' });
    fireEvent.mouseDown(entityFieldsTab('Traits'));
    expect(openItem()).toEqual({ kind: 'entity', id: 'resident', name: 'Odd Wick' });
    select('Feral');
    expect(openItem()).toEqual({ kind: 'trait', id: 'feral', name: 'Feral' });
  });

  it('is the World Tool while its draft is open', () => {
    open();
    openEditorTab(/^Tools/);
    select('surf');
    fireEvent.click(screen.getByRole('button', { name: /Edit/ }));
    expect(openItem()).toEqual({ kind: 'tool', id: 'surf', name: 'surf' });
  });

  it('is nothing once another tab with no open item shows', () => {
    open();
    openEditorTab(/^Stats/);
    select('Warmth');
    openEditorTab(/^Options/);
    expect(openItem()).toBeUndefined();
    expect(within(document.body).queryByRole('tablist', { name: 'Stat Fields' })).toBeNull();
  });
});

/** The panels with no item of their own: each reports the shared page, or what is selected on it. */
describe('the open item on a shared page', () => {
  const DETAILS = { kind: 'details', id: 'details', name: 'World Details' };
  const EQUIPMENT = { kind: 'equipment', id: 'equipment', name: 'Equipment' };

  it('is the World details on the Overview, and a custom prompt once it has text', () => {
    open('advanced', { ...WORLD, worldOverview: { ...WORLD.worldOverview, promptOverrides: { systemPrompt: 'Speak in fog.' } } });
    openEditorTab(/^Overview/);
    expect(openItem()).toEqual(DETAILS);
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Custom Prompts' }));
    expect(openItem()).toEqual({ kind: 'prompt', id: 'narration', name: 'Narration Prompt' });
    // The Choices prompt has no text, so it has no page.
    fireEvent.click(screen.getByRole('button', { name: /^Choices/ }));
    expect(openItem()).toEqual(DETAILS);
  });

  it('is the World details for This World on the Openings tab, and the selected owner otherwise', () => {
    open();
    openEditorTab(/^Openings/);
    expect(openItem()).toEqual(DETAILS);
    select('Odd Wick');
    expect(openItem()).toEqual({ kind: 'entity', id: 'resident', name: 'Odd Wick' });
    openEditorTab(/^Stats/);
    expect(openItem()).toBeUndefined();
  });

  it.each(['Equipment Settings', 'Currencies'])('is the Equipment on %s', (row) => {
    open();
    openEditorTab(/^Items/);
    expect(openItem()).toBeUndefined();
    select(row);
    expect(openItem()).toEqual(EQUIPMENT);
  });
});
