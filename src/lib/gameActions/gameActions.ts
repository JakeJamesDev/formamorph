import type { ClockPanelActions } from './clockPanelActions';
import type { NarrationToolActions } from './narrationToolActions';
import type { PageHistoryActions } from './pageHistoryActions';
import type { SaveActions } from './saveActions';
import type { SceneImageActions } from './sceneImageActions';
import type { TurnActions } from './turnActions';

/** The six families, each built once for a mounted game. */
export interface GameActions {
  turn: TurnActions;
  sceneImage: SceneImageActions;
  pageHistory: PageHistoryActions;
  clockPanel: ClockPanelActions;
  narrationTools: NarrationToolActions;
  save: SaveActions;
}
