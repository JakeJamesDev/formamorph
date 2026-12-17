import { createClockPanelActions, type ClockPanelActions } from './clockPanelActions';
import { createNarrationToolActions, type NarrationToolActions } from './narrationToolActions';
import { createPageHistoryActions, type PageHistoryActions } from './pageHistoryActions';
import { createSceneImageActions, type SceneImageActions } from './sceneImageActions';
import { createTurnActions, type TurnActions } from './turnActions';

/** The five families. */
export interface GameActions {
  turn: TurnActions;
  sceneImage: SceneImageActions;
  pageHistory: PageHistoryActions;
  clockPanel: ClockPanelActions;
  narrationTools: NarrationToolActions;
}

/** The actions the game view points the bound families at, as of the render that committed. */
export type GameActionHandlers = GameActions;

/** Binds the five families once; each method calls the handler `latest()` returns when it runs. */
export const bindGameActions = (latest: () => GameActionHandlers): GameActions => ({
  turn: createTurnActions(() => latest().turn),
  sceneImage: createSceneImageActions(() => latest().sceneImage),
  pageHistory: createPageHistoryActions(() => latest().pageHistory),
  clockPanel: createClockPanelActions(() => latest().clockPanel),
  narrationTools: createNarrationToolActions(() => latest().narrationTools),
});
