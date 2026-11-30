import { describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderInGame, renderRightPanel, statFixture, type Gameplay } from '@/test/gamePanels';
import { EntityEffects } from './EntityEffects';
import { RightPanel } from './GamePanels';
import { ModifierCalloutsProvider, useModifierCalloutHost } from './modifierCallouts';
import { settleInstants, settleModifiers, type EffectEvent } from '@/lib/modifierSettle';
import { seedStatBases } from '@/lib/traitRuntime';
import { GLOBAL_STATS_HOLDER } from '@/lib/traitCopies';
import type { Effect, Entity, EntityStatValues, Item, ItemInstance, SceneEntity } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const effect = (id: string, name: string, statId: string, amount: number, over: Partial<Effect> = {}): Effect => ({
  id, name, description: '', duration: { kind: 'time', hours: 3 }, statRows: [{ id: `${id}:r`, statId, facet: 'value', amount }], traitRows: [], ...over,
});
const blessed = effect('blessed', 'Blessed', 'vigor', 5, { description: 'A warm light.' });
const poisoned = effect('poisoned', 'Poisoned', 'trust', -2, { stackMode: 'stack' });
const curse = effect('curse', 'Curse', 'trust', -4, { hidden: true, duration: { kind: 'permanent' } });
const effects = [blessed, poisoned, curse];
const YARD = { id: 'yard', name: 'Gate Yard', isStarting: true };
const bram = { id: 'bram', name: 'Bram', locations: ['yard'] };
const scene: SceneEntity[] = [{ name: 'Bram', revealed: true }];
const lantern: Item = { id: 'lantern', name: 'Lantern', stackable: false, equipRequires: [], modifiers: [] };
const carried: ItemInstance = { id: 'l', item: { kind: 'item', itemId: 'lantern' }, where: { kind: 'you' }, quantity: 1, visibility: 'visible' };

/** The player blessed; Bram poisoned twice and Hidden-cursed, through the real settle. */
const settled = settleModifiers({
  ledger: undefined, now: 0,
  entityStats: { [GLOBAL_STATS_HOLDER]: seedStatBases([statFixture('Vigor', 50)]), bram: seedStatBases([statFixture('Trust', 40)]) },
  applications: [
    { holderId: GLOBAL_STATS_HOLDER, effectId: 'blessed' },
    { holderId: 'bram', effectId: 'poisoned' }, { holderId: 'bram', effectId: 'poisoned' }, { holderId: 'bram', effectId: 'curse' },
  ],
}, { effects }, () => []);
const { [GLOBAL_STATS_HOLDER]: globalStats, ...entityStats } = settled.entityStats;

const stage = (tab: string, world: object = { effects, items: [lantern] }) => ({
  world: { entities: [bram], locations: [YARD], ...world } as never,
  stats: globalStats,
  turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard', entityStats: entityStats as EntityStatValues }],
  seed: (g: Gameplay) => {
    g.setEntityStats(entityStats as EntityStatValues);
    g.setVisibleEntities(scene);
    g.setCurrentLocation(YARD as never);
    g.setModifiers(settled.ledger);
    g.setItemInstances([carried]);
    g.setGameTime(1);
    g.setSelectedEntityId('bram');
    g.setActiveTab(tab);
  },
});

const rowsOf = (region: HTMLElement) => within(within(region).getByRole('list', { name: 'Effects' })).getAllByRole('listitem').map((li) => li.textContent);

describe('RightPanel — Effects tab', () => {
  it('sits between Traits and Inventory, and lists held named Effects for the player and the picked entity', async () => {
    renderRightPanel({}, stage('effects'));
    const tabs = within(screen.getByRole('tablist', { name: 'Status' })).getAllByRole('tab').map((tab) => tab.textContent);
    expect(tabs.slice(tabs.indexOf('Traits'), tabs.indexOf('Inventory') + 1)).toEqual(['Traits', 'Effects', 'Inventory']);
    expect(rowsOf(await screen.findByRole('region', { name: 'Your effects' }))).toEqual(['Blessed2 h leftA warm light.']);
    // Two copies count; the Hidden curse is not listed.
    expect(rowsOf(screen.getByRole('region', { name: 'Bram effects' }))).toEqual(['Poisoned×22 h left']);
  });

  it("expands a row to what the Effect changes, summed over its copies", async () => {
    renderRightPanel({}, stage('effects'));
    await userEvent.click(within(await screen.findByRole('region', { name: 'Bram effects' })).getByRole('button', { name: /Poisoned/ }));
    expect(screen.getByRole('list', { name: 'Poisoned changes' }).textContent).toBe('Trust -4');
    // The player's copies sit on the global stats.
    await userEvent.click(within(screen.getByRole('region', { name: 'Your effects' })).getByRole('button', { name: /Blessed/ }));
    expect(screen.getByRole('list', { name: 'Blessed changes' }).textContent).toBe('Vigor +5');
  });

  it('shows no Effects in Inventory, for the player or an entity', async () => {
    renderRightPanel({}, stage('inventory'));
    await screen.findByRole('region', { name: 'Your inventory' });
    expect(screen.queryByRole('list', { name: 'Effects' })).toBeNull();
    expect(screen.queryByText('Blessed')).toBeNull();
    expect(screen.queryByText('Poisoned')).toBeNull();
  });

  it('has no Effects tab in a world without Effects', async () => {
    renderRightPanel({}, stage('stats', { items: [lantern] }));
    await screen.findByRole('tab', { name: 'Traits' });
    expect(screen.queryByRole('tab', { name: 'Effects' })).toBeNull();
  });
});

describe('EntityEffects', () => {
  it("lists an entity's held Effects, and the player's for the played entity", () => {
    const mira = { id: 'mira', name: 'Mira', persona: true };
    renderInGame(<><EntityEffects entity={bram as Entity} /><EntityEffects entity={mira as Entity} /></>, {
      world: { entities: [bram, mira], effects } as never,
      seed: (g) => {
        g.setPersonaRef({ source: 'world', entityId: 'mira' });
        g.setModifiers(settled.ledger);
        g.setGameTime(1);
      },
    });
    expect(rowsOf(screen.getByRole('region', { name: 'Bram effects' }))).toEqual(['Poisoned×22 h left']);
    expect(rowsOf(screen.getByRole('region', { name: 'Mira effects' }))).toEqual(['Blessed2 h leftA warm light.']);
  });
});

describe('RightPanel — callouts', () => {
  const tonic = effect('tonic', 'Healing Tonic', 'vigor', 12);
  /** The live game's host over the panel: what a commit announces reaches the touched row. */
  function Hosted({ onHost }: { onHost: (announce: (events: readonly EffectEvent[]) => void) => void }) {
    const { announce, lookup } = useModifierCalloutHost((text) => text);
    onHost(announce);
    return (
      <ModifierCalloutsProvider value={lookup}>
        <RightPanel
          onLocationClick={vi.fn()} onToggleTrait={vi.fn()} onChangeWorldOption={vi.fn()} onPersonaChange={vi.fn()}
          traitCascade={null} onDismissTraitCascade={vi.fn()} onRegenerateStats={vi.fn()} sceneImageJob={null}
        />
      </ModifierCalloutsProvider>
    );
  }

  it('names the cause and the change over the touched stat row, and on no other', async () => {
    let announce: (events: readonly EffectEvent[]) => void = () => {};
    renderInGame(<Hosted onHost={(fn) => { announce = fn; }} />, stage('stats', { effects: [...effects, tonic] }));
    await screen.findByRole('region', { name: 'Global stats' });
    expect(screen.queryByText('Healing Tonic')).toBeNull();
    const applied = settleModifiers(
      { ledger: settled.ledger, now: 1, entityStats: settled.entityStats, applications: [{ holderId: GLOBAL_STATS_HOLDER, effectId: 'tonic' }] },
      { effects: [...effects, tonic] }, () => [],
    );
    await act(async () => announce(applied.events));
    const callouts = (await screen.findAllByText('Healing Tonic')).map((name) => name.closest('[role="status"]'));
    expect(callouts.map((callout) => callout?.textContent)).toEqual(['Healing Tonic+12 Vigor']);
  });

  it('reads the announcements of one run as one commit: a cause sums, and the cause applied last shows', async () => {
    let announce: (events: readonly EffectEvent[]) => void = () => {};
    renderInGame(<Hosted onHost={(fn) => { announce = fn; }} />, stage('stats', { effects: [...effects, tonic] }));
    await screen.findByRole('region', { name: 'Global stats' });
    const applied = settleModifiers(
      { ledger: settled.ledger, now: 1, entityStats: settled.entityStats, applications: [{ holderId: GLOBAL_STATS_HOLDER, effectId: 'tonic' }] },
      { effects: [...effects, tonic] }, () => [],
    );
    const coin = (amount: number) =>
      settleInstants(globalStats, [{ source: { kind: 'script', name: 'Lucky Coin' }, values: { vigor: amount } }], GLOBAL_STATS_HOLDER).events;
    await act(async () => {
      announce(coin(-3));
      announce(applied.events);
      announce(coin(-2));
    });
    const callouts = (await screen.findAllByText('Lucky Coin')).map((name) => name.closest('[role="status"]'));
    expect(callouts.map((callout) => callout?.textContent)).toEqual(['Lucky Coin-5 Vigor']);
    expect(screen.queryByText('Healing Tonic')).toBeNull();
  });
});
