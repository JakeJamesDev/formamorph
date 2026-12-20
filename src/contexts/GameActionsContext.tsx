import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { GameActions } from '@/lib/gameActions/gameActions';
import { createPlayContext, type PlayContext, type PlayInputs } from '@/lib/gameActions/playContext';
import { createRunControl, type RunControl } from '@/lib/gameActions/runControl';
import { terminateWorker } from '@/lib/saveConversionWorkerUtils';

export interface GameActionsHost {
  /** The families the game view built; null until it renders its first time. */
  actions: GameActions | null;
  runControl: RunControl;
  play: PlayContext;
  /** The game view hands over its once-built families before it renders any panel. */
  provide: (actions: GameActions) => void;
  /** Points the play context at the inputs of the render that committed. */
  setInputs: (inputs: PlayInputs) => void;
}

export const GameActionsContext = createContext<GameActionsHost | null>(null);

const buildHost = (): GameActionsHost => {
  const { play, set } = createPlayContext();
  const host: GameActionsHost = {
    actions: null, runControl: createRunControl(), play,
    provide: (actions) => { host.actions = actions; },
    setInputs: set,
  };
  return host;
};

/** One run-control holder, play context and set of Game Actions for each mounted game. */
export function GameActionsProvider({ children }: { children: ReactNode }) {
  const [host] = useState(buildHost);
  // Drops the reaches at unmount; a run still landing can refill the bounded memo until it is collected.
  useEffect(() => () => host.play.gates?.clear(), [host]);
  // The save actions' legacy-save worker ends with the game.
  useEffect(() => terminateWorker, []);
  return <GameActionsContext.Provider value={host}>{children}</GameActionsContext.Provider>;
}

const useHost = (): GameActionsHost => {
  const host = useContext(GameActionsContext);
  if (!host) throw new Error('Game Actions are read outside a GameActionsProvider');
  return host;
};

/** The mounted game's bound actions; one identity for the game's life. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useGameActions = (): GameActions => {
  const { actions } = useHost();
  if (!actions) throw new Error('A game action was read before the game view built its families');
  return actions;
};

/** The mounted game's run-control holder. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const useRunControl = (): RunControl => useHost().runControl;

/** The mounted game's play context. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export const usePlayContext = (): PlayContext => useHost().play;

/** The game view calls this each render with its once-built families and the render's inputs. A render that never commits leaves no inputs behind. */
// eslint-disable-next-line react-refresh/only-export-components -- the hook ships beside its provider
export function useProvideGameActions(actions: GameActions, inputs: PlayInputs): void {
  const { provide, setInputs } = useHost();
  // The families never change for a mounted game, so this write is the same object each render.
  provide(actions);
  useLayoutEffect(() => { setInputs(inputs); });
}
