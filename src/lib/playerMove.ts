/**
 * The player's move to a place, written on the store: the location, the cast placed for the story clock there, and
 * the scene rows of the followers who came along.
 */
import { storyMinute } from '@/lib/gameClock';
import { calendarOf } from '@/lib/playReads';
import { currentFollowers, placeCast } from '@/lib/followerBook';
import { sceneAfterMove } from '@/lib/presence';
import { latestTurnId } from '@/lib/scriptTells';
import type { TurnParticipants } from '@/lib/turnParticipants';
import type { PositionWorld } from '@/lib/positionPlay';
import type { SliceAccess } from '@/lib/sliceStore';
import type { PlaythroughState } from '@/lib/playthroughState';
import type { Entity, GameLocation } from '@/types';

/** What a move reads over the state it writes. */
export interface MoveReads {
  positionWorld(now: number, playerAt: string | undefined): PositionWorld;
  allEntities(): Entity[];
  participants(): TurnParticipants;
}

/**
 * Moves the player to `to` on `at`. `readsOf` reads the state `at` holds now. `keepRows` false leaves the scene rows
 * to a caller that adds followers first.
 */
export function movePlayer(
  at: SliceAccess<PlaythroughState>, readsOf: () => MoveReads, to: GameLocation, keepRows = true,
): void {
  at.set('currentLocation', to);
  placeCast(at, readsOf().positionWorld(storyMinute(at.get('gameTime'), calendarOf(at.get('startHour'))), to.id));
  if (keepRows) keepFollowerRows(at, readsOf);
}

/** The scene keeps only the followers' rows. */
export function keepFollowerRows(at: SliceAccess<PlaythroughState>, readsOf: () => MoveReads): void {
  const followers = currentFollowers(at);
  const reads = readsOf();
  const cast = reads.allEntities();
  const participants = reads.participants();
  const turnId = latestTurnId(at.get('fullMessageHistory'));
  at.set('visibleEntities', (rows) => {
    const named = rows.map((row) => ({ row, name: participants.nameNow(row.name, turnId, 'scene') }));
    const kept = sceneAfterMove(named, followers, cast);
    return kept === named ? rows : kept.map(({ row }) => row);
  });
}
