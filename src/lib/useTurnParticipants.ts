import { useContext, useMemo } from 'react';
import { GameActionsContext } from '@/contexts/GameActionsContext';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { namesAsStored, type TurnParticipants } from '@/lib/turnParticipants';
import { turnParticipantsFrom } from '@/lib/gameActions/turnParticipantsFrom';
import type { Entity } from '@/types';

/** The Turn Participants of the history, named from `cast`. Before the game view supplies its play inputs, names
 *  read as stored. */
export function useTurnParticipants(cast: readonly Entity[]): TurnParticipants {
  const host = useContext(GameActionsContext);
  const store = usePlaythroughStore();
  const history = usePlaythroughSlice('fullMessageHistory');
  const gameStates = usePlaythroughSlice('gameStates');
  return useMemo((): TurnParticipants => {
    if (!host) return namesAsStored;
    const { play, runControl } = host;
    const read = turnParticipantsFrom({ ...store.getSnapshot(), fullMessageHistory: history, gameStates }, play, runControl, cast);
    return {
      nameNow: (name, turnId) => (play.ready?.() ? read.nameNow(name, turnId) : name),
      namesAt: (turnId) => (play.ready?.() ? read.namesAt(turnId) : []),
    };
  }, [host, store, history, gameStates, cast]);
}
