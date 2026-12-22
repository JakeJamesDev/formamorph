// Each entity's owned traits in play, as the save stores them.

import type { GameState, OwnedTraitState, OwnedTraitStates, PersonaRef, Trait } from '@/types';
import { withGrantsOf, withoutGrants } from './grantRows';
import { withoutTraitCopies } from './traitCopies';
import type { OwnerId } from './scope';

/** The state a new game starts with: each entity's picks chosen, none switched off. */
export const ownedTraitStatesFrom = (picks: Readonly<Record<string, readonly string[]>>): OwnedTraitStates =>
  Object.fromEntries(Object.entries(picks).filter(([, ids]) => ids.length).map(([id, ids]) => [id, { chosen: [...ids] }]));

/** An owner's effective tree, as the owner resolver gives it. */
type OwnerTree = { id: string; traits: readonly Trait[] };

/** The ids whose applied rows an owner keeps: its picks and its grants. */
const heldTraitIds = (state: OwnedTraitState): Set<string> => new Set([...state.chosen, ...state.granted ?? []]);

/** One owner's state with a record for each held trait its tree has, and none for an id it no longer holds. The
 *  same object when nothing changes. */
function recordedState(state: OwnedTraitState, tree: OwnerTree | undefined): OwnedTraitState {
  const held = heldTraitIds(state);
  const was = state.modifiers ?? {};
  const kept = Object.entries(was).filter(([id]) => held.has(id));
  const captured = [...held].flatMap((id) => {
    if (was[id]) return [];
    const trait = tree?.traits.find((t) => t.id === id);
    return trait ? [[id, withoutGrants(trait.modifiers)] as const] : [];
  });
  if (!captured.length && kept.length === Object.keys(was).length) return state;
  const { modifiers: _was, ...rest } = state;
  const modifiers = Object.fromEntries([...kept, ...captured]);
  return Object.keys(modifiers).length ? { ...rest, modifiers } : rest;
}

/**
 * Each owner's state with the rows its held traits applied: a held trait with no record takes its tree's rows now,
 * and a trait neither picked nor granted loses its record. `trees` holds every owner, present or not. The same
 * object when nothing changes.
 */
export function recordOwnedModifiers<S extends OwnedTraitStates | undefined>(states: S, trees: readonly OwnerTree[]): S {
  if (!states) return states;
  const byId = new Map(trees.map((tree) => [tree.id, tree]));
  let changed = false;
  const next = Object.fromEntries(Object.entries(states).map(([id, state]) => {
    const recorded = recordedState(state, byId.get(id));
    changed ||= recorded !== state;
    return [id, recorded];
  }));
  // `next` holds every owner of `states`, so it fits S.
  return changed ? next as S : states;
}

/** Owned trait state with each held trait's applied rows recorded; the same object when nothing changes. */
export type RecordOwned = <S extends OwnedTraitStates | undefined>(owned: S) => S;

/** `state` with its owned trait state run through `record`; the same object when nothing changes. */
export const withOwnedRecorded = <T extends { ownedTraits?: OwnedTraitStates }>(state: T, record: RecordOwned): T => {
  const ownedTraits = record(state.ownedTraits);
  return ownedTraits === state.ownedTraits ? state : { ...state, ownedTraits };
};

/** Owner trees with each held trait's rows read from its record, as the save applied them, and its Grant Skill rows
 *  from the tree; a trait with no record keeps its tree's. The same list when no record applies. */
export function withRecordedModifiers<O extends OwnerTree>(trees: readonly O[], states: OwnedTraitStates | undefined): readonly O[] {
  if (!states) return trees;
  let changed = false;
  const next = trees.map((tree) => {
    const state = states[tree.id];
    const records = state?.modifiers;
    if (!state || !records) return tree;
    const held = heldTraitIds(state);
    let swapped = false;
    const traits = tree.traits.map((trait) => {
      const rows = held.has(trait.id) ? records[trait.id] : undefined;
      if (!rows || rows === trait.modifiers) return trait;
      swapped = true;
      return { ...trait, modifiers: withGrantsOf(rows, trait.modifiers) };
    });
    if (!swapped) return tree;
    changed = true;
    return { ...tree, traits };
  });
  return changed ? next : trees;
}

/** A play world whose owners read `states`' records, for a reader of a state other than the one it was built for. */
export const worldWithRecords = <W extends { owners?: readonly OwnerTree[] }>(world: W, states: OwnedTraitStates | undefined): W => {
  if (!world.owners) return world;
  const owners = withRecordedModifiers(world.owners, states);
  // `owners` holds `world.owners`' items with only their traits swapped, so it still fits W.
  return owners === world.owners ? world : { ...world, owners } as W;
};

/** The entities a loaded playthrough holds: the world's, the discovered cast, and each library persona it has
 *  played, the current one included. */
export function heldEntityIds(worldEntityIds: Iterable<string>, state: GameState, persona: PersonaRef | undefined): Set<string> {
  const held = new Set(worldEntityIds);
  for (const d of state.discoveredEntities ?? []) held.add(d.entity.id);
  for (const id of state.playedLibraryPersonaIds ?? []) held.add(id);
  if (persona?.source === 'library') held.add(persona.entityId);
  return held;
}

/** `recorded` with each library persona among `refs` added; the same list when none is new. */
export function withPlayedLibraryPersonas(recorded: readonly string[], ...refs: readonly (PersonaRef | undefined)[]): readonly string[] {
  const fresh = [...new Set(refs.flatMap((ref) => (ref?.source === 'library' ? [ref.entityId] : [])))]
    .filter((id) => !recorded.includes(id));
  return fresh.length ? [...recorded, ...fresh] : recorded;
}

const keep = <T>(map: Readonly<Record<string, T>> | undefined, held: (id: string) => boolean) =>
  map && Object.fromEntries(Object.entries(map).filter(([id]) => held(id)));

/** The key a scope's trait keeps its stat record under. A global trait keeps the bare trait id, as saves
 *  have always held it; an entity's trait keys by `<entity id>/<trait id>`. */
export const recordKey = (ownerId: OwnerId, traitId: string): string =>
  (ownerId === null ? traitId : `${ownerId}/${traitId}`);

/** A record key read back as its owner and the rest; a bare trait id has no owner. */
export const splitRecordKey = (key: string): [owner: string | null, rest: string] => {
  const slash = key.indexOf('/');
  return slash < 0 ? [null, key] : [key.slice(0, slash), key.slice(slash + 1)];
};

const OWN_STATS_SUFFIX = '/stats';
/** The key an entity's trait keeps the record of what it moved on that entity's own stats. */
export const ownStatsRecordKey = (ownerId: string, traitId: string): string => `${ownerId}/${traitId}${OWN_STATS_SUFFIX}`;

/** The trait a record key belongs to, whichever of its owner's two records the key names. */
export const recordKeyTrait = (key: string): [owner: string | null, traitId: string] => {
  const [owner, rest] = splitRecordKey(key);
  return [owner, owner !== null && rest.endsWith(OWN_STATS_SUFFIX) ? rest.slice(0, -OWN_STATS_SUFFIX.length) : rest];
};

/** The state without the owned trait state, cascade-off lists, trait copies and stat values of entities it no
 *  longer holds. The global parts stay. */
export function withHeldOwners(state: GameState, held: ReadonlySet<string>): GameState {
  const { cascadeOffTraitIds: cascade, modifiers } = state;
  if (!state.ownedTraits && !cascade && !modifiers && !state.entityStats) return state;
  const isHeld = (id: string) => held.has(id);
  /** The saved map with only the held owners, and no owners part once none is left. */
  const heldOnly = <M extends { owners?: Record<string, unknown> }>(map: M | undefined): M | undefined => {
    if (!map?.owners) return map;
    const { owners, ...rest } = map;
    const kept = keep(owners, isHeld);
    const next = kept && Object.keys(kept).length ? { ...rest, owners: kept } : rest;
    // `next` is `map` minus or with a pruned `owners`, so it still fits M.
    return Object.keys(next).length ? next as M : undefined;
  };
  return {
    ...state,
    ownedTraits: keep(state.ownedTraits, isHeld),
    entityStats: keep(state.entityStats, isHeld),
    cascadeOffTraitIds: heldOnly(cascade),
    modifiers: withoutTraitCopies(modifiers, ({ ownerId }) => ownerId !== null && !isHeld(ownerId)),
  };
}
