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

/**
 * Settles every owner's traits against the current world after a save load (Q34). Code bounds an older save stored
 * become code deltas first, in the live state and in `history`. `recordOwned` records each held owned trait's applied
 * rows that an older save lacks, in the live state and in `history`. A load that changes nothing commits nothing.
 */
export function settleOnLoad(
  held: TraitRuntimeState,
  at: TraitWorld,
  nameOf: (trait: Trait) => string,
  commit: (result: GatedTraitResult) => void,
  history?: SettleHistory,
  settle: TraitSettle = settleTraits,
  recordOwned: RecordOwned = (owned) => owned,
): void {
  const recorded = withOwnedRecorded(held, recordOwned);
  const stats = statsWithCodeDeltas(recorded.stats, recorded, at);
  const result = settle(stats === recorded.stats ? recorded : { ...recorded, stats }, at, nameOf);
  if (result.state !== held) commit(result);
  if (!history) return;
  const states = history.states.map((snapshot) => {
    const page = withOwnedRecorded(snapshot, recordOwned);
    return snapshotWithCodeDeltas(page, worldWithRecords(at, page.ownedTraits));
  });
  if (states.some((snapshot, i) => snapshot !== history.states[i])) history.commit(states);
}
