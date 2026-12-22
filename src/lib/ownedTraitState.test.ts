import { describe, expect, it } from 'vitest';
import { heldEntityIds, ownedTraitStatesFrom, recordOwnedModifiers, withHeldOwners, withPlayedLibraryPersonas, withRecordedModifiers } from './ownedTraitState';
import { GLOBAL_STATS_HOLDER, appliedValuesOf } from './traitCopies';
import type { GameState, ModifierCopy, OwnedTraitStates, PlayerStat, Trait, TraitRow } from '@/types';

/** A trait's held value record as the save keeps it. */
const traitCopy = (ownerId: string | null, traitId: string, values: Record<string, number>): ModifierCopy =>
  ({ copyId: `trait:${ownerId}/${traitId}`, origin: { kind: 'trait', ownerId, traitId }, startedAt: 0, values });

const state = (extra: Partial<GameState> = {}) => ({ discoveredEntities: [], ...extra }) as unknown as GameState;

describe('ownedTraitStatesFrom', () => {
  it('starts each entity with its picks chosen and none switched off, leaving out an entity with no picks', () => {
    expect(ownedTraitStatesFrom({ ash: ['tamed'], bob: [] })).toEqual({ ash: { chosen: ['tamed'] } });
  });
});

describe('heldEntityIds', () => {
  it('holds the world entities, the discovered cast, and a library persona, never a world persona twice', () => {
    const discovered = state({ discoveredEntities: [{ entity: { id: 'added', name: 'Added' }, sourceTurnId: 't' }] });
    expect(heldEntityIds(['ash'], discovered, { source: 'library', entityId: 'lib' })).toEqual(new Set(['ash', 'added', 'lib']));
    expect(heldEntityIds(['ash'], state(), { source: 'world', entityId: 'gone' })).toEqual(new Set(['ash']));
  });

  it('holds each library persona the state records as played', () => {
    expect(heldEntityIds(['ash'], state({ playedLibraryPersonaIds: ['lib-a', 'lib-b'] }), { source: 'library', entityId: 'lib-b' }))
      .toEqual(new Set(['ash', 'lib-a', 'lib-b']));
  });
});

describe('withPlayedLibraryPersonas', () => {
  it('adds each new library persona once, and keeps the same list when none is new', () => {
    const recorded = ['lib-a'];
    expect(withPlayedLibraryPersonas(recorded, { source: 'library', entityId: 'lib-b' }, { source: 'library', entityId: 'lib-b' }))
      .toEqual(['lib-a', 'lib-b']);
    expect(withPlayedLibraryPersonas(recorded, { source: 'library', entityId: 'lib-a' }, { source: 'world', entityId: 'ash' }, { source: 'none' }, undefined))
      .toBe(recorded);
  });
});

describe('withHeldOwners', () => {
  it("drops an entity's owned state and cascade-off list once it is gone, and always keeps the global part", () => {
    const pruned = withHeldOwners(state({
      ownedTraits: { ash: { chosen: ['tamed'] }, gone: { chosen: ['x'] } },
      cascadeOffTraitIds: { global: ['t'], owners: { ash: ['z'], gone: ['y'] } },
      modifiers: {
        [GLOBAL_STATS_HOLDER]: [traitCopy(null, 't', { h: 1 }), traitCopy('ash', 'paladin', { h: 5 }), traitCopy('gone', 'paladin', { h: 5 })],
        ash: [traitCopy('ash', 'paladin', { h: 2 })],
        gone: [traitCopy('gone', 'paladin', { h: 3 })],
      },
    }), new Set(['ash']));
    expect(pruned.ownedTraits).toEqual({ ash: { chosen: ['tamed'] } });
    expect(pruned.cascadeOffTraitIds).toEqual({ global: ['t'], owners: { ash: ['z'] } });
    expect(appliedValuesOf(pruned.modifiers)).toEqual({ t: { h: 1 }, 'ash/paladin': { h: 5 }, 'ash/paladin/stats': { h: 2 } });
  });

  it('writes no owners part once every owner is gone', () => {
    const pruned = withHeldOwners(state({
      cascadeOffTraitIds: { global: ['t'], owners: { gone: ['y'] } },
      modifiers: { [GLOBAL_STATS_HOLDER]: [traitCopy('gone', 'paladin', { h: 5 })] },
    }), new Set());
    expect(pruned.cascadeOffTraitIds).toEqual({ global: ['t'] });
    expect(pruned.modifiers).toBeUndefined();
  });

  it('keeps an owner’s state keyed by its own id, so None and a library persona share the global picks', () => {
    // The global cascade-off list and records sit in the global part, whichever of the two the save names.
    const shared = state({
      ownedTraits: { lib: { chosen: ['calm'] } }, cascadeOffTraitIds: { global: ['paladin'] },
      modifiers: { [GLOBAL_STATS_HOLDER]: [traitCopy(null, 'paladin', { h: 5 })] },
    });
    for (const persona of [undefined, { source: 'library' as const, entityId: 'lib' }]) {
      const kept = withHeldOwners(shared, heldEntityIds([], shared, persona));
      expect(kept.cascadeOffTraitIds).toEqual({ global: ['paladin'] });
      expect(appliedValuesOf(kept.modifiers)).toEqual({ paladin: { h: 5 } });
      expect(kept.ownedTraits).toEqual(persona ? { lib: { chosen: ['calm'] } } : {});
    }
  });

  it('drops the stat values of an entity once it is gone', () => {
    const vigor: PlayerStat = { id: 'v', name: 'Vigor', type: 'number', description: '', min: 0, max: 10, value: 4, regen: 0, descriptors: [] };
    const pruned = withHeldOwners(state({ entityStats: { ash: [vigor], gone: [vigor] } }), new Set(['ash']));
    expect(pruned.entityStats).toEqual({ ash: [vigor] });
  });

  it('leaves a state with neither map as it is', () => {
    const plain = state();
    expect(withHeldOwners(plain, new Set())).toBe(plain);
  });
});

describe('recording owned trait rows', () => {
  const row = (amount: number): TraitRow => ({ id: 'r0', kind: 'stat', statId: 'grit', facet: 'max', amount });
  const trait = (id: string, amount: number): Trait => ({ id, name: id, modifiers: [row(amount)] });
  const trees = [{ id: 'ash', traits: [trait('tamed', 5), trait('gift', 7), trait('spare', 9)] }];

  it('records a picked and a granted trait from the tree, and keeps a switched-off pick', () => {
    const states: OwnedTraitStates = { ash: { chosen: ['tamed'], disabled: ['tamed'], granted: ['gift'] } };
    expect(recordOwnedModifiers(states, trees)?.ash.modifiers).toEqual({ tamed: [row(5)], gift: [row(7)] });
  });

  it('keeps a record the save already holds, and drops one whose trait is neither picked nor granted', () => {
    const states: OwnedTraitStates = { ash: { chosen: ['tamed'], modifiers: { tamed: [row(1)], spare: [row(2)] } } };
    expect(recordOwnedModifiers(states, trees)?.ash).toEqual({ chosen: ['tamed'], modifiers: { tamed: [row(1)] } });
  });

  it('returns the same object when every held trait already has its record', () => {
    const states: OwnedTraitStates = { ash: { chosen: ['tamed'], modifiers: { tamed: [row(1)] } } };
    expect(recordOwnedModifiers(states, trees)).toBe(states);
  });

  it("reads a held trait's record over its tree, and ignores a record whose trait is no longer held", () => {
    const states: OwnedTraitStates = { ash: { chosen: ['tamed'], modifiers: { tamed: [row(1)], spare: [row(2)] } } };
    const [ash] = withRecordedModifiers(trees, states);
    expect(ash.traits.map((t) => t.modifiers)).toEqual([[row(1)], [row(7)], [row(9)]]);
    expect(withRecordedModifiers(trees, { ash: { chosen: [] } })).toBe(trees);
  });

  it('keeps a Grant Skill row out of the record, and reads it from the tree', () => {
    const grant = (skillId: string): TraitRow => ({ id: skillId, kind: 'skill', skillId });
    const tree = (...rows: TraitRow[]) => [{ id: 'ash', traits: [{ id: 'mage', name: 'Mage', modifiers: rows }] }];
    const states = recordOwnedModifiers<OwnedTraitStates>({ ash: { chosen: ['mage'] } }, tree(row(5), grant('fireball')));
    expect(states.ash.modifiers).toEqual({ mage: [row(5)] });
    expect(withRecordedModifiers(tree(row(9), grant('frost')), states)[0].traits[0].modifiers).toEqual([row(5), grant('frost')]);
  });
});
