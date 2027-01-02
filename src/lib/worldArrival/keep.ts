// The Keep arrival: copies of the previous world that stand in for the versions a new world publishes, with every
// part they use. Both sides are world form, so nothing is converted and no text changes.

import { blueprintsGroup, blueprintsSubtreeIds } from '@/lib/blueprintGroups';
import { galleryLinks } from '@/lib/entityImages';
import { namedPlacesOf, withMembership } from '@/lib/entityPlaces';
import { unlink, type LinkableContent } from '@/lib/linkedContent';
import { isMediaRef, uniqueMediaName } from '@/lib/mediaList';
import { blueprintIds } from '@/lib/placeholderBlueprints';
import { withPlaceholderGroup } from '@/lib/placeholderGroups';
import { allPlaceholders } from '@/lib/placeholderHomes';
import { randomUUID } from '@/lib/uuid';
import { addWorldVrm, withVrmPick } from '@/lib/worldVrmStore';
import type { ContentLink, Dictionary, Entity, GalleryLink, MediaAsset, MediaList, MediaRef, WorldVrm, WorldVrmStore } from '@/types';
import { walkKept, type KeptParts } from './keepWalk';
import type { ArrivalWorld, KeepArrival, ProtectedCopy } from './types';

/** The protected copy's record after the player's answer. Keep Mine records the revision they declined;
 *  Unlink clears the record and leaves the content alone. */
function reviseCopy<T extends LinkableContent>(copy: T, chosen: ProtectedCopy): T {
  if (chosen.action === 'unlink') return unlink(copy);
  const installed = chosen.installed;
  // With nothing installed, the copy's own revision stands for the declined one.
  const standing = chosen.declines ? copy.link?.reviewedRevision ?? copy.link?.sourceRevision : undefined;
  const link: ContentLink = {
    ...copy.link,
    ...(installed
      ? { libraryId: installed.libraryId, sourceName: installed.name, reviewedRevision: installed.revision }
      : standing ? { reviewedRevision: standing } : {}),
  };
  return { ...copy, link };
}

/** The copy with references the new world does not have removed, so nothing points at a folder or a place
 *  the author deleted. */
function settleInWorld(copy: Entity, groups: ReadonlySet<string>, locations: ReadonlySet<string>): Entity {
  const settled = { ...copy };
  if (settled.groupId && !groups.has(settled.groupId)) delete settled.groupId;
  return settled.kind ? settled : withMembership(settled, namedPlacesOf(settled).filter((id) => locations.has(id)));
}

/** One protected copy as it goes into the new world. */
interface KeptCopy<T> {
  chosen: ProtectedCopy;
  copy: T;
}

/**
 * The incoming list with every kept copy in its place: that of the item with its id, else of one following
 * its listing, else, for a dropped requirement alone, of the unlinked item with its name. A list holding
 * none gains it, so content the author removed outright is not lost.
 *
 * Every id match is made first, so the order of `kept` never changes the result. A match by listing or name
 * never takes another item of the installed world, and no two copies take one place.
 */
function placeCopies<T extends LinkableContent>(
  incoming: readonly T[], kept: readonly KeptCopy<T>[], installedIds: ReadonlySet<string>,
): T[] {
  const places = new Map<number, T>();
  let waiting = [...kept];

  const settle = (matches: (item: T, entry: KeptCopy<T>) => boolean) => {
    waiting = waiting.filter((entry) => {
      const at = incoming.findIndex((item, index) => !places.has(index) && matches(item, entry));
      if (at >= 0) places.set(at, entry.copy);
      return at < 0;
    });
  };
  const called = (item: T) => item.name?.trim().toLowerCase();

  settle((item, { copy }) => item.id === copy.id);
  settle((item, { chosen }) => !installedIds.has(item.id) && item.link?.sourceId === chosen.sourceId);
  settle((item, { chosen, copy }) => !!chosen.embedded && !installedIds.has(item.id)
    && !item.link?.sourceId && called(item) === called(copy));

  return [...incoming.map((item, index) => places.get(index) ?? item), ...waiting.map(({ copy }) => copy)];
}

/** The list with the entries `links` name that only `held` has, a Layered Image's Variants included. An id both
 *  lists hold is one picture, re-encoded at most, so the list's own entry stands. */
function withLinkedMedia(
  links: readonly (GalleryLink | MediaAsset | MediaRef | undefined)[], list: MediaList | undefined, held: MediaList | undefined,
): MediaList | undefined {
  let next = list;
  const carry = (id: string) => {
    const entry = held?.[id];
    if (!entry || next?.[id]) return;
    next = { ...next, [id]: { ...entry, name: uniqueMediaName(entry.name, next) } };
    if (entry.kind === 'layered') entry.layers.forEach((layer) => layer.variants.forEach((variant) => carry(variant.mediaId)));
  };
  links.forEach((link) => { if (isMediaRef(link)) carry(link.mediaId); });
  return next;
}

const sameVrm = (a: WorldVrm, b: WorldVrm): boolean => (a.hash && b.hash ? a.hash === b.hash : a.file.data === b.file.data);

/** The store with the Avatar `entity` picks from `held`. Replace swaps an Avatar's file under its id, so an id that
 *  holds another file in `store` keeps it, and the entity's file takes a fresh id. */
function withPickedAvatar(
  entity: Entity, store: WorldVrmStore | undefined, held: WorldVrmStore | undefined,
): { entity: Entity; store: WorldVrmStore | undefined } {
  const id = entity.vrmPick?.kind === 'world' ? entity.vrmPick.id : undefined;
  const avatar = id === undefined ? undefined : held?.[id];
  if (id === undefined || !avatar) return { entity, store };
  const there = store?.[id];
  if (!there) return { entity, store: { ...store, [id]: avatar } };
  if (sameVrm(there, avatar)) return { entity, store };
  const added = addWorldVrm(store, avatar.name, avatar.file, avatar.hash);
  return { entity: withVrmPick(entity, { kind: 'world', id: added.id }), store: added.store };
}

interface Folder { id: string; parentId: string | null; order?: number; system?: 'blueprints' }

const append = <T>(list: T[] | undefined, more: T[]): T[] | undefined => (more.length ? [...list ?? [], ...more] : list);

/** `groups` with a Blueprints folder, and that folder's id. A world has at most one, so the previous world's is added
 *  only when `groups` has none. */
function withBlueprintsFolder<G extends Folder>(groups: G[] | undefined, previous: readonly G[] = []) {
  const there = blueprintsGroup(groups ?? []);
  const root = blueprintsGroup(previous);
  if (there || !root) return { groups, rootId: there?.id ?? null };
  const id = groups?.some((group) => group.id === root.id) ? randomUUID() : root.id;
  return { groups: append(groups, [{ ...root, id }]), rootId: id };
}

interface Tree<G, L> { groups?: G[]; leaves?: L[] }

/** The place each part of a tree list sorts by. */
const placesOf = <T extends { order?: number }>(list: readonly T[]) => list.map((each, at) => ({ each, sort: each.order ?? at }));

/** One world tree with its kept Blueprints at the end of each list. A part whose folder is not kept with it goes to the
 *  top of Blueprints, after what is there: in a folder of the new version, every entity that links the folder would
 *  gain it. */
function withKeptTree<G extends Folder, L extends { id: string; groupId?: string | null; order?: number }>(
  into: Tree<G, L>, from: Tree<G, L>, kept: { groups: ReadonlySet<string>; leaves: ReadonlySet<string> },
): Tree<G, L> {
  if (!kept.groups.size && !kept.leaves.size) return into;
  const { groups, rootId } = withBlueprintsFolder(into.groups, from.groups);
  const folderOf = (id: string | null | undefined) => (id != null && kept.groups.has(id) ? id : rootId);
  const keptGroups = placesOf(from.groups ?? []).filter(({ each }) => kept.groups.has(each.id));
  const keptLeaves = placesOf(from.leaves ?? []).filter(({ each }) => kept.leaves.has(each.id));
  const last = Math.max(-1, ...[
    ...placesOf(groups ?? []).filter(({ each }) => each.parentId === rootId),
    ...placesOf(into.leaves ?? []).filter(({ each }) => each.groupId === rootId),
  ].map(({ sort }) => sort));
  const atTop = [
    ...keptGroups.filter(({ each }) => folderOf(each.parentId) === rootId),
    ...keptLeaves.filter(({ each }) => folderOf(each.groupId) === rootId),
  ].sort((a, b) => a.sort - b.sort).map(({ each }) => each.id);
  const settled = <T extends { id: string }>(part: T): T =>
    (last >= 0 && atTop.includes(part.id) ? { ...part, order: last + 1 + atTop.indexOf(part.id) } : part);
  return {
    groups: append(groups, keptGroups.map(({ each }) => settled({ ...each, parentId: folderOf(each.parentId) }))),
    leaves: append(into.leaves, keptLeaves.map(({ each }) => settled({ ...each, groupId: folderOf(each.groupId) }))),
  };
}

/** The world's placeholders with the kept ones at the end. A shared one keeps a folder the world has outside Blueprints. */
function withKeptPlaceholders(world: ArrivalWorld, previous: ArrivalWorld, ids: ReadonlySet<string>) {
  const { placeholders, placeholderGroups } = world;
  // A damaged world can hold one id in two lists. The first one is brought.
  const kept = allPlaceholders(previous).filter((p) => ids.has(p.id)).filter((p, at, all) => all.findIndex((o) => o.id === p.id) === at);
  const blueprints = blueprintIds(previous);
  const { groups, rootId } = kept.some((p) => blueprints.has(p.id))
    ? withBlueprintsFolder(placeholderGroups, previous.placeholderGroups)
    : { groups: placeholderGroups, rootId: null };
  const inBlueprints = blueprintsSubtreeIds(groups ?? []);
  const folders = new Set((groups ?? []).map((g) => g.id).filter((id) => !inBlueprints.has(id)));
  return {
    placeholderGroups: groups,
    placeholders: append(placeholders, kept.map((p) => withPlaceholderGroup(
      p, blueprints.has(p.id) ? rootId : p.groupId && folders.has(p.groupId) ? p.groupId : null,
    ))),
  };
}

/** `list` with the kept Skills or Effects at the end. One keeps a folder the world has, else it goes to the top level,
 *  and it sorts after what is already in that folder. */
function withKeptInFolders<L extends { id: string; groupId?: string | null; order?: number }>(
  list: L[] | undefined, groups: readonly Folder[] = [], held: readonly L[] = [], kept: ReadonlySet<string>,
): L[] | undefined {
  const folders = new Set(groups.map((group) => group.id));
  const folderOf = (id: string | null | undefined) => (id != null && folders.has(id) ? id : null);
  const last = new Map<string | null, number>();
  const count = (folder: string | null, sort: number) => last.set(folder, Math.max(last.get(folder) ?? -1, sort));
  placesOf(groups).forEach(({ each, sort }) => count(folderOf(each.parentId), sort));
  placesOf(list ?? []).forEach(({ each, sort }) => count(folderOf(each.groupId), sort));
  const added = placesOf(held).filter(({ each }) => kept.has(each.id)).sort((a, b) => a.sort - b.sort).map(({ each }) => {
    const folder = folderOf(each.groupId);
    const before = last.get(folder);
    if (before !== undefined) count(folder, before + 1);
    return {
      ...each,
      ...(each.groupId && !folder && { groupId: null }),
      ...(before !== undefined && { order: before + 1 }),
    };
  });
  return append(list, added);
}

const keptOf = <T extends { id: string }>(list: readonly T[] = [], ids: ReadonlySet<string>) => list.filter((each) => ids.has(each.id));

/** The world's overview with the Custom Image of each kept Body in its Media List. */
function withBodyImages(world: ArrivalWorld, previous: ArrivalWorld, ids: ReadonlySet<string>) {
  const overview = world.worldOverview;
  // A stored world can hold a Body with no Backdrop.
  const images = keptOf(previous.bodies, ids).map((body) => (body.backdrop?.kind === 'image' ? body.backdrop.image : undefined));
  const mediaList = withLinkedMedia(images, overview?.mediaList, previous.worldOverview?.mediaList);
  return mediaList === overview?.mediaList ? overview : { ...overview, mediaList };
}

/** `world` with each list of `next` it does not already hold. */
function withChanged<W extends ArrivalWorld>(world: W, next: Partial<ArrivalWorld>): W {
  const changed = Object.entries(next).filter(([key, value]) => value !== world[key as keyof ArrivalWorld]);
  return changed.length ? { ...world, ...Object.fromEntries(changed) } : world;
}

/** `world` with the parts of `previous` the walk found. */
function withKeptParts<W extends ArrivalWorld>(world: W, previous: ArrivalWorld, parts: KeptParts): W {
  const traits = withKeptTree(
    { groups: world.traitGroups, leaves: world.traits }, { groups: previous.traitGroups, leaves: previous.traits },
    { groups: parts.traitGroup, leaves: parts.trait },
  );
  const stats = withKeptTree(
    { groups: world.statGroups, leaves: world.stats }, { groups: previous.statGroups, leaves: previous.stats },
    { groups: parts.statGroup, leaves: parts.stat },
  );
  return withChanged(world, {
    traits: traits.leaves, traitGroups: traits.groups, stats: stats.leaves, statGroups: stats.groups,
    ...withKeptPlaceholders(world, previous, parts.placeholder),
    skills: withKeptInFolders(world.skills, world.skillGroups, previous.skills, parts.skill),
    effects: withKeptInFolders(world.effects, world.effectGroups, previous.effects, parts.effect),
    // Last, so the world's Default Body stays first.
    bodies: append(world.bodies, keptOf(previous.bodies, parts.body)),
    slots: append(world.slots, keptOf(previous.slots, parts.slot)),
    worldOverview: withBodyImages(world, previous, parts.body),
  });
}

function keepFrom<W extends ArrivalWorld>(world: W, previous: ArrivalWorld, keeps: readonly KeepArrival[]): W {
  const prior = new Map([...previous.entities ?? [], ...previous.dictionaries ?? []].map((item): [string, LinkableContent] => [item.id, item]));
  const groups = new Set((world.entityGroups ?? []).map((group) => group.id));
  const locations = new Set((world.locations ?? []).map((location) => location.id));
  const entities: KeptCopy<Entity>[] = [];
  const dictionaries: KeptCopy<Dictionary>[] = [];
  const overview = world.worldOverview;
  let mediaList = overview?.mediaList;
  let vrmStore = overview?.vrmStore;

  for (const chosen of keeps) {
    const item = prior.get(chosen.itemId);
    if (!item) continue;
    const copy = reviseCopy(item, chosen);
    if ('entries' in copy) {
      dictionaries.push({ chosen, copy });
      continue;
    }
    mediaList = withLinkedMedia([...galleryLinks(copy), copy.sound], mediaList, previous.worldOverview?.mediaList);
    const picked = withPickedAvatar(settleInWorld(copy, groups, locations), vrmStore, previous.worldOverview?.vrmStore);
    vrmStore = picked.store;
    entities.push({ chosen, copy: picked.entity });
  }

  const installedIds = new Set(prior.keys());
  const placed = withChanged(world, {
    ...(entities.length && { entities: placeCopies(world.entities ?? [], entities, installedIds) }),
    ...(dictionaries.length && { dictionaries: placeCopies(world.dictionaries ?? [], dictionaries, installedIds) }),
    ...(overview && (mediaList !== overview.mediaList || vrmStore !== overview.vrmStore) && {
      worldOverview: { ...overview, ...(mediaList && { mediaList }), ...(vrmStore && { vrmStore }) },
    }),
  });
  return withKeptParts(placed, previous, walkKept([...entities, ...dictionaries].map(({ copy }) => copy), previous, placed));
}

/** `world` with every Keep in one step, so each copy's own place is taken before any copy looks for another. */
export function applyKeeps<W extends ArrivalWorld>(world: W, keeps: readonly KeepArrival[]): W {
  return [...new Set(keeps.map((keep) => keep.previous))]
    .reduce<W>((next, previous) => keepFrom(next, previous, keeps.filter((keep) => keep.previous === previous)), world);
}
