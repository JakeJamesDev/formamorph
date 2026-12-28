/**
 * The review a world update opens before it replaces an installed copy.
 *
 * Updating a world in place fetches the author's new content and writes it over the copy the player has.
 * This module is what stands between those two things: it says which linked components the write would
 * move, which sources the world has started requiring, and which it has stopped, and it rewrites the
 * incoming content so every copy the player protected survives the write.
 *
 * Nothing here reads the network or storage. The coordinator supplies the two sides and applies the answer.
 */

import { defaultAction, needsReview, type UpdateAction } from '@/lib/componentUpdates';
import { i18n } from '@/i18n/instance';
import { contentLinkState, type ContentLinkState } from '@/lib/contentLink';
import { getDownloadState } from '@/lib/downloadState';
import { NO_MEDIA_HASHES } from '@/lib/libraryMedia';
import type { LinkableContent } from '@/lib/linkedContent';
import { applyArrivals, type ArrivalReads, type ArrivalWorld, type ProtectedCopy } from '@/lib/worldArrival';
import { componentKind, type DependencyRow, type InstalledSource } from '@/lib/worldDependencies';
import type { LibraryKind } from '@/lib/librarySources';
import type { ContentLink } from '@/types';

/** What one row of the review is about. */
export type WorldUpdateRowKind =
  /** The world holds a copy the update would move. */
  | 'changed'
  /** The world has started requiring a source it holds no copy of. */
  | 'added'
  /** The world holds a copy of a source it no longer requires. */
  | 'dropped';

/** One consequence of updating the installed copy in place. */
export interface WorldUpdateRow {
  /** The listing the component follows. */
  sourceId: string;
  name: string;
  rowKind: WorldUpdateRowKind;
  /** Which library the component belongs in. */
  library?: LibraryKind;
  /** The copy's state, where the world already holds one. */
  state?: ContentLinkState;
  /** The copy in the installed world. */
  itemId?: string;
  /** The player declined a revision of this copy, and the next write would still replace it. */
  declined?: boolean;
  /** The server could not resolve this source, so Apply cannot install it. */
  unavailable?: boolean;
}

/**
 * One library item, as the comparison reads it. A `LibraryItemSummary` is one already, so the caller hands
 * its library straight over: an item with no listing behind it answers for no required source and is
 * skipped here rather than filtered at every call site.
 */
export interface HeldSource {
  /** The listing the item was downloaded from, where it came from one. */
  sourceId?: string;
  /** The item's revision, so a copy left behind by a library update is listed. */
  revision: string;
  /** The listing version the item holds, against the listing's own. */
  sourceUpdatedAt?: string;
}

/** Every copy in one world, with the library each came from. */
function worldCopies(world: ArrivalWorld): { item: LinkableContent; kind: LibraryKind }[] {
  return [
    ...(world.entities ?? []).map((item) => ({ item, kind: 'entity' as const })),
    ...(world.dictionaries ?? []).map((item) => ({ item, kind: 'dictionary' as const })),
  ];
}

/**
 * Whether the update would move this copy.
 *
 * A local replacement always would: the write replaces it with the author's version, which is exactly the
 * edit the player is owed a say over. Otherwise the source has to have moved — the author republished the
 * listing, or the library item the copy follows has run ahead of it. A copy whose library item is gone
 * moves too, because the update installs the source again.
 */
function updateWouldMove(
  dependency: DependencyRow, held: HeldSource | undefined, link: ContentLink | undefined,
): boolean {
  if (link?.localReplacement) return true;
  if (!held) return true;
  if (getDownloadState(dependency.listing?.updated_at, [held]) === 'update') return true;
  return needsReview(link, held.revision);
}

/** A row's identity. Two copies of one listing are two rows; only an added source has no copy yet. */
export function worldUpdateRowKey(row: WorldUpdateRow): string {
  return row.itemId ?? row.sourceId;
}

/** Whether the player declined a revision the next write would still replace their copy with.
 *  `updateWouldMove` is false for it when the listing has not changed since. */
function stillDeclined(link: ContentLink | undefined, held: HeldSource | undefined): boolean {
  if (!link?.reviewedRevision) return false;
  return link.reviewedRevision === link.sourceRevision || !held || held.revision !== link.sourceRevision;
}

/**
 * Everything updating this world in place would do to its linked components.
 *
 * A copy that follows a library item and no listing is left out: the world's required set speaks for
 * listings, and nothing in this update can move a source it cannot name.
 *
 * @param world - The installed copy's content, as it stands
 * @param dependencies - What the listing requires now, as the server resolves it
 * @param held - The library items behind those sources
 * @returns One row per consequence, the world's own copies first
 */
export function buildWorldUpdateReview(
  world: ArrivalWorld, dependencies: readonly DependencyRow[], held: readonly HeldSource[],
): WorldUpdateRow[] {
  const required = new Map(dependencies.map((row) => [row.id, row]));
  const heldById = new Map(held.flatMap((source) => (source.sourceId ? [[source.sourceId, source]] as const : [])));
  const rows: WorldUpdateRow[] = [];
  const seen = new Set<string>();

  for (const { item, kind } of worldCopies(world)) {
    const sourceId = item.link?.sourceId;
    const state = contentLinkState(item.link);
    if (!sourceId || !state) continue;
    seen.add(sourceId);
    const dependency = required.get(sourceId);
    const base = {
      sourceId,
      name: item.link?.sourceName?.trim() || dependency?.listing?.name || item.name,
      library: kind,
      state,
      itemId: item.id,
    };
    if (!dependency) rows.push({ ...base, rowKind: 'dropped' });
    else {
      const source = heldById.get(sourceId);
      const declined = stillDeclined(item.link, source);
      if (declined || updateWouldMove(dependency, source, item.link)) {
        rows.push({ ...base, rowKind: 'changed', ...(declined ? { declined } : {}) });
      }
    }
  }

  for (const dependency of dependencies) {
    if (seen.has(dependency.id)) continue;
    const listing = dependency.listing;
    const library = listing ? componentKind(listing) : null;
    // A source the server could not resolve is still something the world has started requiring. Leaving it
    // out would promise a review of the new required set and then withhold the one row that fails.
    const unavailable = dependency.status !== 'ok' || !listing;
    rows.push({
      sourceId: dependency.id,
      name: listing?.name || i18n.t(($) => $.shared.worldUpdateReview.thisSource),
      rowKind: 'added',
      ...(library ? { library } : {}),
      ...(unavailable ? { unavailable: true } : {}),
    });
  }

  return titledByCopy(rows, world);
}

/** One listing can have several rows. Each is then titled with its copy's own name, so the player can tell
 *  the answers apart. */
function titledByCopy(rows: WorldUpdateRow[], world: ArrivalWorld): WorldUpdateRow[] {
  const names = new Map(worldCopies(world).map(({ item }) => [item.id, item.name]));
  const shared = new Set(rows.filter((row, at) => rows.findIndex((other) => other.sourceId === row.sourceId) !== at)
    .map((row) => row.sourceId));
  return rows.map((row) => {
    const own = row.itemId && shared.has(row.sourceId) ? names.get(row.itemId) : undefined;
    return own?.trim() ? { ...row, name: own } : row;
  });
}

/** The action a row starts on. Only a changed row offers a choice; the other two describe what the update
 *  does, and their action is what it does. */
export function defaultWorldUpdateAction(row: WorldUpdateRow): UpdateAction {
  if (row.rowKind === 'dropped') return 'unlink';
  if (row.rowKind === 'added') return 'update';
  if (row.declined) return 'keep';
  return defaultAction(row.state ?? 'linked');
}

/**
 * The components an update must not write over, from what the player answered.
 *
 * A source the run could not install protects its copy whatever the player chose: the author's version is
 * not there to take, so the copy keeps the content it already has and the failure is reported instead.
 *
 * @param rows - The review's rows, which say which sources the world has stopped requiring
 * @param actions - The player's answer per row key, defaulting to each row's own
 * @param installed - The sources this run placed in the library
 * @returns One entry per copy to protect; a row with no copy yet has none
 */
export function protectedCopies(
  rows: readonly WorldUpdateRow[],
  actions: Readonly<Record<string, UpdateAction>>,
  installed: readonly InstalledSource[],
): ProtectedCopy[] {
  const landed = new Map(installed.map((source) => [source.sourceId, source]));
  return rows.flatMap((row) => {
    const action = actions[worldUpdateRowKey(row)] ?? defaultWorldUpdateAction(row);
    const source = landed.get(row.sourceId);
    if (!row.itemId || (action === 'update' && source)) return [];
    const held = {
      itemId: row.itemId,
      sourceId: row.sourceId,
      // eslint-disable-next-line i18next/no-literal-string -- held action ids
      action: action === 'unlink' ? ('unlink' as const) : ('keep' as const),
      ...(source ? { installed: source } : {}),
      ...(!source && action === 'keep' ? { declines: true } : {}),
      ...(row.rowKind === 'dropped' ? { embedded: true } : {}),
    };
    return [held];
  });
}

/** A Keep brings nothing from the library, so there is nothing to load for it. */
const NO_READS: ArrivalReads = { vrms: new Map(), vrmHashes: new Map(), mediaHashes: NO_MEDIA_HASHES };

/**
 * The author's new world with every protected copy standing in for the version it publishes.
 *
 * @param incoming - The world content the update downloaded
 * @param previous - The installed copy's content before the update, in its current form
 * @param protect - The copies the review protects
 * @returns The content to store
 */
export function keepInstalledCopies<T extends ArrivalWorld>(incoming: T, previous: ArrivalWorld, protect: readonly ProtectedCopy[]): T {
  return applyArrivals(incoming, protect.map((copy) => ({ ...copy, kind: 'keep' as const, previous })), NO_READS).world;
}
