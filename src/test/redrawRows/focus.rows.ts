import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import type { RedrawRow } from '@/test/redraws';

/** A click as the field watcher sees it. `react-resizable-panels` cancels each `pointerdown` in jsdom, so `userEvent` cannot move focus. */
const press = async (field: HTMLElement) => {
  act(() => {
    field.focus();
    fireEvent.pointerUp(field);
  });
  // Longer than any follow-up the editor schedules after a press.
  await passTime(2000);
  expect(field).toHaveFocus();
};

const byId = (id: string) => document.getElementById(id)!;

export const rows: RedrawRow[] = [{
  change: 'Click into another field',
  redraws: [],
  prepare: () => press(byId('worldName')),
  act: () => press(byId('worldAuthor')),
}, {
  change: 'Click into Search World and out again',
  // Mobile has no docked field.
  layouts: ['desktop'],
  redraws: [],
  prepare: () => press(byId('worldName')),
  act: async () => {
    await press(screen.getByRole('textbox', { name: 'Search World' }));
    await press(byId('worldName'));
  },
}];
