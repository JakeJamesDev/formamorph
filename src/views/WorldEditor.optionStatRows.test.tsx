import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { benchEditorWorld, openEditorTab, renderWorldEditorBench } from '@/test/worldEditorBench';
import { HISTORY_FIELD_ATTRIBUTE } from '@/lib/historyField';
import { optionRows, type OptionChange } from '@/test/traitRows';
import type { Entity, Stat, StatGroup, World, WorldOption } from '@/types';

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

const stats: Stat[] = [
  { id: 'gold', name: 'Gold', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 0, descriptors: [] },
  { id: 'hunger', name: 'Hunger', type: 'number', description: '', min: 0, max: 100, value: 0, regen: 0, descriptors: [] },
];
const wolf = { id: 'wolf', name: 'Wolf', stats: [{ ...stats[0], id: 'health', name: 'Health' }] } as Entity;
const optionsWith = (hard: OptionChange[] = []): WorldOption[] => [
  {
    id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: true, default: 'easy',
    values: [{ id: 'easy', name: 'Easy' }, { id: 'hard', name: 'Hard', ...(hard.length ? { modifiers: optionRows(hard) } : {}) }],
  },
  { id: 'hc', name: 'Hardcore', type: 'boolean', shownToPlayer: true, midGame: true, default: false },
  { id: 'size', name: 'Size', type: 'number', shownToPlayer: true, midGame: false, min: 0, max: 5, default: 0 },
];
const worldWith = (hard: OptionChange[] = []): World => benchEditorWorld({ options: optionsWith(hard), stats, entities: [wolf] } as Partial<World>);

/** Pick a Select's option by keyboard: a click needs pointer capture, which jsdom lacks. */
const pickOption = (trigger: HTMLElement, name: string) => {
  fireEvent.keyDown(trigger, { key: 'Enter' });
  fireEvent.keyDown(screen.getByRole('option', { name }), { key: 'Enter' });
};
/** One Option value's stat change list. */
const list = (name: string) => screen.getByRole('region', { name });
/** Each sentence's text in `scope`, top to bottom. */
const sentences = (scope: HTMLElement) => within(scope).queryAllByRole('paragraph').slice(1).map((p) => p.textContent);
const token = (scope: HTMLElement, name: RegExp, index = 0) => within(scope).getAllByRole('button', { name })[index];
const add = (scope: HTMLElement) => fireEvent.click(within(scope).getByRole('button', { name: 'Add a modifier…' }));
/** A picker row's name, the breadcrumb left out; a page row reads its aria label. */
const rowName = (o: HTMLElement) => o.getAttribute('aria-label') ?? o.querySelector(':scope > span.min-w-0')?.textContent ?? o.textContent;
/** Open a row's stat token and its picker. */
const openStatPicker = (scope: HTMLElement, index = 0) => {
  fireEvent.click(token(scope, /^Stat:/, index));
  fireEvent.click(screen.getByRole('combobox', { name: 'Stat' }));
};
/** Pick a row's stat in its picker, through `page` ("World" or an entity's name) when the list is long enough to
 *  page. */
const pickStat = (scope: HTMLElement, page: string, target: string, index = 0) => {
  openStatPicker(scope, index);
  const pageRow = screen.queryByRole('option', { name: new RegExp(`^${page},`) });
  if (pageRow) fireEvent.click(pageRow);
  fireEvent.click(screen.getAllByRole('option').find((o) => rowName(o) === target)!);
};
/** Set a row's facet through its stat token and its amount through its amount token. */
const setAmount = (scope: HTMLElement, facet: string | null, amount: string | null, index = 0) => {
  if (facet) {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    fireEvent.click(token(scope, /^Stat:/, index));
    pickOption(screen.getByRole('combobox', { name: 'Facet' }), facet);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  }
  if (amount !== null) {
    fireEvent.click(token(scope, /^Amount:/, index));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Amount' }), { target: { value: amount } });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  }
};

const hardOf = (bench: ReturnType<typeof renderWorldEditorBench>) => {
  const option = bench.ctx().options.find((o) => o.id === 'diff');
  return option?.type === 'choice' ? option.values.find((v) => v.id === 'hard') : undefined;
};
const openDifficulty = () => {
  openEditorTab(/Options/);
  fireEvent.click(screen.getByRole('button', { name: 'Select Difficulty' }));
};

beforeEach(() => { localStorage.clear(); });

describe('stat rows on the Options tab', () => {
  it('reads each stat change as a sentence naming the owner, the stat and a non-Starting facet', () => {
    renderWorldEditorBench(worldWith([
      { statId: 'gold', value: 100, type: 'starting' },
      { statId: 'health', ownerId: 'wolf', value: -2, type: 'regen' },
      { statId: 'gold', value: 20, type: 'max' },
      { statId: 'gone', value: 1, type: 'min' },
    ]), 'advanced');
    openDifficulty();
    expect(sentences(list('Hard Stat Changes'))).toEqual([
      'Modify Gold by +100.',
      'Modify Wolf: Health Regen by -2 per hour.',
      'Modify Gold Max by +20.',
      'Modify a stat Min by +1.',
    ]);
    expect(sentences(list('Easy Stat Changes'))).toEqual([]);
  });

  it('adds a Starting row on one click, and edits its stat, facet and amount', () => {
    const bench = renderWorldEditorBench(worldWith(), 'advanced');
    openDifficulty();
    const hard = list('Hard Stat Changes');
    add(hard);
    expect(hardOf(bench)?.modifiers).toEqual([{ id: expect.any(String), kind: 'stat', statId: '', facet: 'value', amount: 0 }]);
    expect(sentences(hard)).toEqual(['Modify a stat by +0.']);

    pickStat(hard, 'World', 'Gold');
    setAmount(hard, 'Regen', '-50');
    expect(screen.queryByRole('button', { name: 'Add Stat Availability' })).toBeNull();
    expect(hardOf(bench)).toEqual({ id: 'hard', name: 'Hard', modifiers: [{ id: expect.any(String), kind: 'stat', statId: 'gold', facet: 'regen', amount: -50 }] });
    expect(sentences(hard)).toEqual(['Modify Gold Regen by -50 per hour.']);
  });

  it('offers Starting Value in place of Value, and writes it as the value facet', () => {
    const bench = renderWorldEditorBench(worldWith([{ statId: 'gold', value: 3, type: 'min' }]), 'advanced');
    openDifficulty();
    fireEvent.click(token(list('Hard Stat Changes'), /^Stat:/));
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Facet' }), { key: 'Enter' });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Starting Value', 'Min', 'Max', 'Regen']);
    fireEvent.keyDown(screen.getByRole('option', { name: 'Starting Value' }), { key: 'Enter' });
    expect(hardOf(bench)?.modifiers).toEqual(optionRows([{ statId: 'gold', value: 3, type: 'starting' }]));
  });

  it('keeps each row\'s id and owner on write-back', () => {
    const bench = renderWorldEditorBench(worldWith([
      { statId: 'health', ownerId: 'wolf', value: 4, type: 'max' },
      { statId: 'gold', value: 7, type: 'starting' },
      { statId: 'hunger', value: 1, type: 'regen' },
    ]), 'advanced');
    openDifficulty();
    const hard = list('Hard Stat Changes');
    setAmount(hard, null, '9', 0);
    setAmount(hard, null, '8', 1);
    setAmount(hard, 'Max', null, 2);
    expect(hardOf(bench)?.modifiers).toEqual([
      { id: 'r0', kind: 'stat', statId: 'health', ownerId: 'wolf', facet: 'max', amount: 9 },
      { id: 'r1', kind: 'stat', statId: 'gold', facet: 'value', amount: 8 },
      { id: 'r2', kind: 'stat', statId: 'hunger', facet: 'max', amount: 1 },
    ]);
  });

  it('moves a row between a global stat and an entity\'s, setting and dropping the owner', () => {
    const blueprints: StatGroup = { id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' };
    const many: Stat[] = Array.from({ length: 16 }, (_, i) => ({ ...stats[0], id: `s${i}`, name: `Stat ${i}` }));
    const howl: Stat = { ...stats[0], id: 'howl', name: 'Howl', groupId: 'bp' };
    const linked = { ...wolf, statLinks: [{ id: 'w-howl', originalId: 'howl', kind: 'stat', originalName: 'Howl', groupId: null }] } as Entity;
    const bench = renderWorldEditorBench(benchEditorWorld({
      options: optionsWith([{ statId: 's0', value: 2, type: 'min' }]), stats: [...many, howl], statGroups: [blueprints], entities: [linked],
    } as Partial<World>), 'simple');
    openDifficulty();
    const hard = list('Hard Stat Changes');

    openStatPicker(hard);
    expect(screen.getAllByRole('option').map(rowName)).toEqual(['World, 16 available, opens a page', 'Wolf, 2 available, opens a page']);
    fireEvent.click(screen.getByRole('option', { name: /^Wolf,/ }));
    expect(screen.getAllByRole('option').map(rowName)).toEqual(['Wolf: Health', 'Wolf: Howl']);
    fireEvent.click(screen.getAllByRole('option').find((o) => rowName(o) === 'Wolf: Howl')!);
    expect(hardOf(bench)?.modifiers).toEqual(optionRows([{ statId: 'howl', ownerId: 'wolf', value: 2, type: 'min' }]));
    expect(sentences(hard)).toEqual(['Modify Wolf: Howl Min by +2.']);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    pickStat(hard, 'World', 'Stat 3');
    expect(hardOf(bench)?.modifiers).toEqual(optionRows([{ statId: 's3', value: 2, type: 'min' }]));
  });

  it('removes one row, and the list when it empties', () => {
    const bench = renderWorldEditorBench(worldWith([{ statId: 'gold', value: 1, type: 'min' }, { statId: 'gold', value: 2, type: 'max' }]), 'advanced');
    openDifficulty();
    const hard = list('Hard Stat Changes');
    fireEvent.click(within(hard).getAllByRole('button', { name: 'Remove Stat' })[0]);
    expect(hardOf(bench)?.modifiers).toEqual([{ id: 'r1', kind: 'stat', statId: 'gold', facet: 'max', amount: 2 }]);
    fireEvent.click(within(hard).getByRole('button', { name: 'Remove Stat' }));
    expect(hardOf(bench)).toEqual({ id: 'hard', name: 'Hard' });
  });

  it('frames each token under its row\'s data path', () => {
    renderWorldEditorBench(worldWith([{ statId: 'gold', value: 1, type: 'min' }, { statId: 'gold', value: 2, type: 'max' }]), 'advanced');
    openDifficulty();
    const fields = [...list('Hard Stat Changes').querySelectorAll(`[${HISTORY_FIELD_ATTRIBUTE}]`)].map((n) => n.getAttribute(HISTORY_FIELD_ATTRIBUTE));
    expect(fields).toEqual([
      'values/hard/modifiers/r0/statId', 'values/hard/modifiers/r0/facet', 'values/hard/modifiers/r0/amount',
      'values/hard/modifiers/r1/statId', 'values/hard/modifiers/r1/facet', 'values/hard/modifiers/r1/amount',
    ]);
  });

  it('adds a stat change to a boolean’s Off state only', () => {
    const bench = renderWorldEditorBench(worldWith(), 'advanced');
    openEditorTab(/Options/);
    fireEvent.click(screen.getByRole('button', { name: 'Select Hardcore' }));
    expect(screen.getByText('Stat Changes When On')).toBeInTheDocument();
    const off = list('Off Stat Changes When Off');
    add(off);
    pickStat(off, 'World', 'Gold');
    setAmount(off, null, '100');

    expect(bench.ctx().options.find((o) => o.id === 'hc')).toMatchObject({
      offModifiers: [{ id: expect.any(String), kind: 'stat', statId: 'gold', facet: 'value', amount: 100 }],
    });
    expect(bench.ctx().options.find((o) => o.id === 'hc')).not.toHaveProperty('onModifiers', expect.anything());
    const framesIn = (scope: HTMLElement) => [...scope.querySelectorAll(`[${HISTORY_FIELD_ATTRIBUTE}]`)].map((n) => n.getAttribute(HISTORY_FIELD_ATTRIBUTE)?.split('/')[0]);
    expect(new Set(framesIn(off))).toEqual(new Set(['offModifiers']));
    const on = list('On Stat Changes When On');
    add(on);
    expect(new Set(framesIn(on))).toEqual(new Set(['onModifiers']));
  });

  it('offers no stat rows on a number Option, and no toggles outside Advanced', () => {
    renderWorldEditorBench(worldWith(), 'simple');
    openDifficulty();
    expect(screen.getAllByRole('button', { name: 'Add a modifier…' })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Add Stat Availability' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Select Size' }));
    expect(screen.queryByRole('button', { name: 'Add a modifier…' })).toBeNull();
  });
});
