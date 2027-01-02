/**
 * Running a component update review against the worlds that hold copies.
 *
 * Reading finds the copies a library item has left behind. Applying rewrites one world at a time, so a
 * world that fails keeps the content it had while the rest of the batch stands.
 */

import { i18n } from '@/i18n/instance';
import { supporterCopyBlock, type SupporterCopyTarget } from '@/lib/supporterCopy';
import { unlink, type LibrarySource, type LinkableContent } from '@/lib/linkedContent';
import { markReviewed, needsReview, type UpdateAction, type UpdateRow } from '@/lib/componentUpdates';
import { contentLinkState } from '@/lib/contentLink';
import type { LibraryKind } from '@/lib/librarySources';
import WorldStorageService from '@/services/WorldStorageService';
import { applyArrivals, loadArrivals, type ArrivalWorld, type Arrived } from '@/lib/worldArrival';
import type { ContentLink } from '@/types';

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
  /** The world as it stands now, after any write earlier in the same review. */
  read: () => ArrivalWorld;
  /** Put back what a row changed. */
  write: (next: ArrivalWorld) => void;
}

/** The copies one world holds, with the kind each came from. */
function liveCopies(live: LiveWorld): { item: LinkableContent; kind: LibraryKind }[] {
  const { entities, dictionaries } = live.read();
  return [
    ...(entities ?? []).map((item) => ({ item: item as LinkableContent, kind: 'entity' as const })),
    ...(dictionaries ?? []).map((item) => ({ item: item as LinkableContent, kind: 'dictionary' as const })),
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

/** A stored record as an action reads it: the sections an arrival touches, beside whatever else it holds. */
type StoredContent = ArrivalWorld & Record<string, unknown>;

const listKey = (row: UpdateRow): 'dictionaries' | 'entities' => (row.kind === 'dictionary' ? 'dictionaries' : 'entities');

/** Throws when the row's copy is gone, which can happen before its row runs. */
function requireCopy(world: ArrivalWorld, row: UpdateRow) {
  const list: LinkableContent[] = world[listKey(row)] ?? [];
  if (!list.some((item) => item.id === row.itemId)) {
    throw new Error(i18n.t(($) => $.game.componentUpdateRun.goneFromWorld, { name: row.itemName, world: row.worldName }));
  }
}

/** `world` with `revise` run on the row's copy. */
function withCopy<W extends ArrivalWorld>(world: W, row: UpdateRow, revise: (copy: LinkableContent) => LinkableContent): W {
  requireCopy(world, row);
  const list: LinkableContent[] = world[listKey(row)] ?? [];
  return { ...world, [listKey(row)]: list.map((item) => (item.id === row.itemId ? revise(item) : item)) };
}

/**
 * Apply one row's action to the world it names.
 *
 * Throws when the world, the copy, or the source content is gone, or its files cannot be read, so the caller
 * can keep that world's content as it stands and offer Retry.
 *
 * @returns How many blueprint chips the copy's own text lost
 */
export async function applyUpdate(
  row: UpdateRow,
  action: UpdateAction,
  source: LibrarySource,
  sourceData: LinkableContent | null,
  live?: LiveWorld[],
): Promise<number> {
  const open = liveWorldFor(live, row);
  let step: (world: StoredContent) => Arrived<StoredContent>;
  if (action === 'update') {
    if (!sourceData) throw new Error(i18n.t(($) => $.game.componentUpdateRun.goneFromLibrary, { name: source.name }));
    const held = open ? open.read() : await WorldStorageService.getWorldData(row.worldId) as StoredContent;
    const reads = await loadArrivals([sourceData], held.worldOverview);
    step = (world) => {
      requireCopy(world, row);
      return applyArrivals(world, [{ kind: 'update', copyId: row.itemId, item: sourceData, source }], reads);
    };
  } else {
    const revise = action === 'keep' ? (copy: LinkableContent) => markReviewed(copy, source.revision) : unlink;
    step = (world) => ({ world: withCopy(world, row, revise), chipsRemoved: 0 });
  }

  if (open) {
    const done = step(open.read() as StoredContent);
    open.write(done.world);
    return done.chipsRemoved;
  }
  let chipsRemoved = 0;
  await WorldStorageService.updateWorldContent(row.worldId, (data) => {
    const done = step(data as StoredContent);
    chipsRemoved = done.chipsRemoved;
    return done.world;
  });
  return chipsRemoved;
}
