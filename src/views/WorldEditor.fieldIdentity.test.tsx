import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import { reloadTourProgress } from '@/lib/authoringTour/progress';
import { fieldOf, HISTORY_FIELD_ATTRIBUTE } from '@/lib/historyField';
import { CHIP_FIELDS, takesChips, type ChipRecordKind } from '@/lib/chipFields';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import { phValues } from '@/test/placeholderValues';
import { oneRoutine } from '@/test/routines';
import type { World } from '@/types';

/** Every text field that writes the world carries a field identity, so an undo can pulse it. */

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

const WORLD: World = benchEditorWorld({
  stats: [{
    id: 's-mood', name: 'Mood', type: 'number', description: 'How calm', min: 0, max: 10, value: 4, regen: 0,
    descriptors: [{ id: 'd-low', threshold: 3, description: 'Tense' }, { id: 'd-high', threshold: 10, description: 'Calm' }],
  }],
  locations: [
    { id: 'harbor', name: 'Harbor Steps', isStarting: true, openings: [{ id: 'o-quay', text: 'Rain on the quay.', kind: 'narration' }] },
    { id: 'docks', name: 'Docks' },
  ],
  connections: [{ id: 'c-walk', a: 'harbor', b: 'docks', aToB: { hint: 'Down the steps' }, bToA: { hint: 'Up the steps' } }],
  entities: [{
    id: 'resident', name: 'Odd Wick', playerDescription: 'The lamp-keeper.', aiDescription: 'Keeps the lamps.', locations: ['harbor'],
    openings: [{ id: 'o-lamp', text: 'Wick trims a lamp.', kind: 'narration' }],
  }],
  traits: [{ id: 't-calm', name: 'Calm', modifiers: [{ id: 'r0', kind: 'stat' as const, statId: 's-mood', facet: 'value' as const, amount: 2 }], groupId: null, order: 0 }],
  placeholders: [{ id: 'weather', name: 'Weather', values: [{ id: 'v-fog', text: 'fog' }, { id: 'v-rain', text: 'rain' }] }],
  dictionaries: [{
    id: 'lore', name: 'Fen Lore', enabled: true,
    entries: [{ id: 'e-reeds', name: 'Reeds', key: ['reeds'], value: 'They whisper.' }],
  }],
} as Partial<World>);

beforeEach(() => {
  localStorage.clear();
  reloadTourProgress();
});

/** The world text fields on screen: plain inputs and textareas that write the world, and chip fields. */
const worldFields = () => Array.from(document.querySelectorAll<HTMLElement>(
  'input[data-world-field], textarea[data-world-field], [data-lexical-editor="true"]',
));
const nameOf = (field: HTMLElement) =>
  field.getAttribute('aria-label') ?? field.getAttribute('placeholder') ?? field.outerHTML.slice(0, 80);

/** Visit the open record, each of its panel tabs that `walks` allows, then each Custom Prompts kind. */
async function walkPanelTabs(visit: () => unknown, walks: (strip: HTMLElement) => boolean = () => true) {
  await visit();
  const strips = screen.queryAllByRole('tablist')
    .filter((strip) => strip.getAttribute('aria-label') !== 'Editor Sections' && walks(strip));
  for (const strip of strips) {
    for (const tab of within(strip).queryAllByRole('tab')) {
      if (!tab.isConnected) continue;
      fireEvent.mouseDown(tab);
      await visit();
    }
  }
  // The Overview's prompt kinds mount only under Custom Prompts, after the walk above has moved on.
  const overview = screen.queryByRole('tablist', { name: 'Overview Fields' });
  if (overview) {
    fireEvent.mouseDown(within(overview).getByRole('tab', { name: 'Custom Prompts' }));
    for (const kind of within(screen.getByRole('list', { name: 'Custom Prompt Kinds' })).getAllByRole('button')) {
      fireEvent.click(kind);
      await visit();
    }
  }
}

/** Every world field each panel tab shows, and the ones with no frame. */
async function sweepPanelTabs() {
  const seen = new Set<HTMLElement>();
  const misses = new Set<string>();
  await walkPanelTabs(() => worldFields().forEach((field) => {
    seen.add(field);
    if (!field.closest(`[${HISTORY_FIELD_ATTRIBUTE}]`)) misses.add(nameOf(field));
  }));
  return { seen: seen.size, misses: [...misses] };
}

describe('field identity coverage', () => {
  it.each([
    [/Overview/, null],
    [/Stats/, 'Mood'],
    [/Locations/, 'Harbor Steps'],
    [/Entities/, 'Odd Wick'],
    [/Traits/, 'Calm'],
    [/Dictionary/, 'Reeds'],
    [/Dictionary/, 'Fen Lore'],
    [/Placeholders/, 'Weather'],
  ])('%s %s: every world text field carries an identity', async (tab, record) => {
    renderWorldEditorBench(WORLD, 'advanced');
    openEditorTab(tab);
    if (record) fireEvent.click(screen.getAllByText(record, { exact: true })[0]);
    const { seen, misses } = await sweepPanelTabs();
    expect(misses).toEqual([]);
    // A list with no record open shows no world field, so a sweep that reached no panel finds none.
    expect(seen).toBeGreaterThan(0);
  });
});

/**
 * The editor guard: a Chip box is one where the author can insert a Chip. Each panel shows exactly the Chip
 * boxes the field table lists for its records, and each box's frame names its field.
 */

const PROBE = 'zz-probe';
const shared = chipFieldWorld().world;
const book = shared.dictionaries![0];
// Records for the panels with no Chip Field, and the states that mount more boxes: a second Routine, a new item
// State, tool parameters and a script reply, slots, a Body and each Option type.
const CHIP_WORLD: World = benchEditorWorld({
  ...shared,
  entities: [{
    ...shared.entities![0], kind: 'unique',
    routines: [...oneRoutine([{ id: 'st', place: 'harbor', weight: 1, schedule: [] }], 'anywhere'), { id: 'nights', name: 'Nights', starts: [] }],
  }],
  items: [...shared.items!, { id: 'flask', name: 'Flask', uses: 1, whenEmpty: { kind: 'changesState', state: 'dry' }, modifiers: [], equipRequires: [] }],
  slots: [{ id: 'head', name: 'Head' }],
  bodies: [{ id: 'biped', name: 'Biped', entries: [{ slotId: 'head', boxes: [{ x: 0.4, y: 0.1, w: 0.2, h: 0.2 }] }], backdrop: { kind: 'plain' }, aspect: 1 }],
  options: [
    ...shared.options!,
    { id: 'season', name: 'Season', type: 'choice', values: [{ id: 'wet', name: 'Wet' }], default: 'wet', shownToPlayer: true, midGame: false },
    { id: 'count', name: 'Count', type: 'number', min: 0, max: 5, default: 1, shownToPlayer: true, midGame: false },
    { id: 'kit', name: 'Start Kit', type: 'preset', mode: 'overlay', values: [{ id: 'light', name: 'Light', description: 'Little.', rows: [] }] },
  ],
  placeholderGroups: [...shared.placeholderGroups!, { id: 'pg', name: 'Sayings', parentId: null }],
  effectGroups: [{ id: 'fxg', name: 'Ailments', parentId: null }],
  skillGroups: [{ id: 'skg', name: 'Boat Work', parentId: null }],
  placeholders: [...shared.placeholders!, { id: 'probe', name: PROBE, values: phValues(['one', 'two']) }],
  entityGroups: [{ id: 'eg', name: 'Folk', parentId: null }],
  itemGroups: [{ id: 'ig', name: 'Tools of Trade', parentId: null }],
  currencies: [{ id: 'coin', name: 'Coin', backing: { kind: 'balance' } }],
  effects: [{ id: 'fx', name: 'Chill', description: 'Cold.', duration: { kind: 'permanent' }, modifiers: [] }],
  skills: [{ id: 'sk', name: 'Row', description: 'Rows.', target: 'self' }],
  scripts: [{ id: 'sc', name: 'Tide', timing: 'before', code: '' }],
  tools: [{ id: 'tl', name: 'Bell', description: 'Rings.', params: [], handler: { kind: 'template', body: 'Dong.' }, emptyResult: '', offeredTo: [] }, {
    id: 'tl2', name: 'Horn', description: 'Blows.', emptyResult: '', offeredTo: ['narration'],
    params: [{ name: 'who', type: 'enum', description: 'Who.', required: false, options: ['all'] }],
    handler: { kind: 'script', code: '', timing: 'output', reply: 'Heard.' },
  }],
// The added records carry only what their panels read, so they skip the full types.
} as unknown as Partial<World>);

/** The one field with no box (D3): play still shows it while the newer description is empty. */
const NO_BOX = ['location.description'];

/** A prompt box's frame names its kind, not its override key. */
const PROMPT_KINDS: Record<string, string> = { systemPrompt: 'narration', choicesPrompt: 'choices', statUpdatesPrompt: 'statUpdates' };

/** The frame a field's box carries: its data path, without the row ids. */
function frameName(kind: ChipRecordKind, path: string): string {
  const parts = path.split('.').filter((part) => !['*', '*bands', 'overrides', 'valueOverrides', 'value'].includes(part));
  if (path === 'value') return 'value';
  if (kind === 'connection') return `connections/${parts[0]}`;
  if (kind === 'copy' || kind === 'placeholder') return 'values/text';
  if (parts[0] === 'promptOverrides') return `prompts/${PROMPT_KINDS[parts[1]]}`;
  return parts.join('/');
}

/** A box's own frame without its row id. The value chip list names the field it adds to. */
function boxName(frame: string): string {
  if (frame === 'values') return 'values/text';
  const parts = frame.split('/');
  return parts.length === 3 ? `${parts[0]}/${parts[2]}` : frame;
}

const probeCount = (box: HTMLElement) =>
  `${box.textContent}${(box as HTMLInputElement).value ?? ''}`.split(PROBE).length - 1;

/** Try to insert the probe into each text box on screen through the palette, and note which take it. */
async function probeBoxes(seen: Set<HTMLElement>, found: Set<string>) {
  const boxes = Array.from(document.querySelectorAll<HTMLElement>(
    'textarea, input:not([type]), input[type="text"], input[type="search"], [data-lexical-editor="true"]',
  )).filter((box) => !box.closest('[data-chip-palette]'));
  for (const box of boxes) {
    if (seen.has(box) || !box.isConnected) continue;
    seen.add(box);
    const before = probeCount(box);
    // A box that takes no Chip leaves the palette on an earlier box, so only this box's own count matters.
    fireEvent.focusIn(box);
    // A DOM lookup, because a role query computes every button's name and costs more than the insert.
    const chip = Array.from(document.querySelectorAll<HTMLElement>('[data-chip-palette] button'))
      .find((button) => button.textContent === PROBE)!;
    await act(async () => { fireEvent.click(chip); });
    if (probeCount(box) === before) continue;
    const frame = fieldOf(box);
    // The box's own text holds the shared world's Chip, which says which field it edits.
    found.add(frame === undefined ? `no frame: ${box.textContent || nameOf(box)}` : boxName(frame));
  }
}

const expandRows = () => screen.queryAllByTestId('connection-row')
  .map((row) => within(row).queryByRole('button', { expanded: false }))
  .forEach((header) => header && fireEvent.click(header));

/** The Chip boxes of every panel tab the open record shows. A field's own Edit and Preview strip stays put, and
 *  so does Overview Fields, whose Custom Prompts tab unmounts the other strips. */
async function chipBoxes() {
  const seen = new Set<HTMLElement>();
  const found = new Set<string>();
  await walkPanelTabs(
    async () => { expandRows(); await probeBoxes(seen, found); },
    (strip) => strip.getAttribute('aria-label') !== 'Overview Fields'
      && !within(strip).queryByRole('tab', { name: 'Preview' }),
  );
  return found;
}

/** A panel: its section, the row that opens it, and the records whose fields it edits. */
interface Panel {
  section: string;
  row?: string;
  /** Which of the rows with that name, when a name repeats. */
  nth?: number;
  /** A control that swaps the record's boxes for others, pressed after the record opens. */
  press?: { role: 'radio' | 'button'; name: string };
  fields: [ChipRecordKind, (path: string) => boolean][];
}

const all = (kind: ChipRecordKind): Panel['fields'][number] => [kind, () => true];
const only = (kind: ChipRecordKind, start: string): Panel['fields'][number] => [kind, (path) => path.startsWith(start)];
const without = (kind: ChipRecordKind, start: string): Panel['fields'][number] => [kind, (path) => !path.startsWith(start)];
const regex = book.entries[1];

const PANELS: Panel[] = [
  { section: 'Overview', fields: [without('overview', 'openings')] },
  { section: 'Openings', row: 'This World', fields: [only('overview', 'openings')] },
  { section: 'Openings', row: 'location.name', fields: [only('location', 'openings')] },
  { section: 'Openings', row: 'entity.name', fields: [only('entity', 'openings')] },
  { section: 'Entities', row: 'entity.name', fields: [all('entity')] },
  { section: 'Entities', row: 'Folk', fields: [] },
  { section: 'Locations', row: 'location.name', fields: [all('location'), all('connection')] },
  { section: 'Items', row: 'item.name', fields: [all('item')] },
  { section: 'Items', row: 'Flask', fields: [all('item')] },
  { section: 'Items', row: 'Tools of Trade', fields: [] },
  { section: 'Items', row: 'Currencies', fields: [] },
  { section: 'Items', row: 'Equipment Settings', fields: [] },
  { section: 'Traits', row: 'trait.name', fields: [all('trait')] },
  { section: 'Traits', row: 'trait group.name', fields: [all('traitGroup')] },
  { section: 'Traits', row: 'own trait.name', fields: [all('trait')] },
  { section: 'Traits', row: 'Oath', nth: 1, fields: [] },
  { section: 'Traits', row: 'own trait group.name', fields: [all('traitGroup')] },
  { section: 'Stats', row: 'stat.name', fields: [all('stat')] },
  { section: 'Stats', row: 'stat group.name', fields: [all('statGroup')] },
  { section: 'Stats', row: 'own stat.name', fields: [all('stat')] },
  { section: 'Stats', row: 'own stat group.name', fields: [all('statGroup')] },
  { section: 'Stats', row: 'Trust', nth: 1, fields: [all('statLink')] },
  { section: 'Dictionary', row: 'entry.name', fields: [all('entry')] },
  { section: 'Dictionary', row: 'Regex', fields: [['entry', (path) => takesChips('entry', path, regex)]] },
  { section: 'Dictionary', row: 'Book', fields: [] },
  { section: 'Placeholders', row: 'plain', fields: [all('placeholder')] },
  { section: 'Placeholders', row: 'plain', press: { role: 'radio', name: 'Multiline' }, fields: [all('placeholder')] },
  { section: 'Placeholders', row: '.Garb', fields: [all('copy')] },
  { section: 'Options', row: 'Hard Mode', fields: [] },
  { section: 'Options', row: 'Season', fields: [] },
  { section: 'Options', row: 'Count', fields: [] },
  { section: 'Options', row: 'Start Kit', fields: [] },
  { section: 'Placeholders', row: 'Sayings', fields: [] },
  { section: 'Effects', row: 'Ailments', fields: [] },
  { section: 'Skills', row: 'Boat Work', fields: [] },
  { section: 'Effects', row: 'Chill', fields: [] },
  { section: 'Skills', row: 'Row', fields: [] },
  { section: 'Scripts', row: 'Tide', fields: [] },
  { section: 'Tools', row: 'Bell', fields: [] },
  { section: 'Tools', row: 'Horn', press: { role: 'button', name: 'Edit' }, fields: [] },
  { section: 'Media', fields: [] },
];

const listed = (panel: Panel) => [...new Set(panel.fields.flatMap(([kind, wanted]) => CHIP_FIELDS[kind]
  .filter(({ path }) => wanted(path) && !NO_BOX.includes(`${kind}.${path}`))
  .map(({ path }) => frameName(kind, path))
  // A band list has a second box for the description, on the row that adds a band.
  .flatMap((name) => (name === 'descriptors/description' ? [name, 'descriptors/new'] : [name]))))].sort();

describe('editor guard: Chip boxes and the field table', () => {
  it('has a panel for every editor section', () => {
    renderWorldEditorBench(CHIP_WORLD, 'advanced');
    const sections = within(screen.getByRole('tablist', { name: 'Editor Sections' }));
    const opened = new Set(PANELS.map((panel) => sections.getByRole('tab', { name: new RegExp(`^${panel.section}$`) })));
    expect(sections.getAllByRole('tab').filter((tab) => !opened.has(tab)).map((tab) => tab.textContent)).toEqual([]);
  });

  it('has a panel for every listed field', () => {
    const covered = new Set(PANELS.flatMap((panel) => panel.fields.flatMap(([kind, wanted]) =>
      CHIP_FIELDS[kind].filter(({ path }) => wanted(path)).map(({ path }) => `${kind}.${path}`))));
    const table = Object.entries(CHIP_FIELDS).flatMap(([kind, fields]) => fields.map(({ path }) => `${kind}.${path}`));
    expect(table.filter((field) => !covered.has(field))).toEqual([]);
  });

  it.each(PANELS)('$section $row $press.name: its Chip boxes are its listed fields', async (panel) => {
    renderWorldEditorBench(CHIP_WORLD, 'advanced');
    openEditorTab(new RegExp(`^${panel.section}$`));
    if (panel.row) {
      const rows = screen.getAllByText(panel.row, { exact: true }).filter((el) => !el.closest('[data-chip-palette]'));
      fireEvent.click(rows[panel.nth ?? 0]);
    }
    if (panel.press) fireEvent.click(screen.getByRole(panel.press.role, { name: panel.press.name }));
    expect([...(await chipBoxes())].sort()).toEqual(listed(panel));
  });
});
