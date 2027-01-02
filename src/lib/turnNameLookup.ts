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
    if (!turn?.characterIds) continue;
    const ids = turn.characterIds;
    // A turn from before turn ids gives its names all the same.
    if (turn.turnId) turns.set(turn.turnId, ids);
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
export const formerIn = (rows: readonly Named[], name: string) =>
  exactIn(rows, name) ?? rows.find((row) => !isEverydayName(row.name) && sameCharacterName(row.name, name));

/** The character `name` means. `id` is the one its turn saved: null for nobody, undefined for none. */
export function meaningOf(
  name: string, id: string | null | undefined, { named, isHeld }: LookupCast, given: readonly Named[],
): NameMeaning {
  const character = (held: string): NameMeaning => ({ id: held, name: named.find((row) => row.id === held)?.name });
  if (typeof id === 'string' && isHeld(id)) return character(id);
  const deleted = typeof id === 'string';
  const now = exactIn(named, name) ?? (deleted ? undefined : named.find((row) => sameCharacterName(row.name, name)));
  if (now) return now;
  if (deleted) return 'deleted';
  const before = formerIn(given.filter((row) => isHeld(row.id)), name);
  if (before) return character(before.id);
  if (formerIn(given.filter((row) => !isHeld(row.id)), name)) return 'deleted';
  return id === null ? 'nobody' : 'new';
}

/** The meaning of a name that a turn with `ids` stored. */
export const storedMeaning = (name: string, ids: CharacterIds, cast: LookupCast, given: readonly Named[]): NameMeaning =>
  meaningOf(name, idUnder(ids, name), cast, given);

/** The meaning of a name that Character Mentions adds to a turn with `ids`: a current name, or a spelling from the prose. */
export const mentionMeaning = (name: string, ids: CharacterIds, cast: LookupCast, given: readonly Named[]): NameMeaning =>
  exactIn(cast.named, name) ?? storedMeaning(name, ids, cast, given);

/** What the load fill looks a name up in. */
export interface FillLookup extends LookupCast {
  given: readonly Named[];
  /** The names the cast had at the turn's end, then at its send. */
  castThen: readonly (readonly Named[])[];
  /** Whether a later turn introduced the character. */
  isLater: (id: string) => boolean;
}

/** The rows of the first list that has `name`, else those of the first list with a looser match. In lists of names of
 *  `before`, a name of everyday words matches as a whole only. */
function matchesIn(lists: readonly (readonly Named[])[], name: string, before: boolean): { rows: readonly Named[]; exact: boolean } {
  const first = (matches: (row: Named) => boolean) => lists.map((rows) => rows.filter(matches)).find((rows) => rows.length);
  const exact = first((row) => nameKey(row.name) === nameKey(name));
  const loose = () => first((row) => !(before && isEverydayName(row.name)) && sameCharacterName(row.name, name));
  return { rows: exact ?? loose() ?? [], exact: !!exact };
}

/** What the load fill saves for a name: an id, or null for a match that is not certain. `later` matches only characters
 *  that a later turn introduced, and `nobody` matches no character. */
export type FillAnswer = { id: string | null } | 'later' | 'nobody';

/** Finds `name` for the load fill: among the names of the turn's own time, then in the lookup's order. */
export function idToFill(name: string, { named, isHeld, given, castThen, isLater }: FillLookup): FillAnswer {
  const steps = [castThen, [named], [given.filter((row) => isHeld(row.id))], [given.filter((row) => !isHeld(row.id))]];
  for (const [step, lists] of steps.entries()) {
    const { rows, exact } = matchesIn(lists, name, step > 1);
    if (!rows.length) continue;
    const ids = [...new Set(rows.map((row) => row.id))];
    const here = ids.filter((id) => !isLater(id));
    if (!here.length) return 'later';
    // Of several characters that had the name before, the latest turn's one gets it.
    if (exact) return { id: ids.length === 1 || step > 1 ? here[0] : null };
    // The shorter name's words are all in the longer one, so either name tells whether they are everyday.
    return { id: ids.length === 1 && ![name, ...rows.map((row) => row.name)].some(isEverydayName) ? here[0] : null };
  }
  return 'nobody';
}
