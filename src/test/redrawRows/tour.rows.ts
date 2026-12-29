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

const onSameTab = { from: 'world-ai-description', to: 'world-name' };
const toAnotherTab = { from: 'add-location', to: 'world-thumbnail' };

export const rows: RedrawRow[] = [{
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
    'routes', 'section rail', 'list pane', 'palette', 'detail footer',
  ],
  prepare: () => tourAt(toAnotherTab.from),
  act: () => stepBack(toAnotherTab.to),
}, {
  change: 'Step the tour to another tab',
  layouts: ['mobile'],
  redraws: [
    'tour run', 'tour bar', 'tour notes', 'in game sheet',
    'routes', 'sections bar', 'mobile list holder', 'palette',
  ],
  prepare: () => tourAt(toAnotherTab.from),
  act: () => stepBack(toAnotherTab.to),
}];
