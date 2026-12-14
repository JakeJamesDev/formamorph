import type { EntityHides, GameState } from '@/types';
import type { PositionBook } from '@/lib/positionEngine';
import type { PositionWorld } from '@/lib/positionPlay';

/**
 * Hides: the entities the player treats as Away, each at one place. A book keeps every true place beside its Hides.
 * The mask is in Entity Places, where Position is answered.
 */

/** Nobody hidden. */
export const NO_HIDES: Readonly<EntityHides> = {};

/** `hides` with `entityId` hidden at `place`, or shown for null. */
export function withHide(hides: Readonly<EntityHides>, entityId: string, place: string | null): EntityHides {
  const { [entityId]: _was, ...rest } = hides;
  return place === null ? rest : { ...rest, [entityId]: place };
}

/** `state` holding `hides`, with no field when nobody is hidden. */
export function withStateHides(state: GameState, hides: Readonly<EntityHides>): GameState {
  const { entityHides: _was, ...rest } = state;
  return Object.keys(hides).length ? { ...rest, entityHides: hides } : rest;
}

/** Whether a body of `id` stands at `place`. An entity outside the engine, one with no kind, never leaves its place. */
function standsAt({ positions, generics }: PositionBook, world: PositionWorld, id: string, place: string): boolean {
  if (world.uniques.has(id)) return positions[id] === place;
  if (world.generics.has(id)) return Object.values(generics[id] ?? {}).some((instance) => instance.position === place);
  return true;
}

/** `book` without the Hides that ended: the player stands elsewhere, or no body of the entity is left there. The
 *  same book when none ended. */
export function withoutEndedHides(book: PositionBook, world: PositionWorld): PositionBook {
  const kept = Object.entries(book.hides).filter(([id, place]) => place === world.scene.playerAt && standsAt(book, world, id, place));
  return kept.length === Object.keys(book.hides).length ? book : { ...book, hides: Object.fromEntries(kept) };
}

type HideState = Pick<GameState, 'locationId' | 'entityHides'>;

/** The Hides after an undo from `live` back to `restored`, whose cast stands as `book` (D7): the live ones when the
 *  player stays where they are, else the ones from before the undone travel. */
export function hidesAfterUndo(live: HideState, restored: HideState, book: PositionBook, world: PositionWorld): Readonly<EntityHides> {
  const { entityHides } = live.locationId === restored.locationId ? live : restored;
  return withoutEndedHides({ ...book, hides: entityHides ?? NO_HIDES }, world).hides;
}
