import { pageTurnId, turnPage } from '@/lib/actionAttachments';
import type { PlayState } from '@/lib/playReads';
import { stateBeforePageOne, stateSlicesOf } from '@/lib/saveCodec';
import { regenerateState } from '@/lib/turnHistory';
import type { GameState } from '@/types';
import type { PlayContext, PlayInputs } from './playContext';
import { playReadsFrom } from './playReadsFrom';

/** The state the turn on `page` was sent from, its listed actions applied; null when the save holds none. */
export const stateAtSend = (state: PlayState, page: number): GameState | null => {
  const turnId = pageTurnId(state.fullMessageHistory, page);
  return (turnId && state.sentActions[turnId]?.after?.state) || regenerateState(state.gameStates, stateBeforePageOne(state), page);
};

/** The live state with a page snapshot's slices over it. */
export const stateAtSnapshot = (state: PlayState, snapshot: GameState, play: PlayContext): PlayState =>
  ({ ...state, ...stateSlicesOf(snapshot, play.read().gameData.locations) });

/** What a past name resolves from beside its snapshot. */
const namingInputs = (inputs: PlayInputs, state: PlayState) =>
  [inputs.playWorld, inputs.playSession, inputs.libraryPersona.libraryPersona, state.personaRef] as const;

/**
 * Reads the names the cast had while a stored turn played: at its send and at its end. A pin or an Option can rename a
 * character later, and the turn's message keeps the name from its own time.
 */
export const pastNamesOver = (play: PlayContext) => {
  let cache = new WeakMap<object, readonly string[]>();
  let readUnder: readonly unknown[] = [];

  const namesIn = (state: PlayState, snapshot: GameState, key: object): readonly string[] => {
    const held = cache.get(key);
    if (held) return held;
    let names: string[] = [];
    try {
      // No Running Turn and no shared gate memo: a past state takes neither the turn's values nor a live entry's place.
      names = playReadsFrom(stateAtSnapshot(state, snapshot, play), { ...play, gates: undefined }, { runningTurn: { current: null } })
        .allEntities().map((entity) => entity.name);
    } catch (error) {
      console.warn('A page snapshot gives no names', error);
    }
    cache.set(key, names);
    return names;
  };

  return (state: PlayState, turnId: string): readonly string[] => {
    const page = turnPage(state.fullMessageHistory, turnId);
    if (page === undefined) return [];
    const under = namingInputs(play.read(), state);
    if (under.some((input, i) => !Object.is(input, readUnder[i]))) {
      cache = new WeakMap();
      readUnder = under;
    }
    const sent = stateAtSend(state, page);
    const ended = state.gameStates[page - 1];
    return [
      // Page one's send state is built anew on each read, so its record is the key.
      ...(sent ? namesIn(state, sent, (page === 1 && !state.sentActions[turnId]?.after && state.openingRecord.before) || sent) : []),
      ...(ended ? namesIn(state, ended, ended) : []),
    ];
  };
};
