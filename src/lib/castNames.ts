/**
 * The names a turn finds its characters and places by, while its Scripts rename them. A pin or an Option can change a
 * name after the send, and the history, the player's action and the reply can still use the earlier one.
 */
import { findEntityMatches, matchNamesLoose } from './entityMatch';
import { nameKey } from './nameKey';
import type { CandidateExclusions } from './characterCandidates';
import type { Entity, GameLocation } from '@/types';

/** The characters and places of one moment, their names resolved. */
export interface NamedCast {
  characters: readonly Entity[];
  places: readonly GameLocation[];
}

export interface CastNames {
  /** The turn that follows these names. Its own message holds the current names, and every earlier one the sent names. */
  turnId: string;
  sent: NamedCast;
  current: NamedCast;
  /** Each renamed row as it read before, less those whose name now belongs to another. */
  former: NamedCast;
  /** `former` with those rows too. */
  allFormer: NamedCast;
}

type WorldExclusions = Required<Pick<CandidateExclusions, 'characters' | 'terms'>> & Pick<CandidateExclusions, 'former'>;
type Named = Pick<Entity, 'id' | 'name'>;

export const NOBODY: NamedCast = { characters: [], places: [] };

export const castNamesAtSend = (turnId: string, sent: NamedCast): CastNames =>
  ({ turnId, sent, current: sent, former: NOBODY, allFormer: NOBODY });

const formsKey = ({ name, aliases, strangerName }: Pick<Entity, 'name' | 'aliases' | 'strangerName'>) =>
  JSON.stringify([name, aliases ?? [], strangerName ?? '']);

/** The rows of `from` that `to` holds under another name, alias or Stranger Name. */
const renamedRows = <T extends Named>(from: readonly T[], to: readonly T[]): T[] => {
  const now = new Map(to.map((row) => [row.id, row]));
  return from.filter((row) => {
    const next = now.get(row.id);
    return !!next && formsKey(next) !== formsKey(row);
  });
};

/** `rows` without those whose name another row of `current` holds. */
const untaken = <T extends Named>(rows: readonly T[], current: readonly T[]): T[] =>
  rows.filter((row) => !current.some((now) => now.id !== row.id && nameKey(now.name) === nameKey(row.name)));

/** `names` after a Script, with the cast now `next`; the same names when it renamed nobody and no place. */
export function followCast(names: CastNames, next: NamedCast): CastNames {
  const characters = renamedRows(names.current.characters, next.characters);
  const places = renamedRows(names.current.places, next.places);
  if (!characters.length && !places.length) return names;
  const allFormer = { characters: [...names.allFormer.characters, ...characters], places: [...names.allFormer.places, ...places] };
  return {
    ...names, current: next, allFormer,
    former: { characters: untaken(allFormer.characters, next.characters), places: untaken(allFormer.places, next.places) },
  };
}

const named = <T extends Named>(rows: readonly T[], name: string): T | undefined => rows.find((row) => nameKey(row.name) === nameKey(name));

/** The name in `to` of whoever holds `name` in `from`; `name` when nobody does, or when one of several holders keeps it. */
export function nameAcross(from: readonly Named[], to: readonly Named[], name: string): string {
  const holders = from.filter((row) => nameKey(row.name) === nameKey(name));
  const now = holders.flatMap(({ id }) => to.find((row) => row.id === id)?.name || []);
  return now.some((next) => nameKey(next) === nameKey(name)) ? name : now[0] ?? name;
}

/** The current name of the character `name` finds: the one who holds it, else the one who held it earlier in the turn. */
export const nameNow = ({ current, former }: CastNames, name: string): string =>
  (named(current.characters, name) ? name : nameAcross(former.characters, current.characters, name));

/** `name` and the names its character had earlier in the turn. */
export const formsOf = (name: string, characters: readonly Named[], former: readonly Named[] = []): string[] => {
  const id = named(characters, name)?.id;
  return [name, ...former.filter((row) => row.id === id).map((row) => row.name)];
};

/** The current name of the character the turn `turnId` of the history stored as `name`. */
export const storedNameNow = ({ turnId: own, sent, current }: CastNames, name: string, turnId: string | undefined): string =>
  (turnId === own ? name : nameAcross(sent.characters, current.characters, name));

/** The names the history can hold for the character now named `name`: that one, unless another held it at send, and its name at send. */
export function storedNamesOf({ sent, current }: CastNames, name: string): string[] {
  const id = named(current.characters, name)?.id;
  if (id === undefined) return [name];
  const holder = named(sent.characters, name);
  const atSend = sent.characters.find((row) => row.id === id)?.name;
  return [...new Set([...(holder && holder.id !== id ? [] : [name]), ...(atSend ? [atSend] : [])])];
}

/** Each renamed character's current name, by id. */
export const renamedCharacters = ({ allFormer, current }: CastNames): Record<string, string> => {
  const ids = new Set(allFormer.characters.map((row) => row.id));
  return Object.fromEntries(current.characters.flatMap((row) => (ids.has(row.id) ? [[row.id, row.name]] : [])));
};

/** The place an answer names: one in `places`, else the one that had the name earlier in the turn. */
export const placeNamed = (places: readonly GameLocation[], former: readonly GameLocation[], name: string): GameLocation | undefined => {
  const id = former.find((place) => place.name === name)?.id;
  return places.find((place) => place.name === name) ?? places.find((place) => place.id === id);
};

/**
 * The current names of the characters `text` names, by a name they have or one they had earlier in the turn. An earlier
 * name does not count where a current one covers it.
 */
export function castNamesIn(
  text: string, characters: readonly Entity[], former: readonly Entity[] = [], opts?: { requireCapital?: boolean; partial?: boolean },
): string[] {
  const matches = findEntityMatches(text, [...characters], opts);
  const names = new Set(matches.map((match) => match.name));
  if (!former.length) return [...names];
  const spans = matches.flatMap((match) => match.spans);
  for (const match of findEntityMatches(text, [...former], opts)) {
    if (match.spans.every((at) => spans.some((held) => held.start <= at.start && at.end <= held.end))) continue;
    const now = characters.find((row) => row.id === match.entityId);
    if (now) names.add(now.name);
  }
  return [...names];
}

/** The names of `candidates` that `text` bears out loosely, by a name they have or one they had earlier in the turn. */
export const looseNamesIn = (
  text: string, candidates: readonly string[], characters: readonly Entity[], former: readonly Entity[] = [],
): string[] => candidates.filter((name) => matchNamesLoose(text, formsOf(name, characters, former)).length > 0);

/** The exclusions after a rename, with the names from `before` it, so none of those is somebody new. */
export const joinExclusions = (now: WorldExclusions, before: WorldExclusions): WorldExclusions => ({
  characters: now.characters, terms: [...new Set([...now.terms, ...before.terms])],
  former: [...new Set([...before.former ?? [], ...before.characters])].filter((name) => !now.characters.includes(name)),
});
