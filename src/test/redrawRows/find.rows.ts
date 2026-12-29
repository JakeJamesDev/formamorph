import { act, fireEvent, screen } from '@testing-library/react';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';

const findField = (layout: Layout) =>
  screen.getByRole<HTMLInputElement>('textbox', { name: layout === 'mobile' ? 'Find' : 'Search World' });

export const rows: RedrawRow[] = [{
  change: 'Type in Find, before the search runs',
  redraws: ['find bar'],
  prepare: async (layout) => {
    if (layout === 'mobile') fireEvent.click(screen.getByRole('button', { name: 'Find and replace' }));
    await passTime(2000);
    act(() => findField(layout).focus());
    await passTime(2000);
  },
  // No time passes, so the search has not run.
  act: (layout) => { fireEvent.change(findField(layout), { target: { value: 'her' } }); },
}];
