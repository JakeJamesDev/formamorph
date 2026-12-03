import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderInGame, renderRightPanel, statFixture, type Gameplay } from '@/test/gamePanels';
import { bodyFixture } from '@/test/bodyFixture';
import { EntityBodySource } from './EntityBodySource';
import { settleModifiers } from '@/lib/modifierSettle';
import { seedStatBases } from '@/lib/traitRuntime';
import { GLOBAL_STATS_HOLDER } from '@/lib/traitCopies';
import type { Effect, Entity, EntityStatValues, SceneEntity, Trait } from '@/types';

vi.mock('@/views/VRMViewer', () => import('@/test/stubs/vrmViewer'));
vi.mock('@/lib/useTtsPlayback', () => import('@/test/stubs/ttsPlayback'));

const effect = (id: string, name: string, statId: string, amount: number, over: Partial<Effect> = {}): Effect => ({
  id, name, description: '', duration: { kind: 'time', hours: 3 }, modifiers: [{ id: `${id}:r`, kind: 'stat', statId, facet: 'value', amount }], ...over,
});
const blessed = effect('blessed', 'Blessed', 'vigor', 5);
const curse = effect('curse', 'Curse', 'trust', -4, { hidden: true, duration: { kind: 'permanent' } });
const YARD = { id: 'yard', name: 'Gate Yard', isStarting: true };
const bram = { id: 'bram', name: 'Bram', locations: ['yard'] };
const scene: SceneEntity[] = [{ name: 'Bram', revealed: true }];

/** The player blessed and Bram cursed, through the real settle. */
const settled = settleModifiers({
  ledger: undefined, now: 0,
  entityStats: { [GLOBAL_STATS_HOLDER]: seedStatBases([statFixture('Vigor', 50)]), bram: seedStatBases([statFixture('Trust', 40)]) },
  applications: [{ holderId: GLOBAL_STATS_HOLDER, effectId: 'blessed' }, { holderId: 'bram', effectId: 'curse' }],
}, { effects: [blessed, curse] }, () => []);
const { [GLOBAL_STATS_HOLDER]: globalStats, ...entityStats } = settled.entityStats;

const render = () => renderRightPanel({}, {
  world: { entities: [bram], locations: [YARD], effects: [blessed, curse] } as never,
  stats: globalStats,
  turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard', entityStats: entityStats as EntityStatValues }],
  seed: (g: Gameplay) => {
    g.setEntityStats(entityStats as EntityStatValues);
    g.setVisibleEntities(scene);
    g.setCurrentLocation(YARD as never);
    g.setModifiers(settled.ledger);
    g.setGameTime(1);
    g.setSelectedEntityId('bram');
  },
});

const lines = (group: HTMLElement) => within(group).getAllByRole('listitem').map((li) => li.textContent);

describe('RightPanel — stat breakdowns', () => {
  it('opens a player stat breakdown on a tap, naming each source with its time left', async () => {
    render();
    expect(screen.queryByRole('group', { name: 'Vigor breakdown' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Vigor breakdown' }));
    const breakdown = await screen.findByRole('group', { name: 'Vigor breakdown' });
    expect(lines(breakdown)).toEqual(['Base50', 'Blessed2 h left+5']);
  });

  it('opens on hover, and reads a Hidden Effect as Unknown source on an entity stat', async () => {
    render();
    await userEvent.hover(within(screen.getByTestId('entity-stats')).getByRole('button', { name: 'Trust breakdown' }));
    const breakdown = await screen.findByRole('group', { name: 'Trust breakdown' });
    expect(lines(breakdown)).toEqual(['Base40', 'Unknown sourceUntil Removed-4']);
  });

  it("reads a Hidden trait's bound row as Unknown source", async () => {
    const secret: Trait = { id: 'secret', name: 'Secret Grudge', mode: 'hidden', modifiers: [{ id: 's', kind: 'stat', statId: 'trust', facet: 'max', amount: -10 }] };
    renderRightPanel({}, {
      world: { entities: [{ ...bram, traits: [secret] }], locations: [YARD], effects: [blessed, curse] } as never,
      stats: globalStats,
      turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard', entityStats: entityStats as EntityStatValues }],
      seed: (g: Gameplay) => {
        g.setEntityStats(entityStats as EntityStatValues);
        g.setVisibleEntities(scene);
        g.setCurrentLocation(YARD as never);
        // As the settle leaves an Automatic trait in force.
        g.setOwnedTraits({ bram: { chosen: ['secret'] } });
        g.setSelectedEntityId('bram');
      },
    });
    await userEvent.click(within(screen.getByTestId('entity-stats')).getByRole('button', { name: 'Trust breakdown' }));
    const breakdown = await screen.findByRole('group', { name: 'Trust breakdown' });
    expect(lines(breakdown)).toEqual(['Base36', 'Unknown source-10']);
  });
});

describe('EntityBodySource', () => {
  const wolfForm = bodyFixture({ id: 'wolf', name: 'Wolf Form', entries: [] });
  const moonCurse: Effect = { ...effect('moonCurse', 'Moonlit Curse', 'trust', 0), modifiers: [{ id: 'b', kind: 'body', pick: { kind: 'body', id: 'wolf' } }] };
  const mira = { id: 'mira', name: 'Mira', persona: true };
  const cursed = settleModifiers(
    { ledger: undefined, now: 0, entityStats: {}, applications: [{ holderId: 'bram', effectId: 'moonCurse' }, { holderId: 'mira', effectId: 'moonCurse' }] },
    { effects: [moonCurse] }, () => [],
  ).ledger;
  const sourceOn = (holderId: string) => ({ kind: 'copy' as const, holderId, copyId: cursed[holderId][0].copyId, pick: { kind: 'body' as const, id: 'wolf' } });

  it("names what set the player's and an entity's Body", () => {
    renderInGame(<><EntityBodySource entity={bram as Entity} /><EntityBodySource entity={mira as Entity} /></>, {
      world: { entities: [bram, mira], bodies: [wolfForm], effects: [moonCurse] } as never,
      seed: (g) => {
        g.setPersonaRef({ source: 'world', entityId: 'mira' });
        g.setModifiers(cursed);
        g.setBodies({ sourcesOn: [sourceOn('bram'), sourceOn('mira')] });
        g.setGameTime(1);
      },
    });
    expect(screen.getAllByText('Wolf Form · Moonlit Curse · 2 h left')).toHaveLength(2);
  });
});

describe('RightPanel — trait sources', () => {
  const trait = (id: string, name: string, grants?: string): Trait =>
    ({ id, name, playerToggle: true, modifiers: grants ? [{ id: `${id}:g`, kind: 'trait', traitId: grants }] : [] });
  const moonlit: Effect = { id: 'moon', name: 'Moonlit', description: '', duration: { kind: 'time', hours: 4 }, modifiers: [{ id: 'm', kind: 'trait', traitId: 'scent' }] };
  const mira = { id: 'mira', name: 'Mira', persona: true, traits: [trait('scent', 'Keen Scent')] };
  const wolf = { ...bram, traits: [trait('alpha', 'Alpha', 'beta'), trait('beta', 'Pack Bond')] };
  const ledger = settleModifiers({ ledger: undefined, now: 0, entityStats: { mira: [] }, applications: [{ holderId: 'mira', effectId: 'moon' }] }, { effects: [moonlit] }, () => []).ledger;
  const renderTraits = () => renderRightPanel({}, {
    world: { entities: [wolf, mira], locations: [YARD], effects: [moonlit] } as never,
    turns: [{ narration: 'Bram waits.', turnId: 't1', scene, entities: ['Bram'], locationId: 'yard' }],
    seed: (g: Gameplay) => {
      g.setVisibleEntities(scene);
      g.setCurrentLocation(YARD as never);
      g.setPersonaRef({ source: 'world', entityId: 'mira' });
      // As the settle leaves them: the grants switched on.
      g.setOwnedTraits({ bram: { chosen: ['alpha'], granted: ['beta'] }, mira: { chosen: [], granted: ['scent'] } });
      g.setModifiers(ledger);
      g.setGameTime(1);
      g.setSelectedEntityId('bram');
      g.setActiveTab('traits');
    },
  });
  const expand = async (name: string) => {
    const mira = screen.getByRole('button', { name: /^Mira/ });
    if (mira.getAttribute('aria-expanded') === 'false') await userEvent.click(mira);
    await userEvent.click(screen.getAllByRole('button', { expanded: false }).find((button) => button.textContent?.startsWith(name))!);
    return screen.getByRole('list', { name: `${name} sources` });
  };

  it('names the Effect that grants the player a trait, with its time left', async () => {
    renderTraits();
    expect(lines(await expand('Keen Scent'))).toEqual(['Moonlit3 h left']);
  });

  it("names the trait whose row grants an entity's trait, and none for a picked one", async () => {
    renderTraits();
    expect(lines(await expand('Pack Bond'))).toEqual(['Alpha']);
    expect(screen.queryByRole('list', { name: 'Alpha sources' })).toBeNull();
  });
});
