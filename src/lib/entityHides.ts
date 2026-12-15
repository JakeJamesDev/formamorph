import type { Entity, EntityHides, GameState } from '@/types';
import { findEntityMatches, resolveEntityByName } from '@/lib/entityMatch';
import type { StrangerLabels } from '@/lib/locationContext';
import type { PositionBook } from '@/lib/positionEngine';
import type { PositionWorld } from '@/lib/positionPlay';

/**
 * Hides: the entities the player treats as Away, each at one place. A book keeps every true place beside its Hides.
 * The mask is in Entity Places, where Position is answered.
 */

/** A player's action is lowercase as often as not. */
const ACTION_MATCH = { requireCapital: false };

/** Nobody hidden. */
export const NO_HIDES: Readonly<EntityHides> = {};

/** `hides` with `entityId` hidden at `place`, or shown for null. */
export function withHide(hides: Readonly<EntityHides>, entityId: string, place: string | null): EntityHides {
  const { [entityId]: _was, ...rest } = hides;
  return place === null ? rest : { ...rest, [entityId]: place };
}

/** `hides` with every one of `entityIds` shown. */
export function withShown(hides: Readonly<EntityHides>, entityIds: readonly string[]): Readonly<EntityHides> {
  return entityIds.reduce((next, id) => withHide(next, id, null), hides);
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

/** The entities hidden at `place` that `action` names: the player naming one ends its Hide. `labels` holds what each
 *  unmet stranger's row shows, which may be a story alias the matcher does not know. */
export function namedHidden(
  action: string, hides: Readonly<EntityHides>, place: string, entities: readonly Entity[], labels: StrangerLabels,
): string[] {
  const hidden = entities.filter((e) => hides[e.id] === place);
  if (!hidden.length) return [];
  // The label stands in as a Stranger Name, so it matches as one does.
  const labeled = hidden.flatMap((e) => (labels[e.id] ? [{ ...e, strangerName: labels[e.id] }] : []));
  const named = new Set([...findEntityMatches(action, hidden, ACTION_MATCH), ...findEntityMatches(action, labeled, ACTION_MATCH)]
    .map((match) => match.entityId));
  return hidden.flatMap((e) => (named.has(e.id) ? [e.id] : []));
}

/** Whether a participant name is one of the entities in `hiddenIds`, which narration naming does not bring into a
 *  turn. */
export function hiddenNameCheck(
  hiddenIds: readonly string[] | undefined, entities: readonly Pick<Entity, 'id' | 'name'>[],
): (name: string) => boolean {
  if (!hiddenIds?.length) return () => false;
  const ids = new Set(hiddenIds);
  return (name) => ids.has(resolveEntityByName(name, entities)?.id ?? '');
}

type HideState = Pick<GameState, 'locationId' | 'entityHides'>;

/** The Hides after an undo from `live` back to `restored`, whose cast stands as `book` (D7): the live ones when the
 *  player stays where they are, else the ones from before the undone travel. */
export function hidesAfterUndo(live: HideState, restored: HideState, book: PositionBook, world: PositionWorld): Readonly<EntityHides> {
  const { entityHides } = live.locationId === restored.locationId ? live : restored;
  return withoutEndedHides({ ...book, hides: entityHides ?? NO_HIDES }, world).hides;
}
