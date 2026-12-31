/** The names characters had before, and the deleted ones, as a new reply can still use them. A name that means a
 *  character now is neither. */
import { collectCandidateEvidence } from './characterCandidates';
import type { Named } from './characterIds';
import { isEverydayName, matchNames, sameCharacterName } from './entityMatch';
import { nameKey } from './nameKey';
import { formerIn, type LookupCast } from './turnNameLookup';
import { escapeRegExp } from './utils';
import type { Entity } from '@/types';

export interface OldNames {
  /** Whether a character the playthrough holds had `name`. */
  holds: (name: string) => boolean;
  /** Whether `name` is a deleted character's: the author deleted it, or the player did. */
  isDeleted: (name: string) => boolean;
  /** Either of the two: a `discover` of `name` adds nobody. */
  isTaken: (name: string) => boolean;
  /** The current name of the character of the reading that had `name`; `name` when none did. */
  nameNow: (name: string) => string;
  /** The reading's characters under their old names, as `text` can bear them out. */
  rowsIn: (text: string) => Entity[];
}

/** Whether `text` has `name` other than as a part of a longer name. */
function isWholeIn(text: string, name: string): boolean {
  const word = new RegExp(`(?:^|\\s)${escapeRegExp(nameKey(name))}(?:\\s|$)`);
  const longer = [...collectCandidateEvidence(text).keys()].filter((run) => nameKey(run) !== nameKey(name) && word.test(nameKey(run)));
  const rest = longer.reduce((left, run) => left.replace(new RegExp(run.split(' ').map(escapeRegExp).join('\\s+'), 'g'), ' '), text);
  return matchNames(rest, [name], { partial: false }).length > 0;
}

/** `rows` as `text` can bear them out: a former name of everyday words counts only where it is the whole name. */
export const formerRowsIn = (text: string, rows: readonly Entity[]): Entity[] =>
  rows.filter((row) => !isEverydayName(row.name) || isWholeIn(text, row.name));

/**
 * `given` is each name the turns gave a character, the latest turn first. `cast` is every character the playthrough
 * holds, `characters` those the reply is read over, and `suppressed` the names the player deleted.
 */
export function oldNamesOf(
  given: readonly Named[], { named: held, isHeld }: LookupCast, characters: readonly Entity[], suppressed: readonly string[] = [],
): OldNames {
  const now = new Set(held.map(({ name }) => nameKey(name)));
  const meansNow = (name: string) => now.has(nameKey(name)) || held.some((row) => sameCharacterName(row.name, name));
  const before = given.filter(({ id, name }) => isHeld(id) && !meansNow(name));
  const gone = [...given.filter(({ id }) => !isHeld(id)), ...suppressed.map((name) => ({ id: '', name }))];
  const byId = new Map(characters.map((entity) => [entity.id, entity]));
  const readable = before.filter(({ id }, at) => byId.has(id) && before.findIndex((row) => nameKey(row.name) === nameKey(before[at].name)) === at);
  const rows = readable.map(({ id, name }): Entity => ({ ...byId.get(id)!, name, aliases: [], strangerName: undefined }));

  const holds = (name: string) => !meansNow(name) && formerIn(before, name) !== undefined;
  const isDeleted = (name: string) => !meansNow(name) && formerIn(before, name) === undefined && formerIn(gone, name) !== undefined;

  return {
    holds,
    isDeleted,
    isTaken: (name) => holds(name) || isDeleted(name),
    nameNow: (name) => {
      const found = meansNow(name) ? undefined : formerIn(readable, name);
      return found ? byId.get(found.id)!.name : name;
    },
    rowsIn: (text) => formerRowsIn(text, rows),
  };
}
