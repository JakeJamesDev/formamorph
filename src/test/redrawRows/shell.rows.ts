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

// Both layouts. The Bench and tour parts read values whose holders renew on a mode switch.
const ADVANCED = [
  'bench run', 'mode switch', 'bench button', 'tour bar', 'palette', 'bench drawer', 'replace source', 'routes', 'tour notes',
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
    'find bar', 'list pane', 'section rail', 'detail footer', 'bench dock',
    'in game panel',
  ],
  prepare: () => passTime(100),
  act: async () => { pickEditorMode('Advanced'); await passTime(100); },
}, {
  change: 'Switch from Simple to Advanced',
  layouts: ['mobile'],
  redraws: [
    ...ADVANCED,
    'mobile list holder', 'sections bar', 'in game sheet',
  ],
  prepare: () => passTime(100),
  act: async () => { pickEditorMode('Advanced'); await passTime(100); },
}];
