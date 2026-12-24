/**
 * Running a component update review against the worlds that hold copies.
 *
 * Reading finds the copies a library item has left behind. Applying rewrites one world at a time, so a
 * world that fails keeps the content it had while the rest of the batch stands.
 */

import { i18n } from '@/i18n/instance';
import { supporterCopyBlock, type SupporterCopyTarget } from '@/lib/supporterCopy';
import {
  applyLibraryUpdate, routinePlacesOf, unlink, type LibrarySource, type LinkableContent, type RoutinePlaces,
} from '@/lib/linkedContent';
import { markReviewed, needsReview, type UpdateAction, type UpdateRow } from '@/lib/componentUpdates';
import { contentLinkState } from '@/lib/contentLink';
import type { LibraryKind } from '@/lib/librarySources';
import WorldStorageService from '@/services/WorldStorageService';
import { traitWorldOf, type TraitWorld } from '@/lib/portableTraits';
import { loadLibraryVrms, storeHashes } from '@/lib/libraryVrm';
import { libraryPickIds, placeLibraryPicks, type LibraryVrm } from '@/lib/vrmPickMatch';
import { galleryData, loadMediaHashes, NO_MEDIA_HASHES, placeEntityMedia } from '@/lib/libraryMedia';
import type { MediaHashes } from '@/lib/mediaList';
import type {
  ContentLink, Dictionary, Entity, GameLocation, Item, MediaList, Placeholder, PlaceholderGroup, Stat, StatGroup, Trait, TraitGroup, WorldOption, WorldOverview, WorldVrmStore,
} from '@/types';

/**
 * A world whose content is held in memory rather than in storage.
 *
 * The editor's open world is one: it may carry links the last save did not, so its copies are read from
 * here and written back through it, and the world save is what commits them. A review is given every such
 * world it might name, and reaches storage for the rest.
 */
export interface LiveWorld {
  id: string;
  name: string;
  entities: Entity[];
  dictionaries: Dictionary[];
  /** The world's shared list, which updated content resolves its references against. */
  placeholders: Placeholder[];
  /** The world's locations, which an updated routine maps into. */
  locations: GameLocation[];
  /** The world's traits and groups, which an updated entity's owned trait requirements bind to. */
  traits?: Trait[];
  traitGroups?: TraitGroup[];
  /** The world's stats and stat groups, which an updated entity's stat Links bind to. */
  stats?: Stat[];
  statGroups?: StatGroup[];
  /** The world's items and Options, which an updated entity's Conditions bind to. */
  items: Item[];
  options: WorldOption[];
  /** The world's placeholder folders, which name the blueprints an updated entity's copies bind to. */
  placeholderGroups?: PlaceholderGroup[];
  /** The world's Avatar store as it stands now, after any write earlier in the same review. An updated
   *  entity's library Avatar is embedded in it. */
  getVrmStore?: () => WorldVrmStore | undefined;
  setVrmStore?: (store: WorldVrmStore | undefined) => void;
  /** The world's Media List as it stands now. An updated entity's embedded pictures are placed in it. */
  getMediaList?: () => MediaList | undefined;
  setMediaList?: (list: MediaList | undefined) => void;
  writeItem: (item: LinkableContent) => void;
  addPlaceholder: (placeholder: Placeholder) => void;
}

/** The copies one world holds, with the kind each came from. */
function liveCopies(live: LiveWorld): { item: LinkableContent; kind: LibraryKind }[] {
  return [
    ...live.entities.map((item) => ({ item: item as LinkableContent, kind: 'entity' as const })),
    ...live.dictionaries.map((item) => ({ item: item as LinkableContent, kind: 'dictionary' as const })),
  ];
}

/** One copy found in a world, before the review decides whether it has anything to answer for. */
interface Candidate {
  worldId: string;
  worldName: string;
  itemId: string;
  itemName: string;
  kind: LibraryKind;
  link: ContentLink | undefined;
}

/**
 * The row a candidate becomes, or null where it has nothing to review.
 *
 * A copy whose record identifies nothing is skipped: there is no state to show it in and nothing an
 * action could do to it.
 */
function toRow({ link, ...held }: Candidate, source: LibrarySource): UpdateRow | null {
  const state = contentLinkState(link);
  if (!state || link?.libraryId !== source.id) return null;
  return needsReview(link, source.revision) ? { ...held, state } : null;
}

/** Every copy of `source` that is behind it, the in-memory worlds first. */
export async function affectedCopies(
  source: LibrarySource & SupporterCopyTarget, live: LiveWorld[] = [],
): Promise<UpdateRow[]> {
  const inMemory: Candidate[] = live.flatMap((world) => liveCopies(world).map(({ item, kind }) => ({
    worldId: world.id, worldName: world.name, itemId: item.id, itemName: item.name, kind, link: item.link,
  })));
  const held = new Set(live.map((world) => world.id));
  const stored = (await WorldStorageService.linkedCopies(source.id))
    .filter((copy) => !held.has(copy.worldId));

  return [...inMemory, ...stored]
    .map((candidate) => toRow(candidate, source))
    // A source saved from a Supporter Copy reaches no world but the one it came from.
    .filter((row): row is UpdateRow => !!row && !supporterCopyBlock(source, { addToWorld: row.worldId }));
}

/** The in-memory world one row names, where the review was given it. */
export function liveWorldFor(live: LiveWorld[] | undefined, row: UpdateRow): LiveWorld | undefined {
  return live?.find((world) => world.id === row.worldId);
}

/** The copy one row names, from an in-memory world. */
export function liveCopyFor(world: LiveWorld, row: UpdateRow): LinkableContent | undefined {
  return liveCopies(world).find(({ item }) => item.id === row.itemId)?.item;
}

/**
 * The copy after `action`, with whatever the world gains for references the source newly introduced.
 *
 * `sourceData` is only read by Update; the other two actions rewrite the record and leave the content
 * exactly where it is.
 */
function revisedCopy(
  copy: LinkableContent,
  action: UpdateAction,
  source: LibrarySource,
  sourceData: LinkableContent | null,
  worldShared: readonly Placeholder[],
  places: RoutinePlaces,
  traitWorld?: TraitWorld,
): { item: LinkableContent; toAdd: Placeholder[] } {
  if (action === 'keep') return { item: markReviewed(copy, source.revision), toAdd: [] };
  if (action === 'unlink') return { item: unlink(copy), toAdd: [] };
  if (!sourceData) throw new Error(i18n.t(($) => $.game.componentUpdateRun.goneFromLibrary, { name: source.name }));
  return applyLibraryUpdate(copy, sourceData, source, worldShared, places, traitWorld);
}

/** The copy with a library Avatar pick placed in `store`. Anything else comes back as it is, store included. */
function placeInStore(
  item: LinkableContent, store: WorldVrmStore | undefined, hashes: ReadonlyMap<string, string>, vrms: ReadonlyMap<string, LibraryVrm>,
): { item: LinkableContent; store: WorldVrmStore | undefined } {
  if ('entries' in item || item.vrmPick?.kind !== 'library') return { item, store };
  const placed = placeLibraryPicks([item], store, hashes, vrms);
  return { item: placed.entities[0], store: placed.store };
}

/** The copy with its embedded gallery placed in `list`. A dictionary, or a world without a list, comes back as it is. */
function placeInList(
  item: LinkableContent, list: MediaList | undefined, hashes: MediaHashes,
): { item: LinkableContent; list: MediaList | undefined } {
  if ('entries' in item) return { item, list };
  const placed = placeEntityMedia(item, list, hashes);
  return { item: placed.entity, list: placed.list };
}

/**
 * Apply one row's action to the world it names.
 *
 * Throws when the world, the copy, or the source content is gone, so the caller can keep that world's
 * content as it stands and offer Retry.
 */
export async function applyUpdate(
  row: UpdateRow,
  action: UpdateAction,
  source: LibrarySource,
  sourceData: LinkableContent | null,
  live?: LiveWorld[],
): Promise<void> {
  const world = liveWorldFor(live, row);
  // An update brings the source's library Avatar, which the world embeds in its own store.
  const vrms = action === 'update' && sourceData && !('entries' in sourceData)
    ? await loadLibraryVrms(libraryPickIds([sourceData]))
    : new Map<string, LibraryVrm>();
  if (world) {
    const copy = liveCopyFor(world, row);
    if (!copy) throw new Error(i18n.t(($) => $.game.componentUpdateRun.goneFromWorld, { name: row.itemName, world: row.worldName }));
    const revised = revisedCopy(copy, action, source, sourceData, world.placeholders, routinePlacesOf(world.locations), traitWorldOf(world));
    const hashes = vrms.size ? await storeHashes(world.getVrmStore?.()) : new Map<string, string>();
    const store = world.getVrmStore?.();
    const placed = placeInStore(revised.item, store, hashes, vrms);
    const list = world.getMediaList?.();
    const media = action === 'update' && list
      ? placeInList(placed.item, list, await loadMediaHashes([placed.item as Entity], list))
      : { item: placed.item, list };
    world.writeItem(media.item);
    if (placed.store !== store) world.setVrmStore?.(placed.store);
    if (media.list !== list) world.setMediaList?.(media.list);
    revised.toAdd.forEach(world.addPlaceholder);
    return;
  }

  // Incoming pictures are hashed ahead of the write, against the list as it stands now.
  const incomingMedia = action === 'update' && sourceData && !('entries' in sourceData) && galleryData([sourceData], undefined).length > 0;
  const overviewNow = vrms.size || incomingMedia
    ? (await WorldStorageService.getWorldData(row.worldId) as { worldOverview?: WorldOverview }).worldOverview
    : undefined;
  const stored = vrms.size ? overviewNow?.vrmStore : undefined;
  const hashes = await storeHashes(stored);
  const mediaHashes = incomingMedia && overviewNow?.mediaList
    ? await loadMediaHashes([sourceData as Entity], overviewNow.mediaList)
    : NO_MEDIA_HASHES;
  await WorldStorageService.updateWorldContent(row.worldId, (data) => {
    const listKey: 'dictionaries' | 'entities' = row.kind === 'dictionary' ? 'dictionaries' : 'entities';
    const list = (data[listKey] ?? []) as LinkableContent[];
    const index = list.findIndex((item) => item.id === row.itemId);
    if (index < 0) throw new Error(i18n.t(($) => $.game.componentUpdateRun.goneFromWorld, { name: row.itemName, world: row.worldName }));
    const shared = (data.placeholders ?? []) as Placeholder[];
    const places = routinePlacesOf((data.locations ?? []) as GameLocation[]);
    const revised = revisedCopy(list[index], action, source, sourceData, shared, places, traitWorldOf(data as Parameters<typeof traitWorldOf>[0]));
    const overview = data.worldOverview as WorldOverview | undefined;
    const placed = placeInStore(revised.item, overview?.vrmStore, hashes, vrms);
    const media = action === 'update' ? placeInList(placed.item, overview?.mediaList, mediaHashes) : { item: placed.item, list: overview?.mediaList };
    const next = [...list];
    next[index] = media.item;
    const overviewChanged = overview && (placed.store !== overview.vrmStore || media.list !== overview.mediaList);
    return {
      ...data,
      [listKey]: next,
      ...(revised.toAdd.length ? { placeholders: [...shared, ...revised.toAdd] } : {}),
      ...(overviewChanged ? {
        worldOverview: {
          ...overview, ...(placed.store !== overview.vrmStore && { vrmStore: placed.store }), ...(media.list !== overview.mediaList && { mediaList: media.list }),
        },
      } : {}),
    };
  });
}
