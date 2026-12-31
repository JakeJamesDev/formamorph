/**
 * Which character a name on a stored turn means. The saved ids answer first; a name with no character in the cast goes
 * through one lookup, from the names of now to the names of before.
 */
import { idUnder, isNumberedName, type Named } from './characterIds';
import { isEverydayName, sameCharacterName } from './entityMatch';
import { nameKey } from './nameKey';
import { parseTurnContent } from './turnDigest';
import type { CharacterIds, ChatMessage } from '@/types';

/** The characters a name can mean. */
export interface LookupCast {
  /** Each one whose name is known, in cast order. */
  named: readonly Named[];
  /** Whether the playthrough holds the character, its name known or not. */
  isHeld: (id: string) => boolean;
}

/** The saved ids of a history. */
export interface SavedIds {
  /** The ids of one turn; undefined when it saved none. */
  of: (turnId: string) => CharacterIds | undefined;
  /** Each name a turn gave a character, the latest turn first. */
  given: readonly Named[];
}

/** A character by its id, with its name where that is known. `deleted` was a character's, `nobody` was no character's when
 *  its save first loaded, and `new` has no character yet. */
export type NameMeaning = { id: string; name?: string } | 'deleted' | 'nobody' | 'new';

const read = new WeakMap<readonly ChatMessage[], SavedIds>();

/** The saved ids of `history`, read once for each history. */
export function savedIdsOf(history: readonly ChatMessage[]): SavedIds {
  const held = read.get(history);
  if (held) return held;
  const turns = new Map<string, CharacterIds>();
  const given = new Map<string, Named>();
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role !== 'assistant') continue;
    const turn = parseTurnContent(history[i].content);
    if (!turn?.turnId || !turn.characterIds) continue;
    const ids = turn.characterIds;
    turns.set(turn.turnId, ids);
    for (const [name, id] of Object.entries(ids)) {
      if (id === null || isNumberedName(ids, name)) continue;
      const key = `${id}|${nameKey(name)}`;
      if (!given.has(key)) given.set(key, { id, name });
    }
  }
  const saved: SavedIds = { of: (turnId) => turns.get(turnId), given: [...given.values()] };
  read.set(history, saved);
  return saved;
}

const exactIn = (rows: readonly Named[], name: string) => rows.find((row) => nameKey(row.name) === nameKey(name));

/** Finds `name` among names of before: the same one, else a looser match. A name of everyday words matches as a whole only. */
const formerIn = (rows: readonly Named[], name: string) =>
  exactIn(rows, name) ?? rows.find((row) => !isEverydayName(row.name) && sameCharacterName(row.name, name));

/**
 * The character `name` means. `id` is the one its turn saved: null for nobody, undefined for none. `formerNames` false
 * leaves out the names that characters in the cast had before.
 */
export function meaningOf(
  name: string, id: string | null | undefined, { named, isHeld }: LookupCast, given: readonly Named[], formerNames = true,
): NameMeaning {
  const character = (held: string): NameMeaning => ({ id: held, name: named.find((row) => row.id === held)?.name });
  if (typeof id === 'string' && isHeld(id)) return character(id);
  const deleted = typeof id === 'string';
  const now = exactIn(named, name) ?? (deleted ? undefined : named.find((row) => sameCharacterName(row.name, name)));
  if (now) return now;
  if (deleted) return 'deleted';
  const before = formerNames ? formerIn(given.filter((row) => isHeld(row.id)), name) : undefined;
  if (before) return character(before.id);
  if (formerIn(given.filter((row) => !isHeld(row.id)), name)) return 'deleted';
  return id === null ? 'nobody' : 'new';
}

/** The meaning of a name that a turn with `ids` stored. */
export const storedMeaning = (
  name: string, ids: CharacterIds, cast: LookupCast, given: readonly Named[], formerNames: boolean,
): NameMeaning => {
  const id = idUnder(ids, name);
  return meaningOf(name, id, cast, given, formerNames || id !== undefined);
};

/** The meaning of a name that Character Mentions adds to a turn with `ids`: a current name, or a spelling from the prose. */
export const mentionMeaning = (name: string, ids: CharacterIds, cast: LookupCast, given: readonly Named[]): NameMeaning =>
  exactIn(cast.named, name) ?? storedMeaning(name, ids, cast, given, true);
