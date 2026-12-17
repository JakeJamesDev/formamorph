import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { bindGameActions, type GameActionHandlers, type GameActions } from '@/lib/gameActions/bindGameActions';
import { createPlayContext, type PlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { createRunControl, type RunControl } from '@/lib/gameActions/runControl';

export interface GameActionsHost {
  actions: GameActions;
  runControl: RunControl;
  play: PlayContext;
  /** Points the bound actions at the handlers and inputs of the render that committed. */
  refresh: (handlers: GameActionHandlers, inputs: PlayInputs) => void;
}

export const GameActionsContext = createContext<GameActionsHost | null>(null);

const buildHost = (): GameActionsHost => {
  let handlers: GameActionHandlers | null = null;
  const { play, set } = createPlayContext();
  const actions = bindGameActions(() => {
    if (!handlers) throw new Error('A game action ran before the game view mounted');
    return handlers;
  });
  return {
    actions, runControl: createRunControl(), play,
    refresh: (next, inputs) => { handlers = next; set(inputs); },
  };
};

/** One bound Game Actions object, run-control holder and play context for each mounted game. */
export function GameActionsProvider({ children }: { children: ReactNode }) {
  const [host] = useState(buildHost);
  return <GameActionsContext.Provider value={host}>{children}</GameActionsContext.Provider>;
}

const useHost = (): GameActionsHost => {
  const host = useContext(GameActionsContext);
  if (!host) throw new Error('Game Actions are read outside a GameActionsProvider');
  return host;
};

/** The mounted game's bound actions; one identity for the game's life. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameActions = (): GameActions => useHost().actions;

/** The mounted game's run-control holder. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useRunControl = (): RunControl => useHost().runControl;

/** The mounted game's play context. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const usePlayContext = (): PlayContext => useHost().play;

/** The game view calls this each render with its handlers and inputs. A render that never commits leaves nothing behind. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useRefreshGameActions(handlers: GameActionHandlers, inputs: PlayInputs): void {
  const { refresh } = useHost();
  useLayoutEffect(() => { refresh(handlers, inputs); });
}
