import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { panelWorld } from '@/test/panelBench';
import { renderStatsTab } from '@/test/statsTabBench';
import type { World } from '@/types';

/**
 * What the World Editor's stat panel puts on screen, driven through the real editor.
 *
 * The panel splits its field groups across its own tabs, so a group that loses a field, gains a duplicate,
 * lands out of order, or lands on the wrong tab shows up here as a changed label list. Simple mode keeps
 * Details and Appearance, and a stat with no number takes Details alone, which is no choice, so its strip
 * goes away.
 */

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

// The real editor arrives on its own chunk and brings CodeMirror with it; the Scripts tab's shape is what these
// cases are about, so the field stands in as a plain box that still names itself.
vi.mock('@/components/prompt/CodeArea', () => ({
  CodeArea: (props: { value: string; ariaLabel: string; label?: string }) => (
    <div><span>{props.label}</span><textarea aria-label={props.ariaLabel} defaultValue={props.value} /></div>
  ),
}));

const WORLD: World = panelWorld({
  stats: [
    {
      id: 's1', name: 'Warmth', type: 'number', description: 'How thawed the traveler is.',
      min: 0, max: 10, value: 4, regen: 0, code: 'return 4;',
      descriptors: [{ id: 'd1', threshold: 3, description: 'chilled' }],
    },
    { id: 's2', name: 'Damp', type: 'number', description: '', min: 0, max: 10, value: 1, regen: 0, descriptors: [] },
    { id: 's3', name: 'Resolve', type: 'percentage', description: '', min: 0, max: 100, value: 50, regen: 0, descriptors: [] },
  ],
} as Partial<World>);
const FIELD_LABELS =
  /^(Name|Type|Description|Min|Max|Base Value|Base Value \(%\)|Regen|Sliders|Colors|Availability|Enabled|Prevent AI Changes|Stat Descriptors|Scripts|Warmth · After the AI)$/;

/** Every field label the panel shows, in document order. The panel's own strip carries a Scripts tab and a
 *  Details tab, so the match is taken from the panel body rather than the whole editor. */
const panelLabels = () =>
  screen.getAllByText(FIELD_LABELS)
    // The strip, with its hidden measuring copies, names tabs, not fields.
    .filter((el) => !el.closest('[role="tablist"], [data-collapsing-root]'))
    .map((el) => el.textContent);

/** The checkbox captions the panel shows, which are spans rather than labeled fields. */
const panelSwitches = () =>
  screen.getAllByText(/^(On by Default|Hidden|Don't Increase|Don't Increase Max|Don't Decrease|Don't Decrease Max)$/)
    .map((el) => el.textContent);

/** One range box, read through its own label. The four carry no accessible name of their own, so the label
 *  is found first and the box taken from the pair it sits in. */
const rangeInput = (label: string) => {
  const tag = screen.getAllByText(label).find((el) => el.tagName === 'LABEL');
  if (!tag) throw new Error(`No range label named ${label}`);
  return tag.parentElement!.querySelector('input') as HTMLInputElement;
};

/** The stat panel's own strip. The editor's top-level one carries a Stats tab of its own, so every read and
 *  click here is taken from the named strip rather than by tab name. */
const panelStrip = () => screen.queryByRole('tablist', { name: 'Stat Fields' });

const panelTabNames = () => {
  const strip = panelStrip();
  return strip ? within(strip).getAllByRole('tab').map((el) => el.textContent) : [];
};

const panelTab = (name: string) =>
  within(screen.getByRole('tablist', { name: 'Stat Fields' })).getByRole('tab', { name });

const openPanelTab = (name: string) => fireEvent.mouseDown(panelTab(name));

const selectStat = (name: string) => {
  fireEvent.click(screen.getByText(name));
};

beforeEach(() => { localStorage.clear(); });

describe('the World Editor stat panel tabs', () => {
  it('offers four tabs in Advanced mode and opens on Details', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    expect(panelTabNames()).toEqual(['Details', 'Appearance', 'Descriptors', 'Scripts']);
    expect(panelTab('Details')).toHaveAttribute('aria-selected', 'true');
  });

  it('puts what the stat is and how it behaves on Details, and nothing else', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    expect(panelLabels()).toEqual([
      'Name', 'Type', 'Description', 'Base Value', 'Min', 'Max', 'Regen',
      'Availability', 'Enabled', 'Prevent AI Changes',
    ]);
    expect(panelSwitches()).toEqual([
      'On by Default', 'Hidden', "Don't Increase", "Don't Increase Max", "Don't Decrease", "Don't Decrease Max",
    ]);
  });

  it('carries both meanings of Availability on one short line, with the definitions behind the info control', async () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    const help = screen.getByText(/On by Default keeps the stat active/);
    expect(help.textContent).toMatch(/Hidden hides it from the player only/);
    // The pair had a paragraph each before; a second line under Availability is the regression.
    expect(screen.queryByText(/Regen and scripts/)).toBeNull();
    await userEvent.click(within(help.parentElement!).getByRole('button', { name: 'More info' }));
    expect(await screen.findByText(/its Regen and scripts run/)).toBeInTheDocument();
  });

  it('puts the descriptor section whole on Descriptors', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    openPanelTab('Descriptors');
    expect(panelLabels()).toEqual(['Stat Descriptors']);
    expect(screen.getByRole('radio', { name: 'Raw' })).toBeInTheDocument();
    expect(screen.getByLabelText('Threshold for chilled')).toBeInTheDocument();
  });

  it('puts the scripts section whole on Scripts', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    openPanelTab('Scripts');
    // The shipped after box loads as one script, captioned by its stat and timing.
    expect(panelLabels()).toEqual(['Scripts', 'Warmth · After the AI']);
    expect(screen.getByLabelText('Code Warmth · After the AI')).toHaveValue('return 4;');
    // Each box carries its own pair: the buttons act on one box, so each names the box it acts on.
    expect(screen.getByRole('button', { name: 'Templates Warmth · After the AI' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Test Code Warmth · After the AI' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Script' })).toBeInTheDocument();
  });

  it('puts Sliders and Colors on Appearance, and Details holds neither', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    expect(screen.queryByText('Sliders')).toBeNull();
    expect(screen.queryByText('Colors')).toBeNull();
    openPanelTab('Appearance');
    expect(panelLabels()).toEqual(['Sliders', 'Colors']);
    expect(screen.queryByText('Regen')).toBeNull();
  });

  it('gives Simple mode Details and Appearance, with the fields that mode has always shown', () => {
    renderStatsTab(WORLD, 'simple');
    selectStat('Warmth');
    expect(panelTabNames()).toEqual(['Details', 'Appearance']);
    expect(panelLabels()).toEqual([
      'Name', 'Type', 'Description', 'Base Value', 'Min', 'Max', 'Regen',
    ]);
    openPanelTab('Appearance');
    expect(panelLabels()).toEqual(['Sliders', 'Colors']);
    expect(screen.queryByText('Enabled')).toBeNull();
    expect(screen.queryByText('On by Default')).toBeNull();
    expect(screen.queryByText('Hidden')).toBeNull();
    expect(screen.queryByText('Stat Descriptors')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Add Script' })).toBeNull();
  });

  it('keeps the chosen tab when the author selects another stat', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    openPanelTab('Descriptors');
    fireEvent.click(screen.getByText('Damp'));
    expect(panelTab('Descriptors')).toHaveAttribute('aria-selected', 'true');
    expect(panelLabels()).toEqual(['Stat Descriptors']);
  });
  it('shows Details when the held Appearance tab meets a stat with no number', () => {
    const odd = { id: 's4', name: 'Mood', type: 'text', description: 'Odd one.', value: 0, regen: 0, descriptors: [] };
    renderStatsTab(panelWorld({ stats: [...WORLD.stats, odd] } as unknown as Partial<World>), 'advanced');
    selectStat('Warmth');
    openPanelTab('Appearance');
    selectStat('Mood');
    expect(panelTabNames()).toEqual(['Details', 'Descriptors']);
    expect(panelTab('Details')).toHaveAttribute('aria-selected', 'true');
    expect(panelLabels()).toContain('Name');
    expect(screen.queryByText('Colors')).toBeNull();
  });

  it('gives a Percentage stat the same four tabs over its pinned range', () => {
    renderStatsTab(WORLD, 'advanced');
    selectStat('Resolve');
    expect(panelTabNames()).toEqual(['Details', 'Appearance', 'Descriptors', 'Scripts']);
    expect(panelLabels()).toEqual([
      'Name', 'Type', 'Description', 'Base Value (%)', 'Min', 'Max', 'Regen',
      'Availability', 'Enabled', 'Prevent AI Changes',
    ]);
    const min = rangeInput('Min');
    const max = rangeInput('Max');
    expect([min.value, max.value]).toEqual(['0', '100']);
    expect([min.disabled, max.disabled]).toEqual([true, true]);
  });
});
describe('the Regen field', () => {
  const regenBox = () => screen.getByRole('spinbutton', { name: 'Regen' });
  /** The unit the trigger shows, without the hidden labels that hold its width. */
  const shownUnit = () => [...screen.getByRole('combobox', { name: 'Regen Unit' }).querySelectorAll('span')]
    .filter((el) => !el.closest('[aria-hidden]') && el.children.length === 0)
    .map((el) => el.textContent).join('');
  const pickRegenUnit = (name: string) => {
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Regen Unit' }), { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('option', { name }), { key: 'Enter' });
  };
  const warmth = (ctx: () => { stats: World['stats'] }) => ctx().stats.find((s) => s.id === 's1')!;

  it('reads per hour by default and stores what is typed as the per-hour rate', () => {
    const { ctx } = renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    expect(shownUnit()).toBe('Hour');
    fireEvent.change(regenBox(), { target: { value: '2' } });
    expect(warmth(ctx).regen).toBe(2);
  });

  it('keeps the number shown when the unit changes, so 2 then Day is 2 per day', () => {
    const { ctx } = renderStatsTab(WORLD, 'advanced');
    selectStat('Warmth');
    fireEvent.change(regenBox(), { target: { value: '2' } });
    pickRegenUnit('Day');
    expect(regenBox()).toHaveValue(2);
    expect(warmth(ctx)).toMatchObject({ regenUnit: 'days' });
    expect(warmth(ctx).regen).toBeCloseTo(2 / 24, 12);
  });

  it('shows a stored per-hour rate in the stat’s own unit', () => {
    const world = panelWorld({
      stats: [{ ...WORLD.stats[0], regen: 0.5, regenUnit: 'days' }],
    } as Partial<World>);
    renderStatsTab(world, 'advanced');
    selectStat('Warmth');
    expect(regenBox()).toHaveValue(12);
    expect(shownUnit()).toBe('Day');
  });
});
