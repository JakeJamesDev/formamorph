/** The character ids a stored turn keeps beside its names, and what a write of a name does to them. */
import { nameKey } from './nameKey';
import type { TurnTextEdits } from './turnTextEdits';
import type { AITurnResult, CharacterIds, Entity } from '@/types';

export type Named = Pick<Entity, 'id' | 'name'>;

/** The id `ids` holds for `name`, ignoring case; undefined when it does not hold the name. */
export function idUnder(ids: CharacterIds, name: string): string | null | undefined {
  if (Object.hasOwn(ids, name)) return ids[name];
  const held = Object.keys(ids).find((key) => nameKey(key) === nameKey(name));
  return held === undefined ? undefined : ids[held];
}

const NUMBERED = /^(.+) \(\d+\)$/;

/** Whether a write added the number of `name`, because the turn holds the same name for another character. */
export const isNumberedName = (ids: CharacterIds, name: string): boolean => {
  const bare = NUMBERED.exec(name)?.[1];
  return bare !== undefined && idUnder(ids, bare) !== undefined;
};

/** The name the story uses for the character a turn has under `name`, which is `current` now: `name` without an added number. */
export const spokenName = (name: string, current: string): string => (name === current ? name : NUMBERED.exec(name)?.[1] ?? name);

/** `name`, or `name` with the first number that `id` can have where `idAt` gives it to another character. */
function freeName(name: string, id: string, idAt: (name: string) => string | null | undefined): string {
  const taken = (at: string) => {
    const holder = idAt(at);
    return typeof holder === 'string' && holder !== id;
  };
  let free = name;
  for (let n = 2; taken(free); n++) free = `${name} (${n})`;
  return free;
}

/** The name a write to a turn uses for the character `id`: the one the turn has for it, else its current name. */
export function nameOnTurn(ids: CharacterIds, id: string, current: string): string {
  const own = Object.keys(ids).filter((name) => ids[name] === id);
  return own.find((name) => nameKey(name) === nameKey(current)) ?? own[0] ?? freeName(current, id, (name) => idUnder(ids, name));
}

/** The name a write to a turn stores the character `id` under, and the turn's ids with it. */
export function withNameOf(ids: CharacterIds, id: string, current: string): { name: string; ids: CharacterIds } {
  const name = nameOnTurn(ids, id, current);
  return { name, ids: { ...ids, [name]: id } };
}

/** Finds the one character of `cast` with a name, ignoring case. A name that two of them have finds nobody. */
export function onlyHolderIn(cast: readonly Named[]): (name: string) => string | undefined {
  const holders = new Map<string, string | null>();
  for (const { id, name } of cast) {
    const key = nameKey(name);
    holders.set(key, holders.has(key) && holders.get(key) !== id ? null : id);
  }
  return (name) => holders.get(nameKey(name)) ?? undefined;
}

/** `ids` with an id for each of `names` that it does not hold and that exactly one character of `cast` has now. */
export function withIdsFor(ids: CharacterIds, names: readonly string[], cast: readonly Named[]): CharacterIds {
  const holderOf = onlyHolderIn(cast);
  let next = ids;
  for (const name of names) {
    const holder = idUnder(next, name) === undefined ? holderOf(name) : undefined;
    if (holder !== undefined) next = { ...next, [name]: holder };
  }
  return next;
}

/** `names`, which are current ones, as a turn with `ids` stores them, and its ids with theirs. */
export function storedUnder(
  ids: CharacterIds, names: readonly string[], holderOf: (name: string) => string | undefined,
): { names: string[]; ids: CharacterIds } {
  let next = ids;
  const stored = names.map((name) => {
    const id = holderOf(name);
    if (id === undefined) return name;
    const under = withNameOf(next, id, name);
    next = under.ids;
    return under.name;
  });
  return { names: [...new Set(stored)], ids: next };
}

/** The new name of each name in `ids` whose character `cast` has under another name. */
export function movedNames(ids: CharacterIds, cast: readonly Named[]): ReadonlyMap<string, string> {
  const nameOf = new Map(cast.map(({ id, name }) => [id, name]));
  const placed = new Map<string, string | null>();
  const moving: { name: string; id: string; now: string }[] = [];
  for (const [name, id] of Object.entries(ids)) {
    const now = id === null ? undefined : nameOf.get(id);
    if (id === null || now === undefined || nameKey(now) === nameKey(name)) placed.set(nameKey(name), id);
    else moving.push({ name, id, now });
  }
  const moves = new Map<string, string>();
  for (const { name, id, now } of moving) {
    const free = freeName(now, id, (at) => placed.get(nameKey(at)));
    placed.set(nameKey(free), id);
    if (free !== name) moves.set(name, free);
  }
  return moves;
}

/** The name `moves` gives `name`, ignoring case; `name` where it moves nothing. */
export const movedName = (moves: ReadonlyMap<string, string>, name: string): string =>
  moves.get(name) ?? [...moves].find(([from]) => nameKey(from) === nameKey(name))?.[1] ?? name;

/** `record` under the names `moves` gives. Two entries that meet under one name become one through `join`. */
function rekeyed<T>(record: Readonly<Record<string, T>>, moves: ReadonlyMap<string, string>, join: (a: T, b: T) => T): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, value] of Object.entries(record)) {
    const key = movedName(moves, name);
    out[key] = Object.hasOwn(out, key) ? join(out[key], value) : value;
  }
  return out;
}

/** The fields of `turn` that hold names, under the names `moves` gives. */
export const underMovedNames = (
  { entities, diaries, codeDiaries, characterIds }: AITurnResult, moves: ReadonlyMap<string, string>,
): Pick<AITurnResult, 'entities' | 'diaries' | 'codeDiaries' | 'characterIds'> => ({
  ...(entities && { entities: [...new Set(entities.map((name) => movedName(moves, name)))] }),
  ...(diaries && { diaries: rekeyed(diaries, moves, (a, b) => [a, b].filter(Boolean).join(' ')) }),
  ...(codeDiaries && { codeDiaries: rekeyed(codeDiaries, moves, (a, b) => [...a, ...b]) }),
  ...(characterIds && { characterIds: rekeyed(characterIds, moves, (a, b) => a ?? b) }),
});

/** The player's diary edits on `turnId` under the names `moves` gives. */
export function editsUnderMovedNames(layer: TurnTextEdits, turnId: string, moves: ReadonlyMap<string, string>): TurnTextEdits {
  const record = layer[turnId];
  if (!record?.diaries || !Object.keys(record.diaries).some((name) => movedName(moves, name) !== name)) return layer;
  return { ...layer, [turnId]: { ...record, diaries: rekeyed(record.diaries, moves, (a) => a) } };
}
