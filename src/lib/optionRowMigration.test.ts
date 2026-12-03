import { describe, expect, it } from 'vitest';
import { APP_VERSION, migrateWorld } from './version';
import { openingStateOf } from './openingState';
import { optionRowLines } from './optionStatRowLines';
import { deriveEffectiveStats, seedStatBases, settleTraits, statTraitsInForce, type TraitWorld } from './traitRuntime';
import type { Stat, WorldOption } from '@/types';

const gold: Stat = { id: 'gold', name: 'Gold', type: 'number', description: '', min: 0, max: 100, value: 10, regen: 1, descriptors: [] };

const raw = () => ({
  version: APP_VERSION,
  stats: [{ ...gold }],
  entities: [{ id: 'wolf', name: 'Wolf', description: '', locations: [], stats: [{ ...gold, id: 'health', name: 'Health' }] }],
  options: [
    {
      id: 'diff', name: 'Difficulty', type: 'choice', shownToPlayer: true, midGame: true, default: 'easy',
      values: [
        { id: 'easy', name: 'Easy', statChanges: [
          { statId: 'gold', value: 50, type: 'starting' },
          { statId: 'gold', value: 7 },
          { statId: 'gold', value: 100, type: 'max', target: 'global' },
          { statId: 'gold', value: 5, type: 'min', interval: 'hour' },
          { statId: 'gold', value: 2, type: 'regen' },
          { statId: 'health', value: -3, type: 'regen', ownerId: 'wolf' },
        ] },
        { id: 'hard', name: 'Hard', statChanges: [{ statId: 'gold', value: -50, type: 'max' }, { statId: 'gold', value: 80, type: 'starting' }] },
        { id: 'plain', name: 'Plain', statChanges: [] },
        { id: 'bare', name: 'Bare' },
        { id: 'untyped', name: 'Untyped', statChanges: [{ statId: 'gold', value: 7 }] },
      ],
    },
    {
      id: 'hc', name: 'Hardcore', type: 'boolean', shownToPlayer: true, midGame: true, default: false,
      onStatChanges: [{ statId: 'gold', value: 1, type: 'max' }], offStatChanges: [{ statId: 'gold', value: 2, type: 'starting' }],
    },
    { id: 'size', name: 'Size', type: 'number', shownToPlayer: true, midGame: false, min: 0, max: 5, default: 0 },
  ],
});

const choiceOf = (options: WorldOption[]) => {
  const option = options[0];
  if (option.type !== 'choice') throw new Error('not a choice');
  return option;
};

describe('migrateWorld — Option Stat Changes become Modifier rows', () => {
  it('maps each facet, keeps the owner, and drops `interval`, `target` and an untyped change', () => {
    const [easy, hard] = choiceOf(migrateWorld(raw()).options!).values;
    expect(easy).toEqual({
      id: 'easy', name: 'Easy', modifiers: [
        { id: 'diff:easy:0', kind: 'stat', statId: 'gold', facet: 'value', amount: 50 },
        { id: 'diff:easy:2', kind: 'stat', statId: 'gold', facet: 'max', amount: 100 },
        { id: 'diff:easy:3', kind: 'stat', statId: 'gold', facet: 'min', amount: 5 },
        { id: 'diff:easy:4', kind: 'stat', statId: 'gold', facet: 'regen', amount: 2 },
        { id: 'diff:easy:5', kind: 'stat', statId: 'health', facet: 'regen', amount: -3, ownerId: 'wolf' },
      ],
    });
    expect(hard.modifiers?.map((row) => row.id)).toEqual(['diff:hard:0', 'diff:hard:1']);
  });

  it('leaves no list on a value whose changes were empty, absent or all untyped', () => {
    expect(choiceOf(migrateWorld(raw()).options!).values.slice(2)).toEqual([
      { id: 'plain', name: 'Plain' }, { id: 'bare', name: 'Bare' }, { id: 'untyped', name: 'Untyped' },
    ]);
  });

  it('moves both Boolean states', () => {
    const option = migrateWorld(raw()).options![1];
    expect(option).toMatchObject({
      onModifiers: [{ id: 'hc:on:0', kind: 'stat', statId: 'gold', facet: 'max', amount: 1 }],
      offModifiers: [{ id: 'hc:off:0', kind: 'stat', statId: 'gold', facet: 'value', amount: 2 }],
    });
    expect(option).not.toHaveProperty('onStatChanges');
    expect(option).not.toHaveProperty('offStatChanges');
  });

  it('leaves a number Option as it is, and is idempotent', () => {
    const once = migrateWorld(raw());
    expect(once.options![2]).toEqual(raw().options[2]);
    expect(migrateWorld(structuredClone(once)).options).toEqual(once.options);
  });

  it('keeps an authored row ahead of a stray old list', () => {
    const row = { id: 'mine', kind: 'stat', statId: 'gold', facet: 'max', amount: 3 };
    const world = raw();
    Object.assign(world.options[0].values![1], { modifiers: [row] });
    expect(choiceOf(migrateWorld(world).options!).values[1].modifiers?.map((r) => r.id)).toEqual(['mine', 'diff:hard:0', 'diff:hard:1']);
  });
});

describe('a 3.9.0 world’s Options in play', () => {
  const opened = (diff: string) => {
    const { stats, entities, options } = migrateWorld(raw());
    return openingStateOf({ stats, entities, options }, { traits: [], owned: {}, options: { diff, hc: true } }).stats.find((s) => s.id === 'gold');
  };

  it('start each value with the same value, bounds and regen', () => {
    expect(opened('easy')).toMatchObject({ value: 60, min: 5, max: 201, regen: 3 });
    expect(opened('hard')).toMatchObject({ value: 51, min: 0, max: 51, regen: 1 });
    expect(opened('untyped')).toMatchObject({ value: 10, min: 0, max: 101, regen: 1 });
  });

  it('never move a starting value on a switch during play', () => {
    const { stats, options } = migrateWorld(raw());
    const world: TraitWorld = { traits: [], groups: [], options, optionValues: { diff: 'hard', hc: true } };
    const settled = settleTraits({ stats: seedStatBases(stats.map((s) => ({ ...s, value: 40 }))), traits: [], disabledTraitIds: [], appliedValues: {} }, world);
    expect(settled.state.stats[0]).toMatchObject({ value: 40, max: 51 });
    expect(deriveEffectiveStats(settled.state.stats, statTraitsInForce(settled.state, world))[0].value).toBe(40);
  });

  it('list each row to the player, the untyped one gone, and Starting Values out of the in-play tab', () => {
    const { stats, entities, options } = migrateWorld(raw());
    const world = { stats, statGroups: [], entities };
    const [easy, , , , untyped] = choiceOf(options!).values;
    const read = (rows: typeof easy.modifiers, play = false) =>
      optionRowLines(rows, world, { play }).map((l) => `${l.owner ? `${l.owner}: ` : ''}${l.label} ${l.facet} ${l.amount}`);
    expect(read(easy.modifiers)).toEqual(['Gold value 50', 'Gold max 100', 'Gold min 5', 'Gold regen 2', 'Wolf: Health regen -3']);
    expect(read(easy.modifiers, true)).toEqual(['Gold max 100', 'Gold min 5', 'Gold regen 2', 'Wolf: Health regen -3']);
    expect(read(untyped.modifiers)).toEqual([]);
  });
});
