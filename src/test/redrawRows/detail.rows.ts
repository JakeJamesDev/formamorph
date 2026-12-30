import { fireEvent, screen } from '@testing-library/react';
import { passTime } from '@/test/fakeClock';
import type { RedrawRow } from '@/test/redraws';
import { openEditorTab } from '@/test/worldEditorBench';

/** Mobile pushes the detail over the list. The holder of both redraws for that push, and the shell does not. */
export const rows: RedrawRow[] = [{
  change: 'Open an entity on its own screen',
  layouts: ['mobile'],
  // The last three draw nothing and read the selection.
  redraws: ['detail panel', 'mobile list holder', 'palette', 'entity list', 'entity detail', 'entity actions', 'layout host', 'history place', 'selection run'],
  prepare: async () => {
    openEditorTab(/Entities/);
    await passTime(2000);
  },
  act: async () => {
    fireEvent.click(screen.getByText('Odd Wick'));
    await passTime(100);
  },
}];
