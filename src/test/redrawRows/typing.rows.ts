import { act, fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import type { Layout, RedrawRow } from '@/test/redraws';
import { benchEditorWorld, openEditorTab } from '@/test/worldEditorBench';
import type { World } from '@/types';

/** A typed letter and a save redraw the parts that show them. */

// These draw nothing and read the dirty flag, which the first edit and the save flip. `history host` holds the
// editor actions' inputs.
const DIRTY = ['auto save', 'history host', 'leave'];
// `bench run`: its scan measures and checks every list and the overview.
const SCAN = 'bench run';
const detailOf = (layout: Layout) => ['effect list', 'effect detail', ...(layout === 'desktop' ? ['effect toolbar'] : [])];

const WORLD = benchEditorWorld({
  effects: [{ id: 'a', name: 'First Effect', description: '', order: 0, duration: { unit: 'turns', amount: 1 } }],
} as unknown as Partial<World>);

const type = async (value: string) => {
  fireEvent.change(screen.getByDisplayValue(/^First Effect/), { target: { value } });
  await passTime(100);
};
const selectEffect = async () => {
  openEditorTab(/Effects/);
  await passTime(2000);
  fireEvent.click(screen.getAllByText('First Effect')[0]);
  await passTime(2000);
};
const rename = async () => {
  fireEvent.change(document.getElementById('worldName')!, { target: { value: 'Renamed' } });
  await passTime(100);
};
const save = async () => {
  await act(async () => { fireEvent.keyDown(window, { key: 's', ctrlKey: true }); });
  await passTime(100);
};

export const rows: RedrawRow[] = [
  ...(['desktop', 'mobile'] as const).flatMap((layout: Layout): RedrawRow[] => [{
    change: 'Type the first letter in an Effect',
    layouts: [layout],
    world: WORLD,
    redraws: [...detailOf(layout), 'history pill', 'save status', SCAN, ...DIRTY],
    prepare: selectEffect,
    act: () => type('First Effectx'),
  }, {
    change: 'Type another letter in an Effect',
    layouts: [layout],
    world: WORLD,
    redraws: [...detailOf(layout), 'history pill', SCAN],
    // The world is already dirty, so the save status holds.
    prepare: async () => { await selectEffect(); await type('First Effectx'); await passTime(5000); },
    act: () => type('First Effectxy'),
  }, {
    change: 'Type the world name',
    layouts: [layout],
    // `linking host` hands the name to the library links.
    redraws: [...(layout === 'desktop' ? ['app bar'] : []), 'history pill', 'save status', SCAN, 'linking host', 'overview form', 'world details', ...DIRTY],
    prepare: () => passTime(100),
    act: rename,
  }, {
    change: 'Save the world',
    layouts: [layout],
    // The save stamps the overview, which `linking host` reads.
    redraws: ['history pill', 'save status', 'linking host', ...DIRTY],
    twice: ['save status'],
    thrice: ['auto save'],
    prepare: async () => { await rename(); await passTime(5000); },
    act: async () => {
      await save();
      expect(document.querySelector('[data-save-face="saved"]')).not.toHaveAttribute('aria-hidden', 'true');
    },
  }]),
];
