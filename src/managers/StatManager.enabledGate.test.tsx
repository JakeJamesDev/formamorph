import 'fake-indexeddb/auto';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useGameData } from '@/contexts/GameDataContext';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import type { Stat, StatRequirement, TraitRequirement, TraitRequirementRow } from '@/types';
import StatManager from './StatManager';

const ownHp: StatRequirement = { kind: 'stat', id: 'hp', operator: '>', value: 0, unit: 'raw' };
const night: TraitRequirement = { kind: 'time', dayparts: ['night'] };
const hp = (enabledWhen?: TraitRequirementRow[]): Stat =>
  ({ id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...(enabledWhen ? { enabledWhen } : {}) });

function Host() {
  const { stats } = useGameData();
  const stat = stats.find((s) => s.id === 'hp');
  return stat ? <StatManager stat={stat} tab="details" onTabChange={() => {}} /> : null;
}

const mount = (enabledWhen?: TraitRequirementRow[], mode: 'simple' | 'advanced' = 'advanced') =>
  renderPanelBench(panelWorld({ stats: [hp(enabledWhen)] }), mode, withEditorProviders(<Host />));
const gate = () => document.querySelector('[data-host-gate]');
const warning = () => document.querySelector('[data-host-gate-warning]');

describe("a stat's Enabled gate in the Availability block", () => {
  it('shows in Advanced with a hint that says what no rows means, beside the old default relabeled', async () => {
    mount();
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(gate()?.textContent).toMatch(/Enabled/);
    expect(gate()?.textContent).toMatch(/With no rows, it’s always active\./);
    expect(screen.getByText('On by Default')).toBeInTheDocument();
  });

  it('stays out of Simple mode', async () => {
    mount(undefined, 'simple');
    await screen.findByText('Base Value');
    expect(gate()).toBeNull();
  });

  it('warns when every row reads only the stat itself', async () => {
    mount([{ all: [ownHp] }, { all: [{ ...ownHp, owner: { kind: 'you' as const } }] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(warning()?.textContent).toMatch(/can’t turn back on/);
  });

  it('does not warn when a row reads anything else', async () => {
    mount([{ all: [ownHp] }, { all: [night] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(warning()).toBeNull();
  });

  it('writes the rows back to the stat, and stores none once the last row goes', async () => {
    const bench = mount([{ all: [night] }, { all: [ownHp] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    const stored = () => bench.ctx().stats.find((s) => s.id === 'hp')?.enabledWhen;
    await userEvent.click(screen.getAllByRole('button', { name: /^Delete row:/ })[0]);
    await waitFor(() => expect(stored()).toEqual([{ all: [ownHp] }]));
    await userEvent.click(screen.getByRole('button', { name: /^Delete row:/ }));
    await waitFor(() => expect(stored()).toBeUndefined());
  });
});
