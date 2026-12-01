import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { panelWorld } from '@/test/panelBench';
import { renderTraitsTab } from '@/test/traitsTabBench';
import type { World } from '@/types';

/**
 * What the World Editor's trait panel puts on screen, driven through the real editor.
 *
 * The panel splits its field groups across its own tabs, so a group that loses a field, gains a duplicate,
 * lands out of order, or lands on the wrong tab shows up here as a changed label list. Pins and Scripts are
 * Advanced only, so Simple mode shows the other four.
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

const WORLD: World = panelWorld({
  stats: [
    { id: 's1', name: 'Warmth', type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [] },
    { id: 's2', name: 'Damp', type: 'number', description: '', min: 0, max: 10, value: 1, regen: 0, descriptors: [] },
  ],
  placeholders: [{ id: 'p1', name: 'Hair Color', values: [{ id: 'v1', text: 'copper' }] }],
  traitGroups: [{ id: 'g1', name: 'Upbringing', parentId: null }],
  traits: [
    {
      id: 't1', name: 'Sedge-Born', playerDescription: 'Fen-raised.', aiDescription: 'Grew up in the fen.',
      modifiers: [{ id: 'r0', kind: 'stat', statId: 's1', facet: 'min', amount: 2 }],
      placeholderPins: [{ placeholderId: 'p1', value: 'copper' }],
    },
    // A second trait in a group of its own, so the persistence case crosses a group boundary.
    { id: 't2', name: 'Marsh-Wed', groupId: 'g1', modifiers: [] },
  ],
} as Partial<World>);

const FIELD_LABELS =
  /^(Name|Player-Facing Description|AI-Facing Description|Requires|Modifiers|Stat Availability|Sliders|Colors|Placeholder Pins)$/;

/** Every field label the panel shows, in document order. The panel's own strip carries a Modifiers tab and a
 *  Details tab, so the match is taken from the panel body rather than the whole editor. */
const panelLabels = () =>
  screen.getAllByText(FIELD_LABELS)
    .filter((el) => !el.closest('[role="tablist"], [data-collapsing-measure]'))
    .map((el) => el.textContent);

/** The segmented rows the panel shows, in document order. */
const panelRows = () => screen.getAllByRole('radiogroup').map((el) => el.getAttribute('aria-label'));

/** The trait panel's own strip. The editor's top-level strip carries a Stats tab of its own, so every read
 *  and click here is taken from the named strip rather than by tab name. */
const panelStrip = () => screen.queryByRole('tablist', { name: 'Trait Fields' });

const panelTabNames = () => {
  const strip = panelStrip();
  return strip ? within(strip).getAllByRole('tab').map((el) => el.textContent) : [];
};

const panelTab = (name: string) =>
  within(screen.getByRole('tablist', { name: 'Trait Fields' })).getByRole('tab', { name });

const openPanelTab = (name: string) => fireEvent.mouseDown(panelTab(name));

const selectTrait = (name: string) => {
  fireEvent.click(screen.getByText(name));
};

beforeEach(() => { localStorage.clear(); });

describe('the World Editor trait panel tabs', () => {
  it('offers six tabs in Advanced mode and opens on Details', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    expect(panelTabNames()).toEqual(['Details', 'Availability', 'Modifiers', 'Appearance', 'Pins', 'Scripts']);
    expect(panelTab('Details')).toHaveAttribute('aria-selected', 'true');
  });

  it('puts what the trait is on Details, and nothing else', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    expect(panelLabels()).toEqual(['Name', 'Player-Facing Description', 'AI-Facing Description']);
    expect(screen.queryByRole('radiogroup', { name: 'Starts' })).toBeNull();
  });

  it('puts the Mode, Starts and In Game rows and Requires on Availability, and nothing else', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Availability');
    expect(panelLabels()).toEqual(['Requires']);
    expect(panelRows()).toEqual(['Mode', 'Starts', 'In Game']);
  });

  it('puts the rows section whole on Modifiers, with its add token', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Modifiers');
    expect(panelLabels()).toEqual(['Modifiers']);
    expect(screen.getByRole('button', { name: 'Add a modifier…' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About Modifiers' })).toBeInTheDocument();
  });

  it('shows Stat Availability on no tab in Advanced mode', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    const names = panelTabNames();
    expect(names).toHaveLength(6);
    for (const name of names) {
      openPanelTab(name!);
      expect(panelTab(name!)).toHaveAttribute('aria-selected', 'true');
      expect(screen.queryByText(/Stat Availability/), name!).toBeNull();
    }
  });

  it('puts Sliders and Colors on Appearance, in that order, and none of them on Modifiers', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Appearance');
    expect(panelLabels()).toEqual(['Sliders', 'Colors']);
    expect(screen.getByRole('button', { name: 'About Sliders' })).toBeInTheDocument();
    expect(screen.queryByText('Body Sliders')).toBeNull();
    openPanelTab('Modifiers');
    expect(panelLabels()).toEqual(['Modifiers']);
  });

  it('keeps Appearance in Simple mode', () => {
    renderTraitsTab(WORLD, 'simple');
    selectTrait('Sedge-Born');
    openPanelTab('Appearance');
    expect(panelLabels()).toEqual(['Sliders', 'Colors']);
  });

  it('puts the pin section whole on Pins', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Pins');
    expect(panelLabels()).toEqual(['Placeholder Pins']);
    expect(screen.getByRole('button', { name: 'About Placeholder Pins' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Pinned Value' })).toHaveValue('copper');
  });

  it('puts the script section on Scripts, where Add Script gives the trait a Before the AI script', async () => {
    const { ctx } = renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Scripts');
    // The help topic keeps its stat code title until the help catches up.
    expect(screen.getByRole('button', { name: 'About Scripts' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add Script' }));

    const sedge = ctx().traits.find((trait) => trait.id === 't1');
    expect(sedge?.scripts?.map(({ timing, code }) => ({ timing, code }))).toEqual([{ timing: 'before', code: '' }]);
    const row = screen.getByRole('group', { name: 'Sedge-Born · Before the AI' });
    expect(within(row).getByRole('button', { name: 'Test Code Sedge-Born · Before the AI' })).toBeDisabled();
    // A trait's self is no stat, so its box offers no stat templates.
    expect(within(row).queryByRole('button', { name: /^Templates/ })).toBeNull();
    expect(within(row).getByRole('textbox', { name: 'Name' })).toHaveValue('');
    // The editor arrives on its own chunk, then takes the focus.
    await waitFor(() => {
      const editor = within(row).getAllByRole('textbox').find((el) => el.closest('.cm-editor'));
      expect(editor && (editor === document.activeElement || editor.contains(document.activeElement))).toBe(true);
    });
  });

  it('leaves Simple mode four tabs, with Stat Availability gone from Modifiers', () => {
    renderTraitsTab(WORLD, 'simple');
    selectTrait('Sedge-Born');
    expect(panelTabNames()).toEqual(['Details', 'Availability', 'Modifiers', 'Appearance']);
    openPanelTab('Modifiers');
    expect(panelLabels()).toEqual(['Modifiers']);
    expect(screen.getByRole('button', { name: 'Add a modifier…' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Stat Availability' })).toBeNull();
  });

  it('keeps the chosen tab when the author selects another trait, group or not', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Sedge-Born');
    openPanelTab('Modifiers');
    // Marsh-Wed sits in a group of its own, so this crosses a group boundary as well as a trait.
    fireEvent.click(screen.getByText('Marsh-Wed'));
    expect(panelTab('Modifiers')).toHaveAttribute('aria-selected', 'true');
    expect(panelLabels()).toEqual(['Modifiers']);
  });

  it('shows a trait group its own panel with no strip', () => {
    renderTraitsTab(WORLD, 'advanced');
    selectTrait('Upbringing');
    expect(panelStrip()).toBeNull();
    expect(screen.getByLabelText('Group Name')).toBeInTheDocument();
  });
});
