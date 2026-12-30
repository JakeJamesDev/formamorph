import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { asMobile, benchEditorWorld, renderWorldEditorBench, saveAnnouncement } from '@/test/worldEditorBench';
import { AUTHORING_TOUR_OFFER_ID, markTutorialSeen, resetTutorials } from '@/lib/tutorials';
import { reloadTourProgress, writeTourRecord } from '@/lib/authoringTour/progress';
import type { World } from '@/types';

/** The World Editor's mobile footer and pushed detail: one footer row, Export World once, and a detail with the full height. */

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

const WORLD = benchEditorWorld({});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** True when each element comes after the one before it in the document. */
const inOrder = (elements: HTMLElement[]) => elements.every((el, i) => i === 0
  || (elements[i - 1].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
/** The one face a stacked Save face shows. */
const shownFace = (face: HTMLElement) => face.querySelector('[data-save-face][aria-hidden="false"]')?.getAttribute('data-save-face');
const filterBox = () => screen.queryByPlaceholderText('Filter Entities');
const addMenu = () => screen.queryByRole('button', { name: 'Add to Entities' });

let undoMobile: (() => void) | null = null;
beforeEach(() => {
  localStorage.clear();
  resetTutorials();
  reloadTourProgress();
  undoMobile = asMobile();
});
afterEach(() => { undoMobile?.(); undoMobile = null; });

describe('World Editor footer (mobile)', () => {
  it('shows an icon-only Save and its menu on Overview in Simple, with Export World inside the menu', async () => {
    renderWorldEditorBench(WORLD, 'simple', { initialTab: 'overview' });
    expect(screen.queryByRole('button', { name: 'Export World' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Optimize Images' })).toBeNull();
    expect(inOrder([button('Save'), button('Save options')])).toBe(true);
    expect(button('Save')).toHaveTextContent(/^$/);

    fireEvent.click(button('Save options'));
    expect(await screen.findAllByRole('button', { name: 'Export World' })).toHaveLength(1);
  });

  it('shows no Optimize Images and no world-actions menu on Overview in Advanced', () => {
    renderWorldEditorBench(WORLD, 'advanced', { initialTab: 'overview' });
    expect(screen.queryByRole('button', { name: 'More world actions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Export World' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Optimize Images' })).toBeNull();
    expect(inOrder([button('Save'), button('Save options')])).toBe(true);
  });

  it.each(['entities', 'dictionary'] as const)('leads with Save to Library on %s, then Save', (tab) => {
    renderWorldEditorBench(WORLD, 'advanced', { initialTab: tab });
    expect(inOrder([button('Save to Library'), button('Save')])).toBe(true);
    expect(screen.queryByRole('button', { name: 'Optimize Images' })).toBeNull();
  });

  it('leaves Save to Library off a tab with no selected content', () => {
    renderWorldEditorBench(WORLD, 'advanced', { initialTab: 'locations' });
    expect(screen.queryByRole('button', { name: 'Save to Library' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Optimize Images' })).toBeNull();
    expect(button('Save')).toBeInTheDocument();
  });

  it('enables Save once the world has a change', () => {
    renderWorldEditorBench(WORLD, 'simple', { initialTab: 'entities' });
    expect(button('Save')).toBeDisabled();
    fireEvent.click(button('Add to Entities'));
    fireEvent.click(button('Add Entity'));
    expect(button('Save')).toBeEnabled();
  });

  it('morphs the icon-only Save to the check on a save, with no label and the live region saying Saved', async () => {
    renderWorldEditorBench(WORLD, 'simple', { initialTab: 'entities' });
    fireEvent.click(button('Add to Entities'));
    fireEvent.click(button('Add Entity'));
    const face = button('Save');
    expect(shownFace(face)).toBe('save');
    await act(async () => { fireEvent.click(face); });

    await waitFor(() => expect(shownFace(face)).toBe('saved'));
    expect(face.querySelector('[data-save-face="saved"] .lucide-check')).not.toBeNull();
    expect(face).toHaveTextContent(/^$/);
    expect(face).toHaveClass('bg-success');
    expect(saveAnnouncement(face)).toBe('Saved');
  });
});

describe('World Editor detail (mobile)', () => {
  it('covers the + and filter row while an item is open, and Back brings the row back', () => {
    renderWorldEditorBench(WORLD, 'advanced', { initialTab: 'entities' });
    expect(filterBox()).not.toBeNull();
    expect(addMenu()).not.toBeNull();

    fireEvent.click(screen.getByText('Odd Wick'));
    expect(filterBox()).toBeNull();
    expect(addMenu()).toBeNull();

    fireEvent.click(button('Back to Entities'));
    expect(filterBox()).not.toBeNull();
    expect(addMenu()).not.toBeNull();
  });
});

// Cast: the overview type requires fields that a New World overview does not have.
const NEW_WORLD = benchEditorWorld({
  worldOverview: {
    name: 'New World', description: 'A blank world ready for editing', author: '', thumbnail: null, bgm: null,
    systemPrompt: '', tags: [],
  },
} as unknown as Partial<World>);

describe('Authoring Tour anchors (mobile)', () => {
  it('points the Save note at the footer Save icon', async () => {
    renderWorldEditorBench(NEW_WORLD, 'simple', { newWorld: true });
    const offer = await screen.findByRole('dialog', { name: 'Take the Authoring Tour?' });
    fireEvent.click(within(offer).getByRole('button', { name: 'Start Tour' }));
    const first = await screen.findByRole('dialog', { name: 'World Name' });
    fireEvent.click(within(first).getByRole('button', { name: 'Use Example' }));
    await act(async () => { fireEvent.click(within(first).getByRole('button', { name: 'Next' })); });

    expect(await screen.findByRole('dialog', { name: 'Your World Is Saved' })).toBeInTheDocument();
    const anchors = document.querySelectorAll('[data-tour-anchor="save"]');
    expect(anchors).toHaveLength(1);
    expect(anchors[0]).toBe(button('Save'));
  });

  it('closes the open detail on an add step, so the step reaches the +', async () => {
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(WORLD.id, { step: 'location-starting', items: { location: 'harbor' } });
    renderWorldEditorBench(WORLD, 'simple');
    const starting = await screen.findByRole('dialog', { name: 'Starting Location' });
    expect(screen.queryByRole('button', { name: 'Add to Locations' })).toBeNull();

    await act(async () => { fireEvent.click(within(starting).getByRole('button', { name: 'Next' })); });
    // The tour's first save shows its one-time note before the step.
    const saved = await screen.findByRole('dialog', { name: 'Your World Is Saved' });
    fireEvent.click(within(saved).getByRole('button', { name: 'Got It' }));
    expect(await screen.findByRole('dialog', { name: 'Add a Second Location' })).toBeInTheDocument();
    expect(document.querySelector('[data-tour-anchor="list-add"]'))
      .toContainElement(button('Add to Locations'));
  });

  it.each([
    {
      step: 'add-entity', title: 'Add an Entity', row: 'New Entity', field: 'entity-name',
      add: async () => { fireEvent.click(addMenu()!); fireEvent.click(await screen.findByRole('button', { name: 'Add Entity' })); },
    },
    {
      step: 'add-dictionary-entry', title: 'Add a Dictionary Entry', row: 'Untitled', field: 'dictionary-name',
      add: async () => { fireEvent.click(button('Add entry')); },
    },
  ])('returns to the list once $step has its item, after the add and from Back to Tour', async ({ step, title, row, field, add }) => {
    const world = benchEditorWorld({ dictionaries: [{ id: 'lore', name: 'Lore', enabled: true, entries: [] }] } as unknown as Partial<World>);
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(world.id, { step, items: {} });
    renderWorldEditorBench(world, 'simple');
    await screen.findByRole('dialog', { name: title });
    await act(add);
    const detail = () => document.querySelector(`[data-tour-anchor="${field}"]`);
    const next = async () => within(await screen.findByRole('dialog', { name: title })).getByRole('button', { name: 'Next' });
    expect(await next()).toBeEnabled();
    expect(detail()).toBeNull();

    fireEvent.click(screen.getByText(row));
    await waitFor(() => expect(detail()).not.toBeNull());
    fireEvent.click(button('Back to Tour'));
    expect(await next()).toBeEnabled();
    expect(detail()).toBeNull();
  });

  it('points the last step at the header Test Bench', async () => {
    markTutorialSeen(AUTHORING_TOUR_OFFER_ID);
    writeTourRecord(NEW_WORLD.id, { step: 'play', items: {} });
    renderWorldEditorBench(NEW_WORLD, 'simple', { onPlay: vi.fn() });
    expect(await screen.findByRole('dialog', { name: 'Play Your World' })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('[data-tour-anchor="test-bench"]')).toHaveLength(1));
    expect(document.querySelector('[data-tour-anchor="test-bench"]'))
      .toContainElement(button(/^Test Bench/));
  });
});
