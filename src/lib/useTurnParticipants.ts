import { useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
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
  // The world and the persona reach the play inputs after the render that changed them.
  const play = host?.play;
  const subscribe = useCallback((listener: () => void) => play?.subscribe?.(listener) ?? (() => {}), [play]);
  const inputs = () => (play?.ready?.() ? play.read() : undefined);
  const world = useSyncExternalStore(subscribe, () => inputs()?.playWorld);
  const persona = useSyncExternalStore(subscribe, () => inputs()?.libraryPersona.libraryPersona);
  const discovered = usePlaythroughSlice('discoveredEntities');
  // A new object for each world and persona: the lookup reads both from the play inputs.
  const held = useMemo(() => world && { world, persona }, [world, persona]);
  return useMemo((): TurnParticipants => {
    if (!host || !held) return namesAsStored;
    return turnParticipantsFrom(
      { ...store.getSnapshot(), fullMessageHistory: history, gameStates, discoveredEntities: discovered }, host.play, host.runControl, cast,
    );
  }, [host, store, history, gameStates, discovered, cast, held]);
}
