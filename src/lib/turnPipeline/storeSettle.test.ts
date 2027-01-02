import { namesAsStored } from '@/lib/turnParticipants';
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

type HolderLogOptions = {
  cast: Entity[]; items: Item[]; effects?: Effect[]; held?: ItemInstance[]; used?: Item; met?: string[]; where?: { kind: 'you' } | { kind: 'entity'; id: string };
  state?: Partial<ReturnType<typeof emptyPlaythrough>>;
};
/** The log after `where` holds `held` and used `used`, with Aria played. */
const holderLog = ({ cast, items, effects = [], held = [], used, met = ['npc-1'], where = { kind: 'entity', id: 'npc-1' }, state }: HolderLogOptions): string[] => {
  const world: PlayWorld = {
    traits: [], traitGroups: [], locations: [], connections: [], playEntities: cast, playStats: [], statGroups: [], options: [], items,
    effects, skills: [], worldOverview: null, stats: [], worldPlaceholders: [], placeholderGroups: [], placeholders: [],
    placeholderOwners: new Map(), dictionaries: [],
  };
  const store = createPlaythroughStore({ ...emptyPlaythrough(), personaRef: { source: 'world', entityId: 'hero-1' }, metEntities: met, ...state });
  const log: string[] = [];
  storeLandTarget(store).land((step) => {
    const reads = createPlayReads(step.state, world, {
      participants: () => namesAsStored,
      libraryPersona: null, session: { placeholders: [], rolls: {} }, verbatimTurns: 1, characterMentions: false,
      switches: { timeContext: false, aiClock: false, startWeatherSet: false },
    });
    commitItemInstances(
      step, reads, { log: (line) => log.push(line), callouts: () => {}, startTotals: () => actionTotals(() => {}) }, held.map((one) => ({ ...one, where })), [], [],
      used ? [{ itemId: used.id, where, hidden: false, unidentified: true }] : [],
    );
  });
  return log;
};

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
  const logOf = (held: ItemInstance[], { used, hidden, met }: { used?: Item; hidden?: boolean; met?: string[] } = {}) => {
    const luck = stat({ id: 'stat-luck', name: 'Luck', ...(hidden && { hidden: true }) });
    const cast: Entity[] = [{ id: 'hero-1', name: 'Aria', persona: true, traits: [], stats: [luck] }, { id: 'npc-1', name: 'Bram', strangerName: 'Hooded Man', traits: [] }];
    return holderLog({ cast, items: [coin, ring, vial], effects: [ruin], held, used, met, state: { entityStats: { 'hero-1': [luck], 'npc-1': [strength(3)] } } });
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

describe('the log line for a trait a holder lacks', () => {
  const braveRow = { id: 'r', kind: 'trait', traitId: 'trait-brave' } as const;
  const charm: Item = { id: 'item-charm', name: 'Charm', stackable: false, equipRequires: [], modifiers: [{ ...braveRow, when: 'owned' }] };
  const ring: Item = {
    id: 'item-ring', name: 'Ring of Valor', unidentifiedName: 'Dull Ring', stackable: false, equipRequires: [],
    modifiers: [{ id: 'e', kind: 'effect', when: 'owned', effectId: 'fx-valor' }],
  };
  const vial: Item = {
    ...ring, id: 'item-vial', name: 'Vial of Valor', unidentifiedName: 'Murky Vial',
    modifiers: [{ id: 'e', kind: 'effect', when: 'used', effectId: 'fx-valor', duration: { kind: 'instant' } }],
  };
  const valor: Effect = { id: 'fx-valor', name: 'Blessing of Valor', description: '', duration: { kind: 'time', hours: 2 }, modifiers: [braveRow] };
  const loyal: Trait = { id: 'trait-loyal', name: 'Loyal', playerToggle: true, modifiers: [braveRow] };

  /** The log with Bram lacking Brave, which only Mara has. */
  const logOf = (over: Partial<HolderLogOptions> & { hidden?: boolean; holds?: Trait } = {}) => {
    const { hidden, holds, ...rest } = over;
    const brave: Trait = { id: 'trait-brave', name: 'Brave', modifiers: [], ...(hidden && { mode: 'hidden' }) };
    const cast: Entity[] = [
      { id: 'hero-1', name: 'Aria', persona: true, traits: [] }, { id: 'npc-1', name: 'Bram', strangerName: 'Hooded Man', traits: holds ? [holds] : [] },
      { id: 'npc-2', name: 'Mara', traits: [brave] },
    ];
    return holderLog({
      cast, items: [charm, ring, vial], effects: [valor], ...rest,
      state: { entityStats: { 'hero-1': [strength(3)], 'npc-1': [strength(3)] }, ...(holds && { ownedTraits: { 'npc-1': { chosen: [holds.id] } } }) },
    });
  };

  it('names the holder and the trait, whether an item, an Effect or a trait gives it', () => {
    expect(logOf({ held: [instance('c', 'item-charm')] })).toEqual(['Item Charm: owner Bram has no trait Brave']);
    expect(logOf({ held: [instance('c', 'item-charm')], where: { kind: 'you' } })).toEqual(['Item Charm: owner Aria has no trait Brave']);
    expect(logOf({ held: [instance('c', 'item-ring')] })).toContain('Effect Blessing of Valor: holder Bram has no trait Brave');
    expect(logOf({ holds: loyal })).toEqual(['Trait Loyal: owner Bram has no trait Brave']);
  });

  it('names an unidentified item’s Effect by the name the player sees, held or used', () => {
    expect(logOf({ held: [instance('c', 'item-ring', { state: { unidentified: true } })] })).toContain('Effect Dull Ring: holder Bram has no trait Brave');
    expect(logOf({ used: vial })).toEqual(['Effect Murky Vial: holder Bram has no trait Brave']);
  });

  it('gives away no hidden item or Hidden trait, and keeps an unmet holder’s name back', () => {
    expect(logOf({ held: [instance('c', 'item-charm', { visibility: 'hidden' })] })).toEqual(['Item An item: owner Bram has no trait Brave']);
    expect(logOf({ held: [instance('c', 'item-charm')], hidden: true })).toEqual([]);
    expect(logOf({ holds: loyal, hidden: true })).toEqual([]);
    expect(logOf({ holds: { ...loyal, mode: 'hidden' } })).toEqual([]);
    expect(logOf({ held: [instance('c', 'item-charm')], met: [] })).toEqual(['Item Charm: owner Hooded Man has no trait Brave']);
  });
});
