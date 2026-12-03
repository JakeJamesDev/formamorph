import { describe, expect, it } from 'vitest';
import { migrateWorld } from './version';
import { convertTimedRows } from './effectMigration';
import { durationText, migratedEffectId } from './timedRowMigration';
import { effectLog, settleModifiers } from './modifierSettle';
import { deriveEffectiveStats, type TraitWorld } from './traitRuntime';
import { settleInventory } from './inventory';
import { activeOwnedTraitIds } from './ownedTraitsInPlay';
import type { GameState, ItemInstance, LegacyItemEffectLedger, PlayerStat, Trait } from '@/types';

const time = (hours: number) => ({ kind: 'time', hours });
const POTION = migratedEffectId('potion', 1);
const TEA_SHORT = migratedEffectId('tea', 0.5);
const TEA_LONG = migratedEffectId('tea', 8);
const statRow = (id: string, statId: string, amount: number, duration?: unknown, facet = 'value', timing = 'used') =>
  ({ id, statId, facet, timing, amount, op: 'add', ...(duration !== undefined && { duration }) });
const traitRow = (id: string, traitId: string, duration?: unknown, timing = 'used') => ({ id, traitId, timing, ...(duration !== undefined && { duration }) });

/** A world as 3.9.0 writes it: timed After Use rows on the items. */
const shipped = () => ({
  version: '3.9.0',
  worldOverview: { name: 'W' },
  items: [
    {
      id: 'potion', name: 'Potion', statEffects: [
        statRow('p1', 'health', 5, time(1), 'max'), statRow('p2', 'health', 4, time(1)),
        statRow('p3', 'health', 10, { kind: 'permanent' }), statRow('p4', 'health', 1, undefined, 'value', 'owned'),
      ], traitEffects: [traitRow('p5', 'hasted', time(1)), traitRow('p6', 'blessed', { kind: 'permanent' })], equipRequires: [],
    },
    {
      id: 'tea', name: 'Ember Tea', statEffects: [statRow('t1', 'faith', 3, time(8), 'regen'), statRow('t2', 'faith', 1, time(0.5))],
      traitEffects: [], equipRequires: [],
    },
    { id: 'rock', name: 'Rock', statEffects: [], traitEffects: [], equipRequires: [] },
  ],
});

describe('migrateWorld moves timed After Use rows into Effects', () => {
  const world = migrateWorld(shipped());

  it('groups an item\'s timed rows by duration into one Effect each, named after the item', () => {
    expect(world.effects).toEqual([
      {
        id: POTION, name: 'Potion', description: '', duration: time(1),
        modifiers: [{ id: 'p1', kind: 'stat', statId: 'health', facet: 'max', amount: 5 }, { id: 'p2', kind: 'stat', statId: 'health', facet: 'value', amount: 4 }, { id: 'p5', kind: 'trait', traitId: 'hasted' }],
      },
      { id: TEA_SHORT, name: 'Ember Tea (30 minutes)', description: '', duration: time(0.5), modifiers: [{ id: 't2', kind: 'stat', statId: 'faith', facet: 'value', amount: 1 }] },
      { id: TEA_LONG, name: 'Ember Tea (8 hours)', description: '', duration: time(8), modifiers: [{ id: 't1', kind: 'stat', statId: 'faith', facet: 'regen', amount: 3 }] },
    ]);
  });

  it('points each item at its Effects and keeps its other rows without a duration', () => {
    const [potion, tea, rock] = world.items!;
    expect(potion.modifiers).toEqual([
      { id: 'p3', when: 'used', kind: 'stat', statId: 'health', facet: 'value', amount: 10 },
      { id: 'p4', when: 'owned', kind: 'stat', statId: 'health', facet: 'value', amount: 1 },
      { id: 'p6', when: 'used', kind: 'trait', traitId: 'blessed' },
      { id: `${POTION}-apply`, when: 'used', kind: 'effect', effectId: POTION },
    ]);
    expect(tea.modifiers.map((row) => (row.kind === 'effect' ? row.effectId : row.kind))).toEqual([TEA_SHORT, TEA_LONG]);
    expect(rock).toEqual({ id: 'rock', name: 'Rock', modifiers: [], equipRequires: [] });
  });

  it('gives the same world when it runs again, and the same ids on a fresh run', () => {
    expect(migrateWorld(JSON.parse(JSON.stringify(world)))).toEqual(world);
    const fresh = migrateWorld(shipped());
    expect({ items: fresh.items, effects: fresh.effects }).toEqual({ items: world.items, effects: world.effects });
  });

  it('keeps an apply row the item already had, and an Effect the world already had', () => {
    const raw = shipped();
    const authored = { id: 'might', name: 'Might', description: '', duration: time(2), modifiers: [] };
    Object.assign(raw.items[0], { effectApplies: [{ id: 'own', effectId: 'might' }] });
    const migrated = migrateWorld({ ...raw, effects: [authored] });
    expect(migrated.effects?.[0]).toEqual(authored);
    expect(migrated.items![0].modifiers.filter((row) => row.kind === 'effect').map((row) => row.id)).toEqual(['own', `${POTION}-apply`]);
  });
});

describe('migratedEffectId', () => {
  it('stays under 40 characters for a UUID item, so the bundled fingerprint never reads it as text', () => {
    const id = migratedEffectId('d980689f-10a4-4d52-b085-ba09aaadc8df', 24);
    expect(`${id}-apply`.length).toBeLessThan(40);
    expect(migratedEffectId('d980689f-10a4-4d52-b085-ba09aaadc8df', 8)).not.toBe(id);
  });
});

describe('durationText', () => {
  it('reads hours and minutes', () => {
    expect([1, 2, 0.5, 1.5, 1 / 60].map(durationText)).toEqual(['1 hour', '2 hours', '30 minutes', '1 hour 30 minutes', '1 minute']);
  });
});

const health = (value: number, max: number, itemDelta?: { max: number }): PlayerStat =>
  ({ id: 'health', name: 'Health', value, min: 0, max, baseMin: 0, baseMax: 10, baseRegen: 0, regen: 0, ...(itemDelta && { itemDelta }) } as PlayerStat);

/** What 3.9.0 saved after a hidden Potion's use at hour 2: Health 9 became 13, Max Health 10 became 15, both ending at hour 3. */
const saved = (): GameState => {
  const itemEffects: LegacyItemEffectLedger = {
    timed: {
      'hero:potion:p1': { row: 'stat', ownerId: 'hero', itemId: 'potion', rowId: 'p1', endsAt: 3, values: {}, hidden: true },
      'hero:potion:p2': { row: 'stat', ownerId: 'hero', itemId: 'potion', rowId: 'p2', endsAt: 3, values: { health: 4 }, hidden: true },
      'hero:potion:p5': { row: 'trait', ownerId: 'hero', itemId: 'potion', rowId: 'p5', endsAt: 3, hidden: true },
      'gone:potion:p2': { row: 'stat', ownerId: 'gone', itemId: 'potion', rowId: 'p2', endsAt: 3, values: { health: 4 } },
    },
  };
  return { entityStats: { hero: [health(13, 15, { max: 5 })] }, itemEffects } as unknown as GameState;
};

describe('convertTimedRows', () => {
  const world = migrateWorld(shipped());
  const authored = { items: world.items!, effects: world.effects! };
  const converted = convertTimedRows(saved(), authored, (id) => id !== 'gone');

  it('turns the running rows into one Effect Copy with the same end time, deltas and face, and empties `timed`', () => {
    expect(converted.state.modifiers).toEqual({
      hero: [{ copyId: `hero:${POTION}:2`, origin: { kind: 'effect' as const, effectId: POTION }, startedAt: 2, endsAt: 3, values: { health: 4 }, itemId: 'potion', hidden: true }],
    });
    expect(converted.state).not.toHaveProperty('itemEffects');
    expect(converted.dropped).toEqual(['gone:potion:p2']);
  });

  it('moves the bound from the item delta to the Effect delta, so the bounds in force are unchanged', () => {
    const [stat] = converted.state.entityStats!.hero;
    expect(stat).not.toHaveProperty('itemDelta');
    expect(stat.modifierDelta).toEqual({ max: 5 });
    expect(deriveEffectiveStats([stat], [])[0]).toMatchObject({ value: 13, max: 15 });
  });

  it('a turn later, puts the stat where 3.9.0 would have: damage kept, only the potion\'s own 4 given back', () => {
    // 3.9.0, from the same save: 6 damage took Health to 7, and the hour-3 expiry left Health 3 and Max Health 10.
    const hurt = { hero: converted.state.entityStats!.hero.map((s) => ({ ...s, value: s.value - 6 })) };
    const early = settleModifiers({ ledger: converted.state.modifiers, entityStats: hurt, now: 2.5, expire: true }, authored, () => []);
    expect(early.ended).toEqual([]);
    const ended = settleModifiers({ ledger: converted.state.modifiers, entityStats: hurt, now: 3, expire: true }, authored, () => []);
    expect(ended.entityStats.hero[0]).toMatchObject({ value: 3, max: 10 });
    expect(ended.ledger).toEqual({});
    expect(effectLog(ended)).toEqual(['An item ended', 'An item: Health -4', 'An item: Max Health -5']);
  });

  it('returns a save with no timed rows as it was', () => {
    const plain = { entityStats: {} } as unknown as GameState;
    expect(convertTimedRows(plain, authored)).toEqual({ state: plain, dropped: [] });
    expect(convertTimedRows(converted.state, authored).state).toBe(converted.state);
  });
});

describe('convertTimedRows for a player whose stat owner and tree owner differ', () => {
  const world = migrateWorld(shipped());
  // A library persona holds the trait tree; the Custom Persona entity holds the stats.
  const persona = { source: 'library' as const, entityId: 'me' };
  const entities = [{ id: 'body', name: 'Body', customPersona: true }];
  const authored = { items: world.items!, effects: world.effects!, persona, entities };
  /** What 3.9.0 saved after a Potion's use: stat rows on the stats' holder, the trait row on the tree's owner. */
  const splitSave = (): GameState => {
    const itemEffects: LegacyItemEffectLedger = {
      timed: {
        'body:potion:p1': { row: 'stat', ownerId: 'body', itemId: 'potion', rowId: 'p1', endsAt: 3, values: {} },
        'body:potion:p2': { row: 'stat', ownerId: 'body', itemId: 'potion', rowId: 'p2', endsAt: 3, values: { health: 4 } },
        'me:potion:p5': { row: 'trait', ownerId: 'me', itemId: 'potion', rowId: 'p5', endsAt: 3.5 },
      },
    };
    return {
      entityStats: { body: [health(13, 15, { max: 5 })] }, itemEffects,
      ownedTraits: { me: { chosen: [] }, body: { chosen: [] } },
    } as unknown as GameState;
  };
  const converted = convertTimedRows(splitSave(), authored);

  it('makes one copy on the stat owner, with the latest end time and the merged deltas', () => {
    expect(converted.state.modifiers).toEqual({
      body: [{ copyId: `body:${POTION}:2.5`, origin: { kind: 'effect' as const, effectId: POTION }, startedAt: 2.5, endsAt: 3.5, values: { health: 4 }, itemId: 'potion' }],
    });
  });

  it('holds the trait on the tree owner while the copy runs, and ends it with the copy', () => {
    const hasted: Trait = { id: 'hasted', name: 'Hasted', modifiers: [], playerToggle: true };
    const traits: TraitWorld = {
      traits: [], groups: [], entities, persona, global: { traits: [], groups: [] }, items: world.items!, itemInstances: [],
      owners: [{ id: 'me', name: 'Me', traits: [hasted], groups: [] }, { id: 'body', name: 'Body', traits: [], groups: [] }],
    };
    const settleWorld = { items: world.items!, effects: world.effects!, traits, entities };
    const state = converted.state;
    const runtime = { stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: state.entityStats, ownedTraits: state.ownedTraits };
    const running = settleInventory({ instances: [], traits: runtime, ledger: state.itemEffects, modifiers: state.modifiers, now: 3 }, settleWorld);
    expect(activeOwnedTraitIds(running.traits.ownedTraits ?? {})).toMatchObject({ me: ['hasted'], body: [] });
    const ended = settleModifiers({ ledger: running.modifiers, entityStats: running.traits.entityStats!, now: 3.5, expire: true }, authored, () => []);
    expect(ended.ledger).toEqual({});
    const after = settleInventory({ instances: [], traits: { ...running.traits, entityStats: ended.entityStats }, ledger: running.ledger, modifiers: ended.ledger, now: 3.5 }, settleWorld);
    expect(activeOwnedTraitIds(after.traits.ownedTraits ?? {}).me ?? []).toEqual([]);
    expect(after.traits.entityStats!.body[0]).toMatchObject({ value: 9, max: 10 });
  });
});

describe('convertTimedRows for While Owned and While Equipped records', () => {
  /** A 3.9.0 world: a sword that adds 2 Strength while equipped, an amulet that adds 5 Max Health while owned. */
  const world = migrateWorld({
    version: '3.9.0', worldOverview: { name: 'W' },
    items: [
      { id: 'sword', name: 'Sword', statEffects: [statRow('s1', 'strength', 2, undefined, 'value', 'equipped')], traitEffects: [], equipRequires: [] },
      { id: 'amulet', name: 'Amulet', statEffects: [statRow('a1', 'health', 5, undefined, 'max', 'owned')], traitEffects: [], equipRequires: [] },
    ],
  });
  const strength = (value: number): PlayerStat =>
    ({ id: 'strength', name: 'Strength', value, min: 0, max: 10, baseMin: 0, baseMax: 10, baseRegen: 0, regen: 0 } as PlayerStat);
  const instances: ItemInstance[] = [
    { id: 'sw', item: { kind: 'item', itemId: 'sword' }, where: { kind: 'entity', id: 'hero' }, quantity: 1, visibility: 'visible', equipped: { slotId: 'hand', order: 1 } },
    { id: 'am', item: { kind: 'item', itemId: 'amulet' }, where: { kind: 'entity', id: 'hero' }, quantity: 1, visibility: 'visible' },
  ];
  /** What 3.9.0 saved: the sword had moved Strength 9 to 10 (a gain of 1, clamped), the amulet raised Max Health to 15. */
  const save = (): GameState => ({
    entityStats: { hero: [strength(10), health(13, 15, { max: 5 })] },
    itemInstances: instances,
    itemEffects: {
      applied: {
        'equipped:hero:sw': { ownerId: 'hero', itemId: 'sword', timing: 'equipped', values: { strength: 1 } },
        'owned:hero:amulet': { ownerId: 'hero', itemId: 'amulet', timing: 'owned', values: {} },
      },
      firstObtained: { hero: ['relic'] },
    },
  } as unknown as GameState);
  const traits: TraitWorld = {
    traits: [], groups: [], entities: [{ id: 'hero', name: 'Hero' }], global: { traits: [], groups: [] }, items: world.items!, itemInstances: instances,
    owners: [{ id: 'hero', name: 'Hero', traits: [], groups: [] }],
  };
  const settleWorld = { items: world.items!, traits, entities: [{ id: 'hero' }] };
  const converted = convertTimedRows(save(), { items: world.items!, effects: [] }).state;
  const runtime = () => ({ stats: [], traits: [], disabledTraitIds: [], appliedValues: {}, entityStats: converted.entityStats, ownedTraits: {} });

  it('makes each record a held copy with the values it moved, and keeps the first-obtain bookkeeping', () => {
    expect(converted.modifiers?.hero.map(({ origin, values }) => ({ origin, values }))).toEqual([
      { origin: { kind: 'held', itemId: 'sword', when: 'equipped', instanceId: 'sw' }, values: { strength: 1 } },
      { origin: { kind: 'held', itemId: 'amulet', when: 'owned' }, values: {} },
    ]);
    expect(converted.itemEffects).toEqual({ firstObtained: { hero: ['relic'] } });
    expect(converted.entityStats!.hero[1].modifierDelta).toEqual({ max: 5 });
  });

  it('a turn later, applies nothing twice, and unequipping gives back exactly what the sword moved', () => {
    const settled = settleInventory({ instances, traits: runtime(), ledger: converted.itemEffects, modifiers: converted.modifiers, now: 4 }, settleWorld);
    expect(settled.log).toEqual([]);
    expect(settled.traits.entityStats!.hero.map((s) => [s.id, s.value, s.max])).toEqual([['strength', 10, 10], ['health', 13, 15]]);
    const off = instances.map((instance) => (instance.id === 'sw' ? { ...instance, equipped: undefined } : instance));
    const unequipped = settleInventory({ instances: off, traits: settled.traits, ledger: settled.ledger, modifiers: settled.modifiers, now: 4 }, settleWorld);
    expect(unequipped.traits.entityStats!.hero.map((s) => [s.id, s.value, s.max])).toEqual([['strength', 9, 10], ['health', 13, 15]]);
    expect(unequipped.log).toEqual(['Sword: Strength -1']);
  });
});
