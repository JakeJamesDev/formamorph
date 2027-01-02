import { fireEvent, screen } from '@testing-library/react';
import { expect } from 'vitest';
import { passTime } from '@/test/fakeClock';
import type { RedrawRow } from '@/test/redraws';
import { openEditorTab } from '@/test/worldEditorBench';

const badge = () => document.querySelector('[aria-label^="Test Bench"] span[aria-hidden]')?.textContent ?? null;

/** Adds an entity with no place, which the pass reports twice. The pass has not run yet. */
const addUnplacedEntity = async () => {
  openEditorTab(/Entities/);
  await passTime(2000);
  fireEvent.click(screen.getByRole('button', { name: 'Add to Entities' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add Entity' }));
  await passTime(50);
};

const openBench = async () => {
  fireEvent.click(screen.getByRole('button', { name: /^Test Bench/ }));
  await passTime(50);
  fireEvent.click(screen.getByRole('button', { name: 'Open Test Bench' }));
  await passTime(50);
};

const landPass = async () => {
  expect(badge()).toBeNull();
  await passTime(1000);
  expect(badge()).toBe('2');
};

const openBenchBeforePass = async () => { await addUnplacedEntity(); await openBench(); };

/** Moves the open panel to the other desktop place. */
const movePanel = async (label: string) => {
  fireEvent.click(screen.getByRole('button', { name: label }));
  await passTime(50);
};
const dockBeforePass = async () => {
  await openBenchBeforePass();
  await movePanel('Pop Out');
};

const landPassInOpenBench = async () => {
  await landPass();
  expect(screen.getAllByText('Issues (2)').length).toBeGreaterThan(0);
};

export const rows: RedrawRow[] = [{
  change: 'New findings arrive with the Test Bench closed',
  // `bench run` computes the findings and draws nothing.
  redraws: ['bench run', 'bench button'],
  prepare: addUnplacedEntity,
  act: landPass,
}, {
  change: 'New findings arrive with the Test Bench embedded',
  layouts: ['desktop'],
  redraws: ['bench run', 'bench button', 'bench panel'],
  prepare: openBenchBeforePass,
  act: landPassInOpenBench,
}, {
  change: 'New findings arrive with the Test Bench docked',
  layouts: ['desktop'],
  redraws: ['bench run', 'bench button', 'bench panel'],
  prepare: dockBeforePass,
  act: landPassInOpenBench,
}, {
  change: 'New findings arrive with the Test Bench sheet open',
  layouts: ['mobile'],
  redraws: ['bench run', 'bench button', 'bench panel'],
  prepare: openBenchBeforePass,
  act: landPassInOpenBench,
}, {
  change: 'A pass that changes no finding arrives with the Test Bench embedded',
  layouts: ['desktop'],
  // The flask shows the count alone, which holds.
  redraws: ['bench run', 'bench panel'],
  prepare: async () => {
    fireEvent.change(document.getElementById('worldName')!, { target: { value: 'Renamed' } });
    await passTime(50);
    await openBench();
  },
  act: () => passTime(1000),
}, {
  change: 'A pass that changes no finding arrives with the Test Bench closed',
  redraws: ['bench run'],
  prepare: async () => {
    fireEvent.change(document.getElementById('worldName')!, { target: { value: 'Renamed' } });
    await passTime(100);
  },
  act: () => passTime(1000),
}];
