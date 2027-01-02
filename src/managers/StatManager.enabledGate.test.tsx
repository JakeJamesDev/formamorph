import 'fake-indexeddb/auto';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { useGameData } from '@/contexts/GameDataContext';
import { panelWorld, renderPanelBench, withEditorProviders } from '@/test/panelBench';
import { renderStatsTab } from '@/test/statsTabBench';
import type { Stat, StatCondition, Condition, Requirement, World } from '@/types';
import StatManager from './StatManager';

const ownHp: StatCondition = { kind: 'stat', id: 'hp', operator: '>', value: 0, unit: 'raw' };
const night: Condition = { kind: 'time', dayparts: ['night'] };
const hp = (enabledWhen?: Requirement[]): Stat =>
  ({ id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, regen: 0, descriptors: [], ...(enabledWhen ? { enabledWhen } : {}) });

function Host() {
  const { stats } = useGameData();
  const stat = stats.find((s) => s.id === 'hp');
  return stat ? <StatManager stat={stat} tab="details" onTabChange={() => {}} /> : null;
}

const mount = (enabledWhen?: Requirement[], mode: 'simple' | 'advanced' = 'advanced') =>
  renderPanelBench(panelWorld({ stats: [hp(enabledWhen)] }), mode, withEditorProviders(<Host />));
const gate = () => document.querySelector('[data-host-gate]');
const warning = () => document.querySelector('[data-host-gate-warning]');

describe("a stat's Enabled gate in the Availability block", () => {
  it('shows in Advanced saying what no Requirements means with no ⓘ of its own, and no On by Default beside it', async () => {
    mount();
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(gate()?.textContent).toMatch(/Enabled/);
    expect(screen.getByRole('button', { name: 'Add a requirement…' })).toHaveAccessibleDescription('Always active');
    expect(gate()?.querySelector('p')).toBeNull();
    expect(gate()?.querySelector('[data-hint-info]')).toBeNull();
    expect(screen.getByText('Hidden')).toBeInTheDocument();
    expect(screen.queryByText(/On by Default/)).toBeNull();
  });

  it('stays out of Simple mode', async () => {
    mount(undefined, 'simple');
    await screen.findByText('Base Value');
    expect(gate()).toBeNull();
  });

  it('warns when every Requirement reads only the stat itself', async () => {
    mount([{ all: [ownHp] }, { all: [{ ...ownHp, owner: { kind: 'you' as const } }] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(warning()?.textContent).toMatch(/can’t turn back on/);
  });

  it('does not warn when a Requirement reads anything else', async () => {
    mount([{ all: [ownHp] }, { all: [night] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(warning()).toBeNull();
  });

  it('writes the Requirements back to the stat, and stores none once the last Requirement goes', async () => {
    const bench = mount([{ all: [night] }, { all: [ownHp] }]);
    await waitFor(() => expect(gate()).not.toBeNull());
    const stored = () => bench.ctx().stats.find((s) => s.id === 'hp')?.enabledWhen;
    await userEvent.click(screen.getAllByRole('button', { name: /^Delete requirement:/ })[0]);
    await waitFor(() => expect(stored()).toEqual([{ all: [ownHp] }]));
    await userEvent.click(screen.getByRole('button', { name: /^Delete requirement:/ }));
    await waitFor(() => expect(stored()).toBeUndefined());
  });
});

describe("a linked stat's Enabled gate", () => {
  const morning: Condition = { kind: 'time', dayparts: ['morning'] };
  const blueprintRequirements: Requirement[] = [{ all: [night] }, { all: [morning] }];
  // Ash links the Blueprint's Trust, whose gate holds at night or in the morning.
  const LINKED: World = panelWorld({
    stats: [{ ...hp(blueprintRequirements), id: 'bp-trust', name: 'Trust', groupId: 'bp' }],
    statGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, order: 1, system: 'blueprints' }],
    entities: [{
      id: 'ash', name: 'Ash', playerDescription: 'A wolf.', aiDescription: 'A wolf.', locations: ['harbor'],
      statLinks: [{ id: 'l1', originalId: 'bp-trust', kind: 'stat', originalName: 'Trust', groupId: null }],
    }],
  } as Partial<World>);
  const linkOf = (ctx: () => { entities: World['entities'] }) => ctx().entities.find((e) => e.id === 'ash')!.statLinks![0];

  it("shows on the link, writes an edit as the link's override, and its Reset puts the Blueprint's Requirements back", async () => {
    const { ctx } = renderStatsTab(LINKED, 'advanced');
    // The Blueprint row comes first; Ash's link draws under Ash's node.
    fireEvent.click(screen.getAllByText('Trust')[1]);
    expect(screen.getByText(/^Linked from/)).toBeInTheDocument();
    await waitFor(() => expect(gate()).not.toBeNull());
    expect(screen.queryByRole('button', { name: 'Reset Enabled' })).toBeNull();

    await userEvent.click(screen.getAllByRole('button', { name: /^Delete requirement:/ })[0]);
    await waitFor(() => expect(linkOf(ctx).overrides?.['bp-trust']?.enabledWhen)
      .toEqual({ value: [{ all: [morning] }], blueprint: blueprintRequirements }));
    // The Blueprint keeps its own Requirements.
    expect(ctx().stats.find((st) => st.id === 'bp-trust')?.enabledWhen).toEqual(blueprintRequirements);

    await userEvent.click(within(gate() as HTMLElement).getByRole('button', { name: 'Reset Enabled' }));
    await waitFor(() => expect(linkOf(ctx)).not.toHaveProperty('overrides'));
    expect(screen.getAllByRole('button', { name: /^Delete requirement:/ })).toHaveLength(2);
  });
});
