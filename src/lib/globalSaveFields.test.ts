import { describe, it, expect } from 'vitest';
import { APP_VERSION, migrateSave } from './version';
import { liveSnapshotOf, savedAppliedValues, savedCascadeOff } from './globalSaveFields';
import { GLOBAL_STATS_HOLDER, appliedValuesOf } from './traitCopies';
import type { GameState, SaveObject } from '@/types';

const stat = { id: 'rampage', name: 'Rampage', type: 'number', description: '', min: 0, max: 100, value: 40, regen: 0, descriptors: [] };
const trait = { id: 'sworn', name: 'Sworn', modifiers: [] };

/** A snapshot as saves wrote it before global scope had its own fields. */
const oldSnapshot = (tag: string) => ({
  playerStats: [{ ...stat, value: tag === 'current' ? 40 : 10 }],
  playerTraits: [trait],
  disabledTraitIds: ['off'],
  appliedTraitValues: { sworn: { rampage: 5 }, 'ash/paladin': { vigor: 2 }, 'ash/paladin/stats': { trust: 1 } },
  cascadeOffTraitIds: { world: ['hale'], ash: ['loyal'] },
  ownedTraits: { ash: { chosen: ['paladin'] } },
  characterData: null,
});

const oldSave = () => ({
  name: 'Old', version: APP_VERSION,
  currentState: oldSnapshot('current'),
  stateHistory: [oldSnapshot('history')],
}) as unknown as SaveObject;

describe('a save written before global scope had its own fields', () => {
  it('loads with the same global stats and traits under the new names', () => {
    const { currentState } = migrateSave(oldSave());
    expect(currentState.globalStats).toEqual([{ ...stat, value: 40 }]);
    expect(currentState.globalTraits).toEqual([trait]);
    expect('playerStats' in currentState).toBe(false);
    expect('playerTraits' in currentState).toBe(false);
  });

  it('keeps the switched-off traits and owned traits as they were', () => {
    const { currentState } = migrateSave(oldSave());
    expect(currentState.disabledTraitIds).toEqual(['off']);
    expect(currentState.ownedTraits).toEqual({ ash: { chosen: ['paladin'] } });
  });

  it('splits the cascade-off traits into a global part and an owners part', () => {
    expect(migrateSave(oldSave()).currentState.cascadeOffTraitIds).toEqual({ global: ['hale'], owners: { ash: ['loyal'] } });
  });

  it('turns the applied trait values into trait copies, keeping an entity trait and its own-stat record apart', () => {
    const { currentState } = migrateSave(oldSave());
    expect('appliedTraitValues' in currentState).toBe(false);
    const copy = (ownerId: string | null, traitId: string) => ({ kind: 'trait', ownerId, traitId });
    expect(Object.fromEntries(Object.entries(currentState.modifiers!).map(([holder, copies]) => [holder, copies.map((c) => [c.origin, c.values])])))
      .toEqual({
        [GLOBAL_STATS_HOLDER]: [[copy(null, 'sworn'), { rampage: 5 }], [copy('ash', 'paladin'), { vigor: 2 }]],
        ash: [[copy('ash', 'paladin'), { trust: 1 }]],
      });
    expect(liveSnapshotOf(currentState).appliedTraitValues).toEqual(oldSnapshot('current').appliedTraitValues);
  });

  it('migrates every snapshot in the history', () => {
    const { stateHistory } = migrateSave(oldSave());
    expect(stateHistory[0].globalStats).toEqual([{ ...stat, value: 10 }]);
    expect(stateHistory[0].cascadeOffTraitIds).toEqual({ global: ['hale'], owners: { ash: ['loyal'] } });
    expect('playerStats' in stateHistory[0]).toBe(false);
  });

  it('changes nothing on a second migration', () => {
    const once = migrateSave(oldSave());
    const twice = migrateSave(once);
    expect(twice).toEqual(once);
    expect(twice.currentState).toBe(once.currentState);
    expect(twice.stateHistory[0]).toBe(once.stateHistory[0]);
  });

  it('leaves out a map the save never held', () => {
    const { currentState } = migrateSave({
      name: 'Old', version: APP_VERSION, currentState: { playerStats: [], playerTraits: [] }, stateHistory: [],
    } as unknown as SaveObject);
    expect(currentState).toMatchObject({ globalStats: [], globalTraits: [] });
    expect('cascadeOffTraitIds' in currentState).toBe(false);
    expect('appliedTraitValues' in currentState).toBe(false);
    expect('modifiers' in currentState).toBe(false);
  });
});

describe('the saved and live map shapes', () => {
  it('round-trip cascade-off traits', () => {
    const cascade = { global: ['hale'], owners: { ash: ['loyal'] } };
    expect(savedCascadeOff(cascade)).toEqual(cascade);
  });

  it('write nothing for an empty or emptied map', () => {
    expect(savedCascadeOff({})).toBeUndefined();
    expect(savedCascadeOff({ global: [], owners: { ash: [] } })).toBeUndefined();
    expect(savedAppliedValues({})).toBeUndefined();
    expect(liveSnapshotOf({ globalStats: [], globalTraits: [] } as unknown as GameState).cascadeOffTraitIds).toEqual({});
    expect(appliedValuesOf(undefined)).toEqual({});
  });

  it('hold a global trait with no stat record as an empty record, not nothing', () => {
    expect(savedAppliedValues({ sworn: {} })).toEqual({ global: { sworn: {} } });
  });
});
