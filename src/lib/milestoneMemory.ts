import type { BandTurn } from './turnBanding';
import { fixedEnglish } from './fixedEnglish';

/**
 * Pure helpers for turn memories: every summarized turn is a memory until the player forgets it, and
 * trimming decides what rides when they do not all fit. Player pins work in both directions.
 */

/** Player memory overrides, keyed by turn id: 'keep' protects a memory from trimming, 'drop' forgets it.
 *  Persisted in the save envelope. */
export type MemoryPinMap = Record<string, 'keep' | 'drop'>;

const numbered = (items: string[], from: number): string =>
  items.map((text, i) => `${from + i + 1}. ${text}`).join('\n');

/** The Milestone prompt's two list chips, for its preview. Both lists are numbered as one, kept first. */
export function milestoneMomentValues(kept: string[], fresh: string[]): Record<string, string> {
  const freshHeader = kept.length ? fixedEnglish('New moments to judge:') : fixedEnglish('New moments to judge, oldest first:');
  return {
    '<REMEMBERED MOMENTS>': kept.length ? fixedEnglish(`Moments already in memory, oldest first:\n${numbered(kept, 0)}`) : '',
    '<NEW MOMENTS>': `${freshHeader}\n${numbered(fresh, kept.length)}`,
  };
}

/** Every turn with a memory: all digest-carrying turns, chronological. This is the Memory panel's ledger. */
export function milestoneCandidates(turns: BandTurn[]): BandTurn[] {
  return turns.filter((t) => t.summary && t.summary.trim());
}

/** The memories whose pins change context: digest-carrying turns older than the verbatim floor. Fresher
 *  turns ride verbatim regardless. */
export function agedMilestoneCandidates(turns: BandTurn[], verbatimFloor: number): BandTurn[] {
  return turns.slice(0, Math.max(0, turns.length - verbatimFloor)).filter((t) => t.summary && t.summary.trim());
}

/** The candidates the player forgot. */
export function forgottenMemoryIds(candidates: BandTurn[], pins: MemoryPinMap = {}): Set<string> {
  return new Set(candidates.flatMap((t) => (t.turnId && pins[t.turnId] === 'drop' ? [t.turnId] : [])));
}

/** The candidates the player pinned. */
export function pinnedMemoryIds(candidates: BandTurn[], pins: MemoryPinMap = {}): Set<string> {
  return new Set(candidates.flatMap((t) => (t.turnId && pins[t.turnId] === 'keep' ? [t.turnId] : [])));
}

/** Which memories are out, and which the player holds, for every reader of the memories: the narration band, the
 *  planner band, Scene Recall, Formaquestion's story so far and the ledger. */
export function memoryEligibility(
  candidates: BandTurn[],
  pins: MemoryPinMap = {},
): { drop: Set<string>; pinned: Set<string> } {
  return { drop: forgottenMemoryIds(candidates, pins), pinned: pinnedMemoryIds(candidates, pins) };
}
