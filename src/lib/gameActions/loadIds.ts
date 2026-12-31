import { withAdoptedIds, withFilledIds } from '@/lib/adoptedIds';
import type { Named } from '@/lib/characterIds';
import type { GameViewStore } from '@/lib/gameViewState';
import { hasPlaceholders } from '@/lib/placeholders';
import type { PlayState } from '@/lib/playReads';
import { stateAtSend, stateSlicesOf } from '@/lib/saveCodec';
import { normalizeVisibleEntities } from '@/lib/sceneEntities';
import { pageCount } from '@/lib/turnHistory';
import type { ChatMessage, GameState } from '@/types';
import { adoptingCastFrom } from './heldCastFrom';
import type { PlayContext } from './playContext';
import { playReadsFrom } from './playReadsFrom';
import type { RunControl } from './runControl';

/** Whether any character's name holds a placeholder. Without one, no pin or Option can rename anybody. */
const canRename = (state: PlayState, play: PlayContext): boolean =>
  play.read().playWorld.playEntities.some(({ name }) => hasPlaceholders(name))
  || state.discoveredEntities.some(({ entity }) => hasPlaceholders(entity.name));

/** Reads the cast's names out of page snapshots, each snapshot once. */
const castIn = (state: PlayState, play: PlayContext) => {
  const read = new Map<GameState, readonly Named[]>();
  return (snapshot: GameState | null | undefined): readonly Named[] => {
    if (!snapshot) return [];
    const held = read.get(snapshot);
    if (held) return held;
    let rows: Named[] = [];
    try {
      const then = { ...state, ...stateSlicesOf(snapshot, play.read().gameData.locations) };
      // No Running Turn and no shared memo: a past state takes neither the turn's values nor a live entry's place.
      rows = playReadsFrom(then, { read: play.read }, { runningTurn: { current: null } }).allEntities().map(({ id, name }) => ({ id, name }));
    } catch (error) {
      console.warn('A page snapshot gives no names', error);
    }
    read.set(snapshot, rows);
    return rows;
  };
};

/** The loaded history with a map on each turn an older version stored, then an id for each name that has none in the cast. */
export const loadedIds = (state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>): ChatMessage[] => {
  const history = state.fullMessageHistory;
  const cast = adoptingCastFrom(state, play, run);
  const renames = canRename(state, play);
  const castOf = castIn(state, play);
  const filled = withFilledIds(history, {
    ...cast,
    onScreen: (page) => [
      ...normalizeVisibleEntities(state.gameStates[page - 1]?.visibleEntities), ...(page === pageCount(history.length) ? state.visibleEntities : []),
    ].map(({ name }) => name),
    castThen: (page) => (renames ? [castOf(state.gameStates[page - 1]), castOf(stateAtSend(state, page))] : []),
  });
  return withAdoptedIds(filled, cast);
};

/** Runs `action` once the loaded turns have their ids, at once when they do. A load that comes first drops it. */
export const onceIdsFilled = (viewStore: GameViewStore, action: () => void, dropped: () => void = () => {}): void => {
  if (!viewStore.get('idsPending')) {
    action();
    return;
  }
  const loads = viewStore.get('saveLoads');
  let done = false;
  const stop = viewStore.subscribe(() => {
    const passed = viewStore.get('saveLoads') !== loads;
    if (done || (!passed && viewStore.get('idsPending'))) return;
    done = true;
    stop();
    // Each one runs on its own: a write of the first would otherwise start the next inside it.
    queueMicrotask(passed ? dropped : action);
  });
};
