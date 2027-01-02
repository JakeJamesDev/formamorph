import { movedPositions, runtimePositions, withRuntimePositions, type FollowerState } from '@/lib/entityFollowing';
import { followerIds, placeAll, type PositionWorld } from '@/lib/positionPlay';
import type { SliceAccess } from '@/lib/sliceStore';
import type { PlaythroughState, PlaythroughStore } from '@/lib/playthroughState';
import type { DiscoveredEntity, EntityPositions } from '@/types';

/** The follower book's slices, on the store or a draft. */
type Book = SliceAccess<PlaythroughState>;

/** Every runtime character id seen this session, the discovered cast included. */
const runtimeIdsOf = (at: Book): ReadonlySet<string> =>
  new Set([...at.get('runtimeCharacterIds'), ...at.get('discoveredEntities').map((d) => d.entity.id)]);

/** Adds `ids` to the runtime character ids. */
const addRuntimeIds = (at: Book, ids: readonly string[]) => {
  if (!ids.length) return;
  at.set('runtimeCharacterIds', (known) => {
    const fresh = ids.filter((id) => !known.includes(id));
    return fresh.length ? [...known, ...fresh] : known;
  });
};

/**
 * Keeps every discovered id in the runtime character ids, so a character the player deleted still counts as one.
 * Returns the unsubscribe.
 */
export function trackRuntimeIds(store: PlaythroughStore): () => void {
  const track = () => addRuntimeIds(store, store.get('discoveredEntities').map((d) => d.entity.id));
  track();
  return store.subscribe(track);
}

/** The followers as the latest write left them. */
export const currentFollowers = (at: Book): string[] => followerIds(at.get('uniqueStates'));

/** Where every Unique entity and Generic Entity Instance stands and its engine state, as the latest write left them. */
export const currentBook = (at: Pick<Book, 'get'>): FollowerState => ({
  positions: { ...runtimePositions(at.get('discoveredEntities')), ...at.get('entityPositions') },
  uniques: at.get('uniqueStates'),
  generics: at.get('genericStates'),
  hides: at.get('entityHides'),
});

/** Writes `moved` over the live positions: a runtime character's onto its anchor, `added` ones included. */
export function placeMoved(at: Book, moved: Readonly<EntityPositions>, added: readonly DiscoveredEntity[] = []): void {
  addRuntimeIds(at, added.map((d) => d.entity.id));
  const runtimeIds = runtimeIdsOf(at);
  const world = Object.fromEntries(Object.entries(moved).filter(([id]) => !runtimeIds.has(id)));
  if (Object.keys(world).length) at.set('entityPositions', (positions) => ({ ...positions, ...world }));
  if (added.length || Object.keys(world).length < Object.keys(moved).length) {
    at.set('discoveredEntities', (prev) => {
      const fresh = added.filter((d) => !prev.some((known) => known.entity.id === d.entity.id));
      return withRuntimePositions(fresh.length ? [...prev, ...fresh] : prev, moved);
    });
  }
}

/** Puts a book in place: its engine state, and the positions that differ from the live ones. */
export function applyFollowerState(at: Book, state: FollowerState): void {
  const live = currentBook(at);
  at.set('uniqueStates', state.uniques);
  if (state.generics !== live.generics) at.set('genericStates', state.generics);
  if (state.hides !== live.hides) at.set('entityHides', state.hides);
  const moved = movedPositions(state.positions, live.positions);
  const runtimeIds = runtimeIdsOf(at);
  const gone = Object.keys(live.positions).filter((id) => !(id in state.positions) && !runtimeIds.has(id));
  if (gone.length) at.set('entityPositions', (positions) => Object.fromEntries(Object.entries(positions).filter(([id]) => !gone.includes(id))));
  if (Object.keys(moved).length) placeMoved(at, moved);
}

/** Every Unique entity placed by the engine for `world`: the clock moved or the player did. */
export const placeCast = (at: Book, world: PositionWorld): void => applyFollowerState(at, placeAll(currentBook(at), world));
