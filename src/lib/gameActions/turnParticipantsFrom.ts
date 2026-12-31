import { storedNameNow } from '@/lib/castNames';
import type { PlayState } from '@/lib/playReads';
import { mentionMeaning, savedIdsOf, storedMeaning, type LookupCast, type NameMeaning } from '@/lib/turnNameLookup';
import type { NameSource, TurnParticipants } from '@/lib/turnParticipants';
import type { ChatMessage, Entity } from '@/types';
import { heldCastFrom } from './heldCastFrom';
import type { PlayContext, PlayInputs } from './playContext';
import type { RunControl } from './runControl';

/** The Turn Participants of `state`'s history, named from `cast`. A turn that saved no ids goes by its page snapshots,
 *  and one that no snapshot covers by the renames of the turn running now. */
export const turnParticipantsFrom = (
  state: PlayState, play: PlayContext, run: Pick<RunControl, 'runningTurn'>, cast: readonly Entity[],
): TurnParticipants => {
  const past = play.past?.finder(play, state, cast);
  let read: { history: readonly ChatMessage[]; inputs: PlayInputs; held: LookupCast; meanings: Map<string, NameMeaning> } | null = null;

  /** What `name` means on a turn that saved ids; undefined on any other turn. */
  const meaning = (name: string, turnId: string | undefined, from?: NameSource): NameMeaning | undefined => {
    const history = state.fullMessageHistory;
    const saved = savedIdsOf(history);
    const ids = turnId === undefined ? undefined : saved.of(turnId);
    if (!ids) return undefined;
    const inputs = play.read();
    if (read?.history !== history || read.inputs !== inputs) {
      read = { history, inputs, held: heldCastFrom(state, play, run, cast), meanings: new Map() };
    }
    const key = JSON.stringify([from, turnId, name]);
    let found = read.meanings.get(key);
    if (!found) {
      found = from === 'mentions'
        ? mentionMeaning(name, ids, read.held, saved.given)
        // A stored name with no id is new, so the old names of the cast do not take it.
        : storedMeaning(name, ids, read.held, saved.given, from === 'scene');
      read.meanings.set(key, found);
    }
    return found;
  };

  return {
    nameNow: (name, turnId, from) => {
      const meant = meaning(name, turnId, from);
      if (meant) return typeof meant === 'object' ? meant.name ?? name : name;
      const found = turnId === undefined || from ? undefined : past?.(name, turnId);
      if (found !== undefined) return found;
      if (from) return name;
      // Read at each use, so a module kept from a call sees the turn running now.
      const names = run.runningTurn.current?.reads.names;
      return names ? storedNameNow({ ...names, current: { ...names.current, characters: cast } }, name, turnId) : name;
    },
    idOf: (name, turnId, from) => {
      const meant = meaning(name, turnId, from);
      return typeof meant === 'object' ? meant.id : undefined;
    },
    isNew: (name, turnId, from) => (meaning(name, turnId, from) ?? 'new') === 'new',
    isDeleted: (name, turnId, from) => meaning(name, turnId, from) === 'deleted',
    namesAt: (turnId) => (savedIdsOf(state.fullMessageHistory).of(turnId) ? [] : play.past?.namesAt(play, state, turnId) ?? []),
  };
};
