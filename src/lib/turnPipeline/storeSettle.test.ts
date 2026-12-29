import { describe, expect, it } from 'vitest';
import { commitGatedTraits, commitItemInstances, settleLive } from './storeSettle';
import { storeLandTarget } from './landTarget';
import { createPlayReads, type PlayWorld } from '@/lib/playReads';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import { actionTotals } from '@/lib/statCodeTurn';
import { fakeScriptLanding } from '@/test/scriptLandingFake';
import { bold, instance, stat, strength, worn } from '@/test/scriptLandingFixture';
import type { Effect, Entity, Item, ItemInstance, Trait } from '@/types';

/** Bold held only at Strength 5 or more. */
const gatedBold: Trait = { ...bold, requires: [{ all: [{ kind: 'stat', id: 'strength', operator: '>=', value: 5, unit: 'raw' }] }] };
/** A landing with Bold on and the sword (Strength 5 to wear) worn, at `value` Strength. */
const landingAt = (value: number) => fakeScriptLanding({
  stats: [strength(value)], instances: [worn], traits: [gatedBold], state: { globalTraits: [gatedBold] },
});

describe('a trait and item settle over the store', () => {
  it('finds nothing to settle while every gate still holds', () => {
    const fake = landingAt(6);
    expect(settleLive(fake.store.snapshot(), fake.landing.reads(fake.store.snapshot()))).toBeNull();
  });

  it('writes the traits and items it settled in one land step, names the cascade, and hands back the unequip', () => {
    const fake = landingAt(2);
    let events: readonly unknown[] = [];
    fake.landing.target.land((step) => {
      const reads = fake.landing.reads(step.state);
      const settled = settleLive(step.state, reads)!;
      events = commitGatedTraits(step, reads, fake.landing.port, settled.result, { kind: 'script' }, settled.from);
      // A later read in the same step sees the settle.
      expect(step.state.disabledTraitIds).toEqual(['bold']);
    });
    expect(fake.lands()).toBe(1);
    expect(fake.state().disabledTraitIds).toEqual(['bold']);
    expect(fake.state().itemInstances[0].equipped).toBeUndefined();
    expect(events).toEqual([expect.objectContaining({ timing: 'unequipped', itemId: 'sword' })]);
    expect(fake.log).toContain('Trait switched off: Bold');
    expect(fake.state().traitCascade).toEqual({ off: ['Bold'], because: { kind: 'script' } });
  });
});

describe('the log line for a stat an item’s holder lacks', () => {
  const luckRow = { id: 'r', kind: 'stat', when: 'owned', statId: 'stat-luck', facet: 'value', amount: 1 } as const;
  const coin: Item = { id: 'item-coin', name: 'Coin', stackable: false, equipRequires: [], modifiers: [luckRow] };
  const ring: Item = {
    id: 'item-ring', name: 'Ring of Ruin', unidentifiedName: 'Dull Ring', stackable: false, equipRequires: [],
    modifiers: [{ id: 'e', kind: 'effect', when: 'owned', effectId: 'fx-ruin' }],
  };
  const vial: Item = { ...ring, id: 'item-vial', name: 'Vial of Ruin', unidentifiedName: 'Murky Vial', modifiers: [{ id: 'e', kind: 'effect', when: 'used', effectId: 'fx-ruin' }] };
  const ruin: Effect = { id: 'fx-ruin', name: 'Curse of Ruin', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [{ id: 'm', kind: 'stat', statId: 'stat-luck', facet: 'value', amount: -1 }] };

  /** The log after Bram, who has no Luck, holds `held`, and used `used`. */
  const logOf = (held: ItemInstance[], { used, hidden, met = ['npc-1'] }: { used?: Item; hidden?: boolean; met?: string[] } = {}) => {
    const luck = stat({ id: 'stat-luck', name: 'Luck', ...(hidden && { hidden: true }) });
    const cast: Entity[] = [{ id: 'hero-1', name: 'Aria', persona: true, traits: [], stats: [luck] }, { id: 'npc-1', name: 'Bram', strangerName: 'Hooded Man', traits: [] }];
    const world: PlayWorld = {
      traits: [], traitGroups: [], locations: [], connections: [], playEntities: cast, playStats: [], statGroups: [], options: [], items: [coin, ring, vial],
      effects: [ruin], skills: [], worldOverview: null, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [],
      placeholderOwners: new Map(), dictionaries: [],
    };
    const store = createPlaythroughStore({
      ...emptyPlaythrough(), personaRef: { source: 'world', entityId: 'hero-1' }, metEntities: met, entityStats: { 'hero-1': [luck], 'npc-1': [strength(3)] },
    });
    const log: string[] = [];
    storeLandTarget(store).land((step) => {
      const reads = createPlayReads(step.state, world, {
        libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
        switches: { timeContext: false, aiClock: false, startWeatherSet: false },
      });
      const where = { kind: 'entity', id: 'npc-1' } as const;
      commitItemInstances(
        step, reads, { log: (line) => log.push(line), callouts: () => {}, startTotals: () => actionTotals(() => {}) }, held.map((one) => ({ ...one, where })), [], [],
        used ? [{ itemId: used.id, where, hidden: false, unidentified: true }] : [],
      );
    });
    return log;
  };

  it('names the holder and the stat', () => {
    expect(logOf([instance('c', 'item-coin')])).toEqual(['Item Coin: owner Bram has no stat Luck']);
  });

  it('names an unidentified item’s Effect by the name the player sees, held or used', () => {
    expect(logOf([instance('c', 'item-ring', { state: { unidentified: true } })])).toEqual(['Dull Ring started', 'Effect Dull Ring: holder Bram has no stat Luck']);
    expect(logOf([], { used: vial })).toEqual(['Murky Vial started', 'Effect Murky Vial: holder Bram has no stat Luck']);
  });

  it('gives away neither a hidden item nor a Hidden stat', () => {
    expect(logOf([instance('c', 'item-coin', { visibility: 'hidden' })])).toEqual(['Item An item: owner Bram has no stat Luck']);
    expect(logOf([instance('c', 'item-coin')], { hidden: true })).toEqual([]);
  });

  it('keeps an unmet holder’s name back', () => {
    expect(logOf([instance('c', 'item-coin')], { met: [] })).toEqual(['Item Coin: owner Hooded Man has no stat Luck']);
  });
});
