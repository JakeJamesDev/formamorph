import { describe, expect, it } from 'vitest';
import { APP_VERSION, migrateSave, migrateWorld } from './version';
import { liveSnapshotOf } from './globalSaveFields';
import { seedStatBases, setTraitEnabled, type TraitWorld } from './traitRuntime';
import type { PlayerStat, SaveObject, Trait } from '@/types';

describe('migrateWorld — trait Stat Changes become Modifier rows', () => {
  const raw = () => ({
    version: APP_VERSION,
    stats: [{ id: 'hp', name: 'Health' }],
    traitGroups: [{ id: 'bp', name: 'Blueprints', parentId: null, system: 'blueprints' }],
    traits: [{
      id: 'tough', name: 'Tough', groupId: 'bp',
      statChanges: [
        { statId: 'hp', value: 5, type: 'starting' },
        { statId: 'hp', value: 10, type: 'max' },
        { statId: 'hp', value: -1, type: 'min', interval: 'hour' },
        { statId: 'hp', value: 2, type: 'regen', target: 'global' },
        { statId: 'hp', value: 7 },
      ],
    }],
    entities: [{
      id: 'ash', name: 'Ash',
      traits: [{ id: 'oath', name: 'Oath', statChanges: [{ statId: 'hp', value: 3, type: 'max', target: 'global' }] }],
      traitLinks: [{
        id: 'l', originalId: 'tough', kind: 'trait', originalName: 'Tough', groupId: null,
        overrides: { tough: { statChanges: { value: [{ statId: 'hp', value: 4, type: 'max' }], blueprint: [{ statId: 'hp', value: 10, type: 'max' }] } } },
      }],
    }],
  });

  it('maps each facet, keeps the global target, and drops `interval` and a row with no facet', () => {
    const world = migrateWorld(raw());
    expect(world.traits[0]).not.toHaveProperty('statChanges');
    expect(world.traits[0].modifiers).toEqual([
      { id: 'tough:0', kind: 'stat', statId: 'hp', facet: 'value', amount: 5 },
      { id: 'tough:1', kind: 'stat', statId: 'hp', facet: 'max', amount: 10 },
      { id: 'tough:2', kind: 'stat', statId: 'hp', facet: 'min', amount: -1 },
      { id: 'tough:3', kind: 'stat', statId: 'hp', facet: 'regen', amount: 2, target: 'global' },
    ]);
    expect(world.entities[0].traits![0].modifiers).toEqual([{ id: 'oath:0', kind: 'stat', statId: 'hp', facet: 'max', amount: 3, target: 'global' }]);
  });

  it('moves a Link\'s Stat Changes override onto its rows, both sides agreeing on ids', () => {
    const { overrides } = migrateWorld(raw()).entities[0].traitLinks![0];
    expect(overrides!.tough).toEqual({ modifiers: {
      value: [{ id: 'tough:0', kind: 'stat', statId: 'hp', facet: 'max', amount: 4 }],
      blueprint: [{ id: 'tough:0', kind: 'stat', statId: 'hp', facet: 'max', amount: 10 }],
    } });
  });

  it('gives the same world twice', () => {
    const once = migrateWorld(raw());
    expect(migrateWorld(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});

describe('a shipped save\'s trait records', () => {
  const stat = { id: 'hp', name: 'Health', type: 'number', description: '', min: 0, max: 10, value: 10, regen: 0, descriptors: [] } as PlayerStat;
  const tough: Trait = { id: 'tough', name: 'Tough', modifiers: [{ id: 'r0', kind: 'stat', statId: 'hp', facet: 'value', amount: 5 }] };
  const saved = (): SaveObject => ({
    name: 'Shipped', version: APP_VERSION, stateHistory: [],
    // A cap at 10 let the +5 move only 3, and the record says so.
    currentState: {
      globalStats: seedStatBases([{ ...stat, value: 10 }]), globalTraits: [{ id: 'tough', name: 'Tough', statChanges: [{ statId: 'hp', value: 5, type: 'starting' }] }],
      appliedTraitValues: { global: { tough: { hp: 3 } } },
    },
  }) as unknown as SaveObject;

  it('load into the Modifier ledger, and switching the trait off reverses exactly what it moved', () => {
    const { currentState } = migrateSave(saved());
    expect(currentState.globalTraits[0].modifiers).toEqual([{ id: 'tough:0', kind: 'stat', statId: 'hp', facet: 'value', amount: 5 }]);
    const live = liveSnapshotOf(currentState);
    const world: TraitWorld = { traits: [tough], groups: [] };
    const off = setTraitEnabled(
      { stats: live.globalStats, traits: live.globalTraits, disabledTraitIds: [], appliedValues: live.appliedTraitValues ?? {} }, 'tough', false, world,
    ).state;
    expect(off.stats[0].value).toBe(7);
  });
});
