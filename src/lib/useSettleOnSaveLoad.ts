import { useEffect, useRef } from 'react';
import {
  codeBoundsToDeltas, settleTraits, statTraitsInForce, type GatedTraitResult, type TraitForceState, type TraitRuntimeState,
  type TraitSettle, type TraitWorld,
} from './traitRuntime';
import { withOwnedRecorded, worldWithRecords, type RecordOwned } from './ownedTraitState';
import type { GameState, PlayerStat, Trait } from '@/types';

/** The save's history, which the load migrates with the live state. */
export interface SettleHistory {
  states: readonly GameState[];
  commit: (states: GameState[]) => void;
}

/** `stats` with an older save's code bounds turned into code deltas under the player's stat traits in
 *  force; the same array when none carried any. */
function statsWithCodeDeltas(stats: PlayerStat[], state: TraitForceState, world: TraitWorld): PlayerStat[] {
  const next = codeBoundsToDeltas(stats, statTraitsInForce(state, world));
  return next.every((stat, i) => stat === stats[i]) ? stats : next;
}

function snapshotWithCodeDeltas(snapshot: GameState, world: TraitWorld): GameState {
  const { globalStats, globalTraits, disabledTraitIds = [], ownedTraits, entityStats } = snapshot;
  const stats = statsWithCodeDeltas(globalStats, { traits: globalTraits, disabledTraitIds, ownedTraits, entityStats }, world);
  return stats === globalStats ? snapshot : { ...snapshot, globalStats: stats };
}

/** A value, or a getter the effect calls when it runs, so the value is never one a render held. */
export type Read<T> = T | (() => T);
const readNow = <T extends object>(value: Read<T>): T => (typeof value === 'function' ? (value as () => T)() : value);

/**
 * Settle every owner's traits against the current world once per save load (Q34), after the loaded state
 * and its world have rendered. Code bounds an older save stored become code deltas first, in the live state
 * and in `history`. `loads` is the gameplay save-load count; loads before mount don't settle. The settle
 * waits while `ready` is false, so a library persona's owner is in the world first. `recordOwned` records each
 * held owned trait's applied rows that an older save lacks, in the live state and in `history`. A load that
 * changes nothing commits nothing.
 */
export function useSettleOnSaveLoad(
  loads: number,
  ready: boolean,
  state: Read<TraitRuntimeState>,
  world: () => TraitWorld,
  nameOf: (trait: Trait) => string,
  commit: (result: GatedTraitResult) => void,
  history?: Read<SettleHistory>,
  settle: TraitSettle = settleTraits,
  recordOwned: RecordOwned = (owned) => owned,
): void {
  const settledLoads = useRef(loads);
  // The effect reads the latest render's inputs when it runs; only a load or the persona turning ready starts it.
  const latest = useRef({ state, world, nameOf, commit, history, settle, recordOwned });
  latest.current = { state, world, nameOf, commit, history, settle, recordOwned };
  useEffect(() => {
    if (!ready || loads === settledLoads.current) return;
    settledLoads.current = loads;
    const run = latest.current;
    const at = run.world();
    const held = readNow(run.state);
    const recorded = withOwnedRecorded(held, run.recordOwned);
    const stats = statsWithCodeDeltas(recorded.stats, recorded, at);
    const result = run.settle(stats === recorded.stats ? recorded : { ...recorded, stats }, at, run.nameOf);
    if (result.state !== held) run.commit(result);
    const history = run.history && readNow(run.history);
    if (!history) return;
    const states = history.states.map((snapshot) => {
      const page = withOwnedRecorded(snapshot, run.recordOwned);
      return snapshotWithCodeDeltas(page, worldWithRecords(at, page.ownedTraits));
    });
    if (states.some((snapshot, i) => snapshot !== history.states[i])) history.commit(states);
  }, [loads, ready]);
}
