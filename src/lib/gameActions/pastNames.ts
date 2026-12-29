import { pageTurnId } from '@/lib/actionAttachments';
import { nameAcross } from '@/lib/castNames';
import { sameCharacterName } from '@/lib/entityMatch';
import { nameKey } from '@/lib/namedMemories';
import { hasPlaceholders } from '@/lib/placeholders';
import type { PlayState } from '@/lib/playReads';
import { stateBeforePageOne, stateSlicesOf } from '@/lib/saveCodec';
import { parseTurnContent } from '@/lib/turnDigest';
import { regenerateState } from '@/lib/turnHistory';
import type { ChatMessage, Entity, GameState } from '@/types';
import type { PlayContext, PlayInputs } from './playContext';
import { playReadsFrom } from './playReadsFrom';

/** The state the turn on `page` was sent from, its listed actions applied; null when the save holds none. */
export const stateAtSend = (state: PlayState, page: number): GameState | null => {
  const turnId = pageTurnId(state.fullMessageHistory, page);
  return (turnId && state.sentActions[turnId]?.after?.state) || regenerateState(state.gameStates, stateBeforePageOne(state), page);
};

/** The live state with a page snapshot's slices over it. */
const stateAtSnapshot = (state: PlayState, snapshot: GameState, play: PlayContext): PlayState =>
  ({ ...state, ...stateSlicesOf(snapshot, play.read().gameData.locations) });

type Row = Pick<Entity, 'id' | 'name'>;

/** What a past name resolves from beside its snapshot. */
const namingInputs = (inputs: PlayInputs, state: PlayState) =>
  [inputs.playWorld, inputs.playSession, inputs.libraryPersona.libraryPersona, state.personaRef] as const;

/** Whether any character's name holds a placeholder. Without one, no pin or Option can rename anybody. */
const canRename = ({ playWorld }: PlayInputs, state: PlayState): boolean =>
  playWorld.playEntities.some(({ name }) => hasPlaceholders(name)) || state.discoveredEntities.some(({ entity }) => hasPlaceholders(entity.name));

/** The page of each turn in `history`, by its id. */
const pagesOf = (history: readonly ChatMessage[]): ReadonlyMap<string, number> => {
  const pages = new Map<string, number>();
  history.forEach(({ role, content }, at) => {
    const turnId = role === 'assistant' ? parseTurnContent(content)?.turnId : undefined;
    if (turnId && !pages.has(turnId)) pages.set(turnId, Math.ceil(at / 2));
  });
  return pages;
};

/** The names the cast had while a stored turn played. One per mounted game. */
export interface PastNames {
  /** Every name the cast had at the turn's send and at its end. */
  namesAt(play: PlayContext, state: PlayState, turnId: string): readonly string[];
  /** Finds the name in `cast` of whoever a turn stored under a name; undefined when that turn's snapshots do not tell. */
  finder(play: PlayContext, state: PlayState, cast: readonly Row[]): (name: string, turnId: string) => string | undefined;
}

/**
 * Reads past names from the page snapshots. A pin or an Option can rename a character later, and the turn's message
 * keeps the name from its own time.
 */
export const createPastNames = (): PastNames => {
  let cache = new WeakMap<object, readonly Row[]>();
  let readUnder: readonly unknown[] = [];
  const pages = new WeakMap<readonly ChatMessage[], ReadonlyMap<string, number>>();

  const pageOf = (history: readonly ChatMessage[], turnId: string): number | undefined => {
    let held = pages.get(history);
    if (!held) pages.set(history, held = pagesOf(history));
    return held.get(turnId);
  };
  const rowsIn = (play: PlayContext, state: PlayState, snapshot: GameState, key: object): readonly Row[] => {
    const under = namingInputs(play.read(), state);
    if (under.some((input, i) => !Object.is(input, readUnder[i]))) {
      cache = new WeakMap();
      readUnder = under;
    }
    const held = cache.get(key);
    if (held) return held;
    let rows: Row[] = [];
    try {
      // No Running Turn and no shared memo: a past state takes neither the turn's values nor a live entry's place.
      rows = playReadsFrom(stateAtSnapshot(state, snapshot, play), { read: play.read }, { runningTurn: { current: null } })
        .allEntities().map(({ id, name }) => ({ id, name }));
    } catch (error) {
      console.warn('A page snapshot gives no names', error);
    }
    cache.set(key, rows);
    return rows;
  };
  const sentRows = (play: PlayContext, state: PlayState, page: number, turnId: string): readonly Row[] => {
    const sent = stateAtSend(state, page);
    // Page one's send state is built anew on each read, so its record is the key.
    return sent ? rowsIn(play, state, sent, (page === 1 && !state.sentActions[turnId]?.after && state.openingRecord.before) || sent) : [];
  };
  const endRows = (play: PlayContext, state: PlayState, page: number): readonly Row[] => {
    const ended = state.gameStates[page - 1];
    return ended ? rowsIn(play, state, ended, ended) : [];
  };

  return {
    namesAt: (play, state, turnId) => {
      const page = pageOf(state.fullMessageHistory, turnId);
      return page === undefined ? [] : [...sentRows(play, state, page, turnId), ...endRows(play, state, page)].map(({ name }) => name);
    },
    finder: (play, state, cast) => {
      let renames: boolean | undefined;
      return (name, turnId) => {
        const page = pageOf(state.fullMessageHistory, turnId);
        // A turn still running has no end, and its message holds the names of the moment.
        if (page === undefined || !state.gameStates[page - 1]) return undefined;
        renames ??= canRename(play.read(), state);
        if (!renames) return undefined;
        // A landed turn stores the names it ended with; one its Scripts wrote earlier can hold a name from its send.
        const rows = [() => endRows(play, state, page), () => sentRows(play, state, page, turnId)];
        for (const read of rows) {
          const then = read();
          const holder = then.find((row) => nameKey(row.name) === nameKey(name)) ?? then.find((row) => sameCharacterName(row.name, name));
          if (!holder) continue;
          const now = nameAcross(then, cast, holder.name);
          // A spelling of a name nobody changed stays as stored.
          return now === holder.name ? name : now;
        }
        return undefined;
      };
    },
  };
};
