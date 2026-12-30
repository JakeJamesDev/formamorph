import { act, fireEvent, screen } from '@testing-library/react';
import { SAVED_HOLD_MS } from '@/components/editor/useSaveStatus';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import type { RedrawRow } from '@/test/redraws';
import { openEditorTab, pickEditorMode } from '@/test/worldEditorBench';

const rename = async () => {
  fireEvent.change(document.getElementById('worldName')!, { target: { value: 'Renamed' } });
  await passTime(100);
};

// Both layouts. `bench run` owns the mode's effect on the Bench and draws nothing. The rest after `routes`
// draw nothing and read the mode's tab tables.
const ADVANCED = [
  'bench run', 'mode switch', 'palette', 'routes', 'history host', 'history place', 'layout host', 'selection run', 'entity pick',
];

export const rows: RedrawRow[] = [{
  change: 'Saved fades to the muted Save',
  // `auto save` owns the status and draws nothing.
  redraws: ['save status', 'auto save'],
  prepare: async () => {
    await rename();
    // Past the Bench's rescan of the edit, so only the save is left in flight.
    await passTime(2000);
    await act(async () => { fireEvent.keyDown(window, { key: 's', ctrlKey: true }); });
    await passTime(1000);
    expect(document.querySelector('[data-save-face="saved"]')).not.toHaveAttribute('aria-hidden', 'true');
  },
  act: () => passTime(SAVED_HOLD_MS),
}, {
  change: 'Open the Add From Library picker',
  redraws: ['add from library'],
  prepare: async () => {
    openEditorTab(/Entities/);
    await passTime(2000);
    fireEvent.click(screen.getByRole('button', { name: 'Add to Entities' }));
  },
  act: () => { fireEvent.click(screen.getByRole('button', { name: 'Add From Library…' })); },
}, {
  change: 'Press Back with unsaved edits',
  redraws: ['exit prompt'],
  prepare: rename,
  act: () => { fireEvent.click(screen.getByRole('button', { name: /back/i })); },
}, {
  change: 'Switch from Simple to Advanced',
  layouts: ['desktop'],
  redraws: [
    ...ADVANCED,
    'find bar', 'section rail', 'overview form', 'world details',
  ],
  prepare: () => passTime(100),
  act: async () => { pickEditorMode('Advanced'); await passTime(100); },
}, {
  change: 'Switch from Simple to Advanced',
  layouts: ['mobile'],
  redraws: [
    ...ADVANCED,
    'mobile list holder', 'sections bar', 'overview form', 'world details',
  ],
  prepare: () => passTime(100),
  act: async () => { pickEditorMode('Advanced'); await passTime(100); },
}];
