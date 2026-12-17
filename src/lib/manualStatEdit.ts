/**
 * The manual stat edits (the in-game sliders) over the playthrough's slices. An edit is post-turn state, so it also
 * patches the page's snapshot, which a regenerate of the next turn restores from. `page` is 1-based; a slot not yet
 * captured is left alone.
 */
import { entityStatDeltas, withEntityStatValue } from '@/lib/entityStats';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { SliceAccess } from '@/lib/sliceStore';
import { placeSnapshot } from '@/lib/turnHistory';
import type { PlayerStat } from '@/types';

type Slices = SliceAccess<PlaythroughState>;

/** Sets the player's stats to `stats`, on the page too. */
export function writeManualGlobalStats(at: Slices, stats: PlayerStat[], page: number): void {
  at.set('globalStats', stats);
  const idx = page - 1;
  at.set('gameStates', (prev) => (idx >= 0 && idx < prev.length ? placeSnapshot(prev, idx, { ...prev[idx], globalStats: stats }) : prev));
}

/** Sets an entity's stat. The baseline moves with it, so the edit is not counted as the turn's change. Every write is
 *  absolute, so a burst of slider moves lands on the last value without drift. */
export function writeManualEntityStat(at: Slices, ownerId: string, statId: string, value: number, page: number): void {
  const turnChange = entityStatDeltas(at.get('entityStats'), at.get('entityStatBaseline'))[ownerId]?.[statId] ?? 0;
  at.set('entityStats', (prev) => withEntityStatValue(prev, ownerId, statId, value));
  at.set('entityStatBaseline', (prev) => withEntityStatValue(prev, ownerId, statId, value - turnChange));
  const idx = page - 1;
  at.set('gameStates', (prev) => (idx >= 0 && idx < prev.length && prev[idx].entityStats
    ? placeSnapshot(prev, idx, { ...prev[idx], entityStats: withEntityStatValue(prev[idx].entityStats, ownerId, statId, value) })
    : prev));
}

/** Puts an undone edit's old value back into the page's snapshot, which the edit patched. */
export function revertManualStatPage(at: Slices, ownerId: string | null, statId: string, value: number, page: number): void {
  const idx = page - 1;
  at.set('gameStates', (prev) => {
    const snapshot = prev[idx];
    if (!snapshot) return prev;
    if (ownerId === null) {
      return placeSnapshot(prev, idx, { ...snapshot, globalStats: snapshot.globalStats.map((s) => (s.id === statId ? { ...s, value } : s)) });
    }
    return snapshot.entityStats ? placeSnapshot(prev, idx, { ...snapshot, entityStats: withEntityStatValue(snapshot.entityStats, ownerId, statId, value) }) : prev;
  });
}
