// An owned trait keeps the rows the save applied, as a global trait does (Q7): the world's later edits rename it but
// never rebalance it.
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { openingFold, type OpeningFoldWorld } from './openingState';
import { inPlayOwners, allOwnerTrees } from './ownedTraitsInPlay';
import { recordOwnedModifiers, type RecordOwned } from './ownedTraitState';
import { applyCodeTraitSwitches, type GatedTraitResult, type TraitRuntimeState, type TraitWorld } from './traitRuntime';
import { useSettleOnSaveLoad } from './useSettleOnSaveLoad';
import type { Entity, GameLocation, GameState, OwnedTraitStates, PersonaRef, Stat, Trait } from '@/types';
import { traitRows } from '@/test/traitRows';

const stat = (id: string, value: number, over: Partial<Stat> = {}): Stat => ({
  id, name: id, type: 'number', description: '', min: 0, max: 100, value, regen: 0, descriptors: [], ...over,
});

// Hardy moves Bram's own Vigor and, through a global row, the global Gold. Spur is a second trait to switch.
const hardyAt = (max: number, starting: number, gold: number, over: Partial<Trait> = {}): Trait => ({
  id: 'hardy', name: 'Hardy', playerDescription: 'Tough as nails.', playerToggle: true,
  modifiers: traitRows([{ statId: 'vigor', value: max, type: 'max' }, { statId: 'vigor', value: starting, type: 'starting' }, { statId: 'gold', value: gold, type: 'max' }]),
  ...over,
});
const spur: Trait = { id: 'spur', name: 'Spur', playerToggle: true, modifiers: traitRows([{ statId: 'vigor', value: 1, type: 'regen' }]) };

const worldWith = (hardy: Trait): OpeningFoldWorld => ({
  stats: [stat('gold', 5)],
  statGroups: [],
  traits: [],
  traitGroups: [],
  entities: [{ id: 'bram', name: 'Bram', description: '', locations: [], stats: [stat('vigor', 3, { max: 10 })], traits: [hardy, spur] } as Entity],
  locations: [{ id: 'gate', name: 'Gate', description: '', isStarting: true } as GameLocation],
  dictionaries: [],
});
const played = worldWith(hardyAt(5, 2, 4));
// The author's later edit: bigger numbers, a new name and a new description.
const edited = worldWith(hardyAt(50, 20, 40, { name: 'Hardy II', playerDescription: 'Tougher than nails.' }));

const none: PersonaRef = { source: 'none' };
const ownerWorldOf = (world: OpeningFoldWorld) => ({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [], entities: world.entities ?? [] });
/** The play world a loaded save reads under `world`, its owners read through `owned`'s records. */
const playWorld = (world: OpeningFoldWorld, owned: OwnedTraitStates | undefined): TraitWorld => ({
  traits: world.traits ?? [], groups: world.traitGroups ?? [], entities: world.entities ?? [], persona: none,
  ...inPlayOwners(ownerWorldOf(world), none, [], owned),
});

/** A save written and read back. */
const saved = (state: TraitRuntimeState): TraitRuntimeState => JSON.parse(JSON.stringify(state)) as TraitRuntimeState;
const switched = (state: TraitRuntimeState, world: OpeningFoldWorld, traitId: string, enabled: boolean) =>
  applyCodeTraitSwitches(state, [{ traitId, enabled, by: 'test', ownerId: 'bram' }], playWorld(world, state.ownedTraits)).state;

/** A stat's value and bounds. */
const numbers = (stats: readonly { id: string; value: number; min: number; max: number; regen?: number }[] | undefined, id: string) => {
  const s = stats?.find((one) => one.id === id);
  return s && { value: s.value, min: s.min, max: s.max, regen: s.regen ?? 0 };
};
const vigor = (state: TraitRuntimeState) => numbers(state.entityStats?.bram, 'vigor');
const gold = (state: TraitRuntimeState) => numbers(state.stats, 'gold');

const started = saved(openingFold(played, { traits: [], owned: { bram: ['hardy'] } }).traitState);
const beforeHardy = openingFold(played, { traits: [], owned: { bram: [] } }).traitState;

describe('owned trait rows across a world edit', () => {
  it('starts a new game with each pick recording the rows it applied', () => {
    expect(started.ownedTraits?.bram.modifiers).toEqual({ hardy: hardyAt(5, 2, 4).modifiers });
    expect(vigor(started)).toEqual({ value: 5, min: 0, max: 15, regen: 0 });
    expect(gold(started)?.max).toBe(104);
  });

  it('keeps the applied bounds after the author edits the rows, when a later switch re-derives them', () => {
    const next = switched(started, edited, 'spur', true);
    expect(vigor(next)).toEqual({ value: 5, min: 0, max: 15, regen: 1 });
    expect(gold(next)?.max).toBe(104);
  });

  it("reads the edited trait's name and description from the world", () => {
    const hardy = playWorld(edited, started.ownedTraits).owners?.find((o) => o.id === 'bram')?.traits.find((t) => t.id === 'hardy');
    expect(hardy).toMatchObject({ name: 'Hardy II', playerDescription: 'Tougher than nails.', modifiers: hardyAt(5, 2, 4).modifiers });
  });

  it('switching the trait off after the edit restores the pre-trait numbers exactly', () => {
    const off = switched(started, edited, 'hardy', false);
    expect(vigor(off)).toEqual(numbers(beforeHardy.entityStats?.bram, 'vigor'));
    expect(gold(off)).toEqual(gold(beforeHardy));
    // Switched back on, it applies its recorded rows again, not the edit.
    expect(vigor(switched(off, edited, 'hardy', true))).toEqual(vigor(started));
  });
});

describe('a save written before owned traits recorded their rows', () => {
  const { modifiers: _rows, ...bram } = started.ownedTraits!.bram;
  const oldSave: TraitRuntimeState = { ...started, ownedTraits: { bram } };
  // A history page holds the save's stats and traits, as GameplayContext's snapshot writes them.
  const oldPage = {
    globalStats: oldSave.stats, globalTraits: oldSave.traits, disabledTraitIds: [], ownedTraits: { bram }, entityStats: oldSave.entityStats,
  } as Partial<GameState> as GameState;

  /** Load the old save under `world`, as the load settle does, and report the live state and history it commits. */
  const load = (world: OpeningFoldWorld) => {
    const commit = vi.fn<(result: GatedTraitResult) => void>();
    const history = { states: [oldPage], commit: vi.fn<(states: GameState[]) => void>() };
    const trees = allOwnerTrees(ownerWorldOf(world));
    const recordOwned: RecordOwned = (owned) => recordOwnedModifiers(owned, trees);
    const { rerender } = renderHook(
      ({ loads }) => useSettleOnSaveLoad(loads, true, oldSave, () => playWorld(world, oldSave.ownedTraits), (t) => t.name, commit, history, undefined, recordOwned),
      { initialProps: { loads: 0 } },
    );
    rerender({ loads: 1 });
    return { state: commit.mock.calls[0]?.[0].state, pages: history.commit.mock.calls[0]?.[0] };
  };

  it("captures the world's current rows once on load, live and in the history", () => {
    const { state, pages } = load(edited);
    expect(state?.ownedTraits?.bram.modifiers).toEqual({ hardy: hardyAt(50, 20, 40).modifiers });
    expect(pages?.[0].ownedTraits?.bram.modifiers).toEqual({ hardy: hardyAt(50, 20, 40).modifiers });
  });

  it('plays on the captured rows after a further edit, and saves them', () => {
    const { state } = load(edited);
    const further = worldWith(hardyAt(99, 9, 99));
    const off = switched(state!, further, 'hardy', false);
    // Off gives back exactly what the save's value record says moved; the bounds fall to the bases.
    expect(vigor(off)).toEqual({ value: 3, min: 0, max: 10, regen: 0 });
    const on = switched(off, further, 'hardy', true);
    expect(vigor(on)?.max).toBe(60);
    expect(saved(on).ownedTraits?.bram.modifiers).toEqual({ hardy: hardyAt(50, 20, 40).modifiers });
  });
});
