import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { writeTourRecord } from '@/lib/authoringTour/progress';
import { TOUR_STEPS } from '@/lib/authoringTour/steps';
import { passTime } from '@/test/fakeClock';
import type { RedrawRow } from '@/test/redraws';

/** Puts the tour of the redraw test's world (`w1`) on a step. */
const tourAt = async (step: string) => {
  act(() => writeTourRecord('w1', { step, items: {} }));
  await passTime(2000);
};

// Previous, since Next saves the world first and the save parts redraw for that.
const stepBack = async (to: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Previous', hidden: true }));
  await passTime(1000);
  const heading = TOUR_STEPS.find((step) => step.id === to)!.heading();
  expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
};

// Next saves the world before it moves.
const stepOn = async (to: string) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Next', hidden: true })); });
  await passTime(1000);
  const heading = TOUR_STEPS.find((step) => step.id === to)!.heading();
  expect(screen.getAllByText(heading).length).toBeGreaterThan(0);
};

// The parts that draw nothing but read the open tab.
const ON_TAB = ['surface run', 'scripts run', 'import media run', 'entity pick', 'layout host', 'history place'];

const onSameTab = { from: 'world-ai-description', to: 'world-name' };
const toAnotherTab = { from: 'add-location', to: 'world-thumbnail' };

// A write that leaves every tour answer as it was. `tour run` reads the whole world, since a step's test can
// read any list. The In Game pane reads it too, in a child of its counted panel, which stays still. The rest follow
// the dirty flag, and
// `bench run` scans every list.
const quietWrite = (['desktop', 'mobile'] as const).map((layout): RedrawRow => ({
  change: 'Write during a tour, changing no answer',
  layouts: [layout],
  redraws: [
    'tour run',
    'history pill', 'save status', 'bench run', 'auto save', 'history host', 'leave',
  ],
  prepare: () => tourAt(onSameTab.from),
  act: async (_layout, game) => {
    act(() => { game.addItemGroup({ id: 'g', name: 'Item Folder', parentId: null, order: 0 }); });
    await passTime(100);
  },
}));

export const rows: RedrawRow[] = [...quietWrite, {
  change: 'Step the tour to a field on the same tab',
  layouts: ['desktop'],
  redraws: ['tour run', 'tour bar', 'tour notes', 'in game panel'],
  prepare: () => tourAt(onSameTab.from),
  act: () => stepBack(onSameTab.to),
}, {
  change: 'Step the tour to a field on the same tab',
  layouts: ['mobile'],
  redraws: ['tour run', 'tour bar', 'tour notes', 'in game sheet'],
  prepare: () => tourAt(onSameTab.from),
  act: () => stepBack(onSameTab.to),
}, {
  change: 'Step the tour to another tab',
  layouts: ['desktop'],
  redraws: [
    'tour run', 'tour bar', 'tour notes', 'in game panel',
    'routes', 'section rail', 'list pane', 'detail footer', 'detail panel', 'overview form', 'world details', ...ON_TAB,
  ],
  // The tour reveals its field after the tab opens.
  twice: ['overview form'],
  prepare: () => tourAt(toAnotherTab.from),
  act: () => stepBack(toAnotherTab.to),
}, {
  change: 'Step the tour to another tab',
  layouts: ['mobile'],
  redraws: ['detail panel', 
    'tour run', 'tour bar', 'tour notes', 'in game sheet',
    'routes', 'sections bar', 'mobile list holder', 'palette', 'overview form', 'world details', ...ON_TAB,
  ],
  twice: ['overview form'],
  prepare: () => tourAt(toAnotherTab.from),
  act: () => stepBack(toAnotherTab.to),
}, {
  change: 'Step the tour on, which saves first',
  layouts: ['desktop'],
  // The save stamps the overview, which `linking host` reads, and marks the history's saved step.
  redraws: ['tour run', 'tour bar', 'tour notes', 'in game panel', 'linking host', 'history pill', 'save status', 'auto save'],
  twice: ['save status', 'tour notes', 'tour run'],
  thrice: ['auto save'],
  prepare: () => tourAt(onSameTab.to),
  act: () => stepOn(onSameTab.from),
}, {
  change: 'Step the tour on, which saves first',
  layouts: ['mobile'],
  redraws: ['tour run', 'tour bar', 'tour notes', 'in game sheet', 'linking host', 'history pill', 'save status', 'auto save'],
  twice: ['save status', 'tour notes', 'tour run'],
  thrice: ['auto save'],
  prepare: () => tourAt(onSameTab.to),
  act: () => stepOn(onSameTab.from),
}];
