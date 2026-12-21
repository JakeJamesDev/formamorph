import { i18n } from '@/i18n/instance';
import { randomUUID } from '@/lib/uuid';
import { splitLibraryContent } from './contentAuthor';
import { NewerContentError, assertReadable } from './contentFormat';
import { withoutStamp } from './contentStamp';
import { buildDictionaryFile } from '@/lib/dictionaryFile';
import { buildEntityCardData } from '@/lib/entityFile';
import type { TraitWorld } from '@/lib/portableTraits';
import {
  libraryOwned, libraryRevision, withoutWorldFields,
  type LibrarySource, type LinkableContent,
} from '@/lib/linkedContent';
import type { InstalledSource } from '@/lib/worldDependencies';
import AuthService from '@/services/AuthService';
import type { GuardedRecord, WriteGuard } from '@/services/LibraryStore';
import DictionaryStorageService from '@/services/DictionaryStorageService';
import EntityStorageService from '@/services/EntityStorageService';
import { withLibraryPick } from '@/lib/libraryVrm';
import { adoptListingVrm } from '@/lib/entityVrmCarry';
import { namedPlacesOf } from '@/lib/entityPlaces';
import type {
  CommunityLink, ContentLocationRef, Dictionary, DictionaryMetadata, Entity, EntityMetadata, LibraryDetails, GameLocation,
  LibrarySupporterCopyMarker, MediaList, Placeholder, WorldVrmStore,
} from '@/types';
import { withEmbeddedMedia } from '@/lib/libraryMedia';
import type { Picture } from '@/lib/layeredImages';

/** What the link choice means for the content picked, by who owns it. */
export const LINK_EXPLANATIONS = {
  get own() { return i18n.t(($) => $.game.librarySources.linkExplanations.own); },
  get other() { return i18n.t(($) => $.game.librarySources.linkExplanations.other); },
  get independent() { return i18n.t(($) => $.game.librarySources.linkExplanations.independent); },
} as const;

/** Which library a piece of world content belongs to. */
export type LibraryKind = 'entity' | 'dictionary';

/** One library row, as a picker draws it and as a link records it. */
export interface LibraryItemSummary extends LibrarySource {
  kind: LibraryKind;
  /** The listing version this item holds, where it came from one. A world update compares it against the
   *  listing's own, which is what says whether the author republished the source. */
  sourceUpdatedAt?: string;
  /** Who wrote the item. */
  authorLine: string;
  /** Where the item came from. */
  sourceLine: string;
  /** Set when the item was saved from a Supporter Copy; the pickers read it to disable the row elsewhere. */
  supporterCopy?: LibrarySupporterCopyMarker;
  /** The character portrait, for the character picker's row. */
  image?: Picture;
  /** How many entries the book holds, for the dictionary picker's row. */
  entryCount?: number;
}

/** The library record fields these lines and states are read from. */
type LibraryStamps = CommunityLink & { createdAt?: string; author?: string; libraryDetails?: LibraryDetails; supporterCopy?: LibrarySupporterCopyMarker };

/** The two lines a picker prints under an item's name. */
export interface LibraryLines {
  authorLine: string;
  sourceLine: string;
}

/** Who wrote the item, in the picker's own words. Two items can share a name, so this is what tells them
 *  apart. */
export function libraryAuthorLine(record: LibraryStamps, owned: boolean): string {
  const credit = record.author ?? record.libraryDetails?.author;
  if (credit?.trim()) return credit.trim();
  if (owned) return i18n.t(($) => $.game.librarySources.you);
  return record.sourceAuthorName?.trim() || i18n.t(($) => $.game.librarySources.anotherAuthor);
}

/** Where the item came from. An item you never published is only in your library. */
export function librarySourceLine(record: LibraryStamps): string {
  return record.sourceId ? i18n.t(($) => $.game.librarySources.communityCreations) : i18n.t(($) => $.game.librarySources.yourLibrary);
}

/** The signed-in account's id, or undefined while nobody is signed in. */
export function currentUserId(): string | undefined {
  return String(AuthService.getCurrentUser()?.id ?? '') || undefined;
}

/**
 * Who wrote a library item and where it came from, for a picker that holds only the item's metadata.
 *
 * `userId` is the account the ownership reads against. Pass it to keep the call pure; omit it and the
 * signed-in account answers.
 */
export function libraryLines(record: LibraryStamps, userId: string | undefined = currentUserId()): LibraryLines {
  return {
    authorLine: libraryAuthorLine(record, libraryOwned(record, userId)),
    sourceLine: librarySourceLine(record),
  };
}

function summarize(kind: LibraryKind, record: LibraryStamps & { id: string; name: string }): LibraryItemSummary {
  const owned = libraryOwned(record, currentUserId());
  return {
    kind,
    id: record.id,
    name: record.name,
    revision: libraryRevision(record),
    owned,
    ...(record.sourceId ? { sourceId: record.sourceId } : {}),
    ...(record.sourceUpdatedAt ? { sourceUpdatedAt: record.sourceUpdatedAt } : {}),
    ...(record.supporterCopy ? { supporterCopy: record.supporterCopy } : {}),
    authorLine: libraryAuthorLine(record, owned),
    sourceLine: librarySourceLine(record),
  };
}

/** How one kind reaches its own library. The two differ only in which service they go through and which
 *  extra field their picker row draws, so that difference lives here rather than at each call site. */
export const LIBRARIES: Record<LibraryKind, {
  list: () => Promise<(LibraryStamps & { id: string; name: string; lockedFormat?: number })[]>;
  load: (id: string) => Promise<LinkableContent>;
  store: (record: CommunityLink & { id: string; name: string; createdAt: string; data: LinkableContent; libraryDetails?: LibraryDetails; supporterCopy?: LibrarySupporterCopyMarker }) => Promise<void>;
  /** Write only while `guard` holds. */
  storeIf: (record: GuardedRecord<LinkableContent>, guard: WriteGuard) => Promise<boolean>;
  row: (meta: DictionaryMetadata & EntityMetadata) => Partial<LibraryItemSummary>;
}> = {
  dictionary: {
    list: () => DictionaryStorageService.getDictionaryMetadata(),
    load: (id) => DictionaryStorageService.getDictionaryData(id),
    store: (record) => DictionaryStorageService.storeDictionary({ ...record, data: record.data as Dictionary }),
    storeIf: (record, guard) => DictionaryStorageService.storeDictionaryIf(record as GuardedRecord<Dictionary>, guard),
    row: (meta) => ({ entryCount: meta.entryCount }),
  },
  entity: {
    list: () => EntityStorageService.getEntityMetadata(),
    load: (id) => EntityStorageService.getEntityData(id),
    store: (record) => EntityStorageService.storeEntity({ ...record, data: record.data as Entity }),
    storeIf: (record, guard) => EntityStorageService.storeEntityIf(record as GuardedRecord<Entity>, guard),
    row: (meta) => ({ image: meta.image ?? undefined }),
  },
};

/** Every item in one library this app reads, in stored order — the order the author already knows it in. */
export async function libraryItems(kind: LibraryKind): Promise<LibraryItemSummary[]> {
  const list = (await LIBRARIES[kind].list()).filter((meta) => meta.lockedFormat === undefined);
  return list.map((meta) => ({
    ...summarize(kind, meta),
    ...LIBRARIES[kind].row(meta as DictionaryMetadata & EntityMetadata),
  }));
}

/** One item's full content, or null when it is gone. */
export async function libraryItemData(kind: LibraryKind, id: string): Promise<LinkableContent | null> {
  try {
    return await LIBRARIES[kind].load(id);
  } catch {
    return null;
  }
}

/** The library-only fields included when an item is shared. */
export async function libraryItemDetails(kind: LibraryKind, id: string): Promise<LibraryDetails | undefined> {
  return (await LIBRARIES[kind].list()).find((record) => record.id === id)?.libraryDetails;
}

/** Which library a piece of content belongs to, read from its own shape. */
export const kindOf = (item: LinkableContent): LibraryKind => ('entries' in item ? 'dictionary' : 'entity');

/** Every place an entity names, named rather than pointed at, so a receiving world can connect each place to one
 *  of its own (Q21). A place this world no longer holds is dropped. */
function carriedPlaces(entity: Entity, worldLocations: readonly GameLocation[]): ContentLocationRef[] {
  const byId = new Map(worldLocations.map((l) => [l.id, l]));
  return namedPlacesOf(entity).flatMap((id) => {
    const location = byId.get(id);
    return location ? [{ id: location.id, name: location.name }] : [];
  });
}

/**
 * A world's copy rewritten as a standalone library item: the world's own fields dropped, and the shared
 * placeholders its chips reach carried with it so it still resolves wherever it is added next.
 *
 * `available` is the world's combined placeholder pool, which is what those chips currently point at.
 * `worldLocations` names the places an entity stood in; the entity keeps the references, and the world
 * receiving it decides which of its own locations each one means. `traitWorld` names what an entity's owned
 * trait requirements point at outside it (see lib/portableTraits). `mediaList` is the world's, which an entity's
 * gallery links resolve against: the item holds the files, each named as its entry (Q18).
 */
export function toLibraryItem<T extends LinkableContent>(
  item: T, available: Placeholder[], worldLocations: readonly GameLocation[] = [], traitWorld?: TraitWorld,
  mediaList?: MediaList,
): T {
  const carried = kindOf(item) === 'dictionary'
    ? buildDictionaryFile(item as Dictionary, available)
    : buildEntityCardData(item as Entity, available, {}, undefined, traitWorld);
  const locationRefs = kindOf(item) === 'entity' ? carriedPlaces(item as Entity, worldLocations) : [];
  const traits = 'traits' in carried ? carried.traits : undefined;
  const traitLinks = 'traitLinks' in carried ? carried.traitLinks : undefined;
  // The world's own fields go, including its id: the caller stamps the library record's own.
  const own = withoutWorldFields(item);
  return {
    ...(kindOf(item) === 'entity' ? withEmbeddedMedia(own as Partial<Entity>, mediaList) : own),
    ...(carried.placeholders?.length ? { placeholders: carried.placeholders } : {}),
    ...(carried.sharedPlaceholders?.length ? { sharedPlaceholders: carried.sharedPlaceholders } : {}),
    ...('blueprints' in carried && carried.blueprints?.length ? { blueprints: carried.blueprints } : {}),
    ...(traits?.length ? { traits } : {}),
    ...(traitLinks?.length ? { traitLinks } : {}),
    ...(locationRefs.length ? { locationRefs } : {}),
  } as T;
}

/**
 * Store a world's copy as a new library item owned by the author, and describe the item so the copy can
 * link to it. The item gets its own id: the world keeps the copy it already has. `vrmStore` is the world's
 * Avatar store, which the copy's Avatar pick names; the item picks the library Avatar with the same file.
 * `supporterCopy` marks the item, and an Avatar it brings that the library did not hold, when the copy comes
 * from a Supporter Copy. `mediaList` is the world's, which the copy's gallery links resolve against.
 */
export async function saveCopyToLibrary(
  item: LinkableContent, available: Placeholder[], worldLocations: readonly GameLocation[] = [],
  libraryDetails?: LibraryDetails, traitWorld?: TraitWorld, vrmStore?: WorldVrmStore,
  supporterCopy?: LibrarySupporterCopyMarker, mediaList?: MediaList,
): Promise<LibrarySource> {
  const id = randomUUID();
  const shaped = toLibraryItem(item, available, worldLocations, traitWorld, mediaList);
  const data = { ...await withLibraryPick(shaped, vrmStore, supporterCopy), id };
  const now = new Date().toISOString();
  await LIBRARIES[kindOf(item)].store({
    id, name: data.name, createdAt: now, data, libraryDetails, ...(supporterCopy ? { supporterCopy } : {}),
  });
  // `store` stamps `lastAccessed` itself and leaves `editedAt` unset, so the revision this link holds is
  // the creation stamp — the same one a later read computes.
  return { id, name: data.name, revision: now, owned: true, data };
}

/** What a downloaded component's library record remembers about where it came from. */
export interface DownloadedListing {
  /** The listing it was downloaded from. */
  sourceId: string;
  /** The listing's own name, used when the content carries none. */
  name?: string;
  /** The listing's `updated_at`, so a later check can tell this copy is behind. */
  sourceUpdatedAt?: string;
  authorId?: string;
  authorName?: string;
}

/** A Community Creations listing as the origin of arriving content. */
export type ListingOrigin = { kind: 'listing' } & DownloadedListing;

/**
 * Store a file that names a listing as a library item that follows it. Downloads go through `libraryArrival`.
 *
 * One local copy per listing: a second import refreshes the copy the
 * player already has rather than leaving them two rows with the same name. The copy takes its own record
 * id, never the content's — a listing forked from the same ancestor as a local original carries that id
 * too, and writing there would silently replace a different item.
 *
 * @param kind - Which library the component belongs in
 * @param content - The file's content
 * @param listing - Where it came from
 * @returns The library item, with the revision a world copy following it holds against
 */
export async function saveDownloadToLibrary(
  kind: LibraryKind, content: LinkableContent, listing: DownloadedListing,
  libraryDetails?: LibraryDetails,
): Promise<InstalledSource> {
  // A file's content is untyped JSON; the gate has refused any shape this app cannot read.
  const readable = withoutStamp(assertReadable(kind, content)) as unknown as LinkableContent;
  const held = (await LIBRARIES[kind].list()).find((record) => record.sourceId === listing.sourceId);
  // An edited copy is kept exactly as it is, and the world's copy follows it. Replacing it here would
  // discard the player's own work with no warning; taking the source's version is an update review.
  // An edited copy this app cannot read holds edits from a newer app, so it is neither replaced nor followed (Q54).
  if (held?.dirty && held.lockedFormat !== undefined) throw new NewerContentError(kind, held.lockedFormat);
  if (held?.dirty) {
    return { sourceId: listing.sourceId, libraryId: held.id, name: held.name, revision: libraryRevision(held) };
  }
  const id = held?.id ?? randomUUID();
  const now = new Date().toISOString();
  const shared = splitLibraryContent(await adoptListingVrm(kind, readable), listing.authorName);
  const data = { ...shared.content, id };
  const name = data.name?.trim() || listing.name?.trim() || i18n.t(($) => $.game.librarySources.untitled);
  await LIBRARIES[kind].store({
    id,
    name,
    createdAt: held?.createdAt ?? now,
    data: { ...data, name },
    libraryDetails: libraryDetails ? { ...held?.libraryDetails, ...libraryDetails } : shared.libraryDetails,
    sourceId: listing.sourceId,
    downloadedAt: now,
    dirty: false,
    ...(listing.sourceUpdatedAt ? { sourceUpdatedAt: listing.sourceUpdatedAt } : {}),
    ...(listing.authorId ? { sourceAuthorId: listing.authorId } : {}),
    ...(listing.authorName ? { sourceAuthorName: listing.authorName } : {}),
  });
  return {
    sourceId: listing.sourceId,
    libraryId: id,
    name,
    // Read the way a later library read computes it, so the copy that follows this item is not reported
    // behind the moment it arrives. `editedAt` is sticky across a store and still wins.
    revision: libraryRevision({ editedAt: held?.editedAt, downloadedAt: now, createdAt: now }),
  };
}

/**
 * Record that a library item now has a listing of its own.
 *
 * Written the moment a source publishes, before the world that required it goes up: a publish that fails
 * later must not offer to publish this item a second time, and the listing already exists either way.
 *
 * @param kind - Which library the item is in
 * @param id - The library record's id
 * @param sourceId - The listing it was published as
 * @param author - The account that published it, so `libraryOwned` still reads it as theirs
 */
export async function linkLibraryItemToListing(
  kind: LibraryKind, id: string, sourceId: string, author?: { id?: string; name?: string },
): Promise<void> {
  const data = await libraryItemData(kind, id);
  if (!data) return;
  await LIBRARIES[kind].store({
    id,
    name: data.name,
    createdAt: new Date().toISOString(),
    data,
    sourceId,
    ...(author?.id ? { sourceAuthorId: author.id } : {}),
    ...(author?.name ? { sourceAuthorName: author.name } : {}),
  });
}

/**
 * Replace a library item's content with a revision that came from outside it.
 *
 * `revision` is stamped as the item's edit, so the copies that follow it compare against exactly what was
 * written. Passing the same revision twice writes the same item, which is what lets a review that failed
 * part way through be retried.
 *
 * @param kind - Which library the item is in
 * @param id - The library record's id
 * @param content - The content to write
 * @param revision - The revision marker to stamp
 */
export async function replaceLibraryItemContent(
  kind: LibraryKind, id: string, content: LinkableContent, revision: string,
  libraryDetails?: LibraryDetails,
): Promise<void> {
  const data = { ...content, id };
  await LIBRARIES[kind].store({
    id,
    name: data.name,
    createdAt: new Date().toISOString(),
    data,
    editedAt: revision,
    libraryDetails,
    // The item no longer holds what its listing served, so a later download offer reads it as edited.
    dirty: true,
  });
}

/** The owned library items a world's copies follow, with their content, ready for the synchronization
 *  pass. Items belonging to another author are listed without content: their updates are reviewed, not
 *  pushed. */
export async function loadLinkedSources(
  libraryIds: Iterable<string>,
): Promise<(LibrarySource & Pick<LibraryItemSummary, 'supporterCopy'>)[]> {
  const wanted = new Set(libraryIds);
  if (!wanted.size) return [];
  const [entities, dictionaries] = await Promise.all([libraryItems('entity'), libraryItems('dictionary')]);
  const matched = [...entities, ...dictionaries].filter((item) => wanted.has(item.id));
  return Promise.all(matched.map(async (item) => (
    item.owned ? { ...item, data: (await libraryItemData(item.kind, item.id)) ?? undefined } : item
  )));
}
