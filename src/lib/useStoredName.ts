import { useContext, useMemo } from 'react';
import { GameActionsContext } from '@/contexts/GameActionsContext';
import { usePlaythroughStore } from '@/contexts/GameplayContext';
import { usePlaythroughSlice } from '@/contexts/usePlaythroughSlice';
import { storedNamesFrom } from '@/lib/gameActions/playReadsFrom';
import type { StoredName } from '@/lib/turnDigest';
import type { Entity } from '@/types';

/** Finds the name in `cast` of each character a turn of the history stored. Before the game view supplies its play
 *  inputs, names read as stored. */
export function useStoredName(cast: readonly Entity[]): StoredName {
  const host = useContext(GameActionsContext);
  const store = usePlaythroughStore();
  const history = usePlaythroughSlice('fullMessageHistory');
  const gameStates = usePlaythroughSlice('gameStates');
  return useMemo((): StoredName => {
    if (!host) return (name) => name;
    const { play, runControl } = host;
    const nameIn = storedNamesFrom({ ...store.getSnapshot(), fullMessageHistory: history, gameStates }, play, runControl, cast);
    return (name, turnId) => (play.ready?.() ? nameIn(name, turnId) : name);
  }, [host, store, history, gameStates, cast]);
}
