import { storedNameNow } from '@/lib/castNames';
import type { PlayState } from '@/lib/playReads';
import type { TurnParticipants } from '@/lib/turnParticipants';
import type { Entity } from '@/types';
import type { PlayContext } from './playContext';
import type { RunControl } from './runControl';

/** The Turn Participants of `state`'s history, named from `cast`. A turn no page snapshot covers goes by the renames
 *  of the turn running now. */
export const turnParticipantsFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>, cast: readonly Entity[],
): TurnParticipants => {
  const past = play.past?.finder(play, state, cast);
  return {
    nameNow: (name, turnId) => {
      const found = turnId === undefined ? undefined : past?.(name, turnId);
      if (found !== undefined) return found;
      // Read at each use, so a module kept from a call sees the turn running now.
      const names = run.runningTurn.current?.reads.names;
      return names ? storedNameNow({ ...names, current: { ...names.current, characters: cast } }, name, turnId) : name;
    },
    namesAt: (turnId) => play.past?.namesAt(play, state, turnId) ?? [],
  };
};
