import { comparableOwnedStats } from '@/lib/portableStats';
import { bindOwnedRules, comparableOwnedTraits, comparableCondition, withNamedRules, type TraitWorld } from '@/lib/portableTraits';
import { followedLibraryId } from '@/lib/publishLinks';
import { mapGates } from '@/lib/gates';
import { keepLostTargets } from '@/lib/keptTargets';
import { galleryLinks } from '@/lib/entityImages';
import { isMediaRef } from '@/lib/mediaList';
import { comparableGallery, comparableSound, type MediaLookup } from '@/lib/libraryMedia';
import { carriedRoutine, returnedPlaces, type RoutineFields } from '@/lib/entityPresence';
import { pickToken, type VrmLookup } from '@/lib/vrmPickMatch';
import type { CommunityLink, ContentLink, Dictionary, Entity, EntityKind, EntityStart, GalleryLink, GameLocation, MediaAsset, MediaRef } from '@/types';

/** An entity or a dictionary — the two kinds of content a world copy can follow a source for. */
export type LinkableContent = Entity | Dictionary;

/**
 * A local library item, as the linking flows need to read it: what to follow, what to call it, which
 * revision it is at, and whether the signed-in author owns it. `data` is the item's content, which only
 * the synchronization pass needs.
 */
export interface LibrarySource<T extends LinkableContent = LinkableContent> {
  /** The library record's id — what `ContentLink.libraryId` names. */
  id: string;
  name: string;
  /** Changes whenever the item is saved, so a copy can tell it is behind. */
  revision: string;
  /** The signed-in author owns the item, so its saves push to their linked copies. */
  owned: boolean;
  /** The published listing behind the item, where it has one. */
  sourceId?: string;
  data?: T;
}

/**
 * The fields a world owns on its own copy. A source never writes them, and a comparison never reads them:
 * two copies that differ only here hold the same authored content.
 *
 * Placeholders are here because the world resolved them when the copy arrived — a source's own ids mean
 * nothing in this world. Bringing a source's new references across is the Connect World References step.
 * Skills and the Body pick are here because their ids name the world's own Skills and Bodies.
 */
/* eslint-disable no-restricted-syntax -- field names, not text */
const WORLD_OWNED_FIELDS = [
  'id', 'link', 'groupId', 'order', 'traitPlacement', 'statPlacement', 'locations', 'skills', 'body', 'placeholders', 'sharedPlaceholders', 'blueprints',
] as const;
/* eslint-enable no-restricted-syntax */

/** A world's location ids, for reading a source's routine mapped into that world (Q30). */
export interface RoutinePlaces {
  known: ReadonlySet<string>;
  /** The copy's connections, where the compared copy no longer carries its record. */
  connections?: Readonly<Record<string, string>>;
}

/** The location ids of `locations`, as a routine mapping reads them. */
export const routinePlacesOf = (locations: readonly Pick<GameLocation, 'id'>[]): RoutinePlaces => ({ known: new Set(locations.map((l) => l.id)) });

/** The library record fields that stamp a revision, newest meaning first. */
type RevisionStamps = Pick<CommunityLink, 'editedAt' | 'downloadedAt'> & { createdAt?: string };

/** The revision marker a copy holds against. The last save wins; a downloaded item that was never edited
 *  here holds its download, and one written before either stamp existed holds its creation. */
export function libraryRevision(record: RevisionStamps): string {
  return record.editedAt || record.downloadedAt || record.createdAt || '';
}

/** Whether `userId` owns the library item. An item that was never downloaded is the author's own; a
 *  downloaded one is theirs only when they published it, which needs them signed in to establish. */
export function libraryOwned(record: Pick<CommunityLink, 'sourceId' | 'sourceAuthorId'>, userId?: string): boolean {
  if (!record.sourceId) return true;
  return !!userId && record.sourceAuthorId === userId;
}

/** The record a copy carries once it follows `source`. `differs` marks it a local replacement at once,
 *  which is what linking an independent copy to an item it does not match produces. */
export function linkToSource(source: LibrarySource, differs = false): ContentLink {
  return {
    libraryId: source.id,
    ...(source.sourceId ? { sourceId: source.sourceId } : {}),
    sourceName: source.name,
    sourceRevision: source.revision,
    ...(differs ? { localReplacement: true } : {}),
  };
}

/**
 * The copy after an edit. A copy of an item the author owns stays Linked: the world save writes the edit
 * to the item. Any other copy becomes a local replacement, still following its source but no longer a copy
 * of it. `owned` is false when the library has not answered yet, so an unreadable library still marks.
 * Independent copies and copies already marked are returned as they are, so this is safe to run on every
 * change.
 */
export function markEdited<T extends LinkableContent>(item: T, owned = false): T {
  if (!item.link || item.link.localReplacement || owned) return item;
  return { ...item, link: { ...item.link, localReplacement: true } };
}

/** A link record to write onto one copy, keyed by the copy's own id. */
export interface LinkStamp {
  id: string;
  link: ContentLink;
}

/** The items with each stamped record written onto its copy. The same array comes back when no stamp
 *  names a copy in it. */
export function stampLinks<T extends LinkableContent>(items: T[], stamps: readonly LinkStamp[]): T[] {
  const byId = new Map(stamps.map((stamp) => [stamp.id, stamp.link]));
  if (!items.some((item) => byId.has(item.id))) return items;
  return items.map((item) => (byId.has(item.id) ? { ...item, link: byId.get(item.id) } : item));
}

/** The copy with its record cleared. The content stays exactly as it is. */
export function unlink<T extends LinkableContent>(item: T): T {
  const { link: _cleared, ...rest } = item;
  return rest as T;
}

/**
 * The copy after the library item it followed is gone.
 *
 * `libraryId`, `sourceRevision` and `reviewedRevision` all describe that item, so they go. A published
 * listing the copy also follows is a source of its own and stands. A record left naming nothing goes with
 * them, which makes the copy an independent copy. The content is never touched.
 *
 * Returns the same reference when there is no library item named, so a second run is a no-op.
 */
export function dropLibraryLink<T extends LinkableContent>(item: T): T {
  if (!followedLibraryId(item)) return item;
  const { libraryId: _gone, sourceRevision: _libraryRevision, reviewedRevision: _reviewed, ...rest } = item.link ?? {};
  return rest.sourceId ? { ...item, link: rest } : unlink(item);
}

/** Sort an object's keys so two equal payloads serialize identically whatever order they were built in. */
export const stable = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(stable);
  if (value === null || typeof value !== 'object') return value;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return entries.map(([k, v]) => [k, stable(v)]);
};

/** The item with every field the world owns removed — what is left is what its author wrote. The one
 *  list, so a comparison and a save to the library can never disagree about which fields those are. */
export function withoutWorldFields<T extends LinkableContent>(item: T): Partial<T> {
  const shed: Record<string, unknown> = { ...item };
  for (const field of WORLD_OWNED_FIELDS) delete shed[field];
  return shed as Partial<T>;
}

/** How a comparison reads Conditions: `world` is the copy's, and `named` names both sides from it first. */
interface RuleReading {
  world?: TraitWorld;
  named?: boolean;
}

/** The entity with its Conditions bound to the comparison's world, so both sides read the owners it drops (Q19). */
function boundRules(entity: Entity, { world, named }: RuleReading): Entity {
  if (!world) return entity;
  const bound = bindOwnedRules(entity, world);
  return named ? withNamedRules(bound, world) : bound;
}

/** The authored content of one item, ready to compare. Dictionary entry ids go too: every copy mints its
 *  own, so two identical books never share them. */
function authoredContent(raw: LinkableContent, reading: RuleReading, vrm?: VrmLookup, mapped = false, media?: MediaLookup): unknown {
  const item = 'entries' in raw ? raw : boundRules(raw, reading);
  const shed: Record<string, unknown> = withoutWorldFields(item);
  // `routineMatches` compares the routine; a mapped one has consumed the place references too.
  if (!('entries' in item) && item.kind) {
    delete shed.routines;
    if (mapped) delete shed.locationRefs;
  }
  // With no kind the references name a membership, and the copy's membership is the world's (Q2).
  if (!('entries' in item) && !item.kind) delete shed.locationRefs;
  // A world file read before migration still holds data strings; the library copy holds images.
  if (!('entries' in item) && item.images) shed.images = media ? galleryLinks(item) : galleryLinks(item).filter((link) => !isMediaRef(link));
  if (!('entries' in item) && (item.traits || item.traitLinks || item.images || item.enabledWhen || item.stats)) Object.assign(shed, comparableOwnedTraits(item));
  if (!('entries' in item) && item.statLinks) Object.assign(shed, comparableOwnedStats(mapGates('entity', item, comparableCondition(item))));
  // A world copy picks a store id and its library item a library id; the two match when they show the same file.
  if (!('entries' in item) && vrm) shed.vrmPick = pickToken(item.vrmPick, vrm);
  // A world copy links Media Entries and its library item embeds files; the two match when they show the same files.
  if (media && Array.isArray(shed.images)) shed.images = comparableGallery(shed.images as GalleryLink[], media);
  if (media && shed.sound) shed.sound = comparableSound(shed.sound as MediaAsset | MediaRef, media);
  if (Array.isArray(shed.entries)) {
    shed.entries = (shed.entries as { id?: string }[]).map(({ id: _entryId, ...entry }) => entry);
  }
  return stable(shed);
}

/** Starts as compare reads them: without the ids a carry mints. */
const bareStarts = (starts: readonly EntityStart[] | undefined) =>
  starts?.map(({ id: _start, schedule, ...start }) => ({ ...start, schedule: schedule.map(({ id: _row, ...row }) => row) }));

/** A routine as compare reads it: each Routine with what each Start is. */
function comparableRoutine({ routines }: RoutineFields): string {
  return JSON.stringify(stable({ routines: routines?.map((routine) => ({ ...routine, starts: bareStarts(routine.starts) })) }));
}

/** Whether two entities hold the same Routines, Starts, rows and Can Also Go, whatever ids their Starts and rows carry. */
export const sameRoutine = (a: RoutineFields, b: RoutineFields): boolean => comparableRoutine(a) === comparableRoutine(b);

/** Whether two Start lists are the same, whatever ids their Starts and rows carry. */
export const sameStarts = (a: readonly EntityStart[] | undefined, b: readonly EntityStart[] | undefined): boolean =>
  JSON.stringify(stable(bareStarts(a))) === JSON.stringify(stable(bareStarts(b)));

/** The routine `source` offers a copy of `kind`: mapped into the copy's world when `places` is given, else as stored. */
export function offeredRoutine(copy: Entity, source: Entity, kind: EntityKind, places?: RoutinePlaces): RoutineFields {
  if (!places) return source.routines ? { routines: source.routines } : {};
  return carriedRoutine(source, kind, places.connections ?? copy.link?.connections ?? {}, places.known);
}

/** Whether the copy's routine is what its source offers it. A side with no kind has no routine to compare here. */
function routineMatches(copy: LinkableContent, source: LinkableContent, reading: RuleReading, places?: RoutinePlaces): boolean {
  if ('entries' in copy || 'entries' in source || !copy.kind || !source.kind) return true;
  // Each side's Requires compares as the Enabled gate does.
  const read = (entity: Entity): Entity => {
    const bound = boundRules(entity, reading);
    return mapGates('entity', bound, comparableCondition(bound));
  };
  const held = read(copy);
  return sameRoutine(held, offeredRoutine(held, read(source), source.kind, places));
}

/** Whether the copy still holds exactly what the source holds. Names alone prove nothing, so this reads
 *  the whole authored payload. `world` is the copy's: it binds each side's trait Conditions, so an owner the
 *  world drops cannot make the two differ, and names it, since a world copy stores no names.
 *  `vrm` matches an Avatar pick across the world and library forms.
 *  `places` names the copy's world, so a routine compares as a fresh carry of the source would hold it (Q30).
 *  `media` matches gallery pictures by hash token across the world and library forms. */
export function contentMatchesSource(
  copy: LinkableContent, source: LinkableContent, world?: TraitWorld, vrm?: VrmLookup, places?: RoutinePlaces,
  media?: MediaLookup,
): boolean {
  return sameContent(copy, source, { world, named: true }, vrm, places, media);
}

function sameContent(
  copy: LinkableContent, source: LinkableContent, reading: RuleReading, vrm?: VrmLookup, places?: RoutinePlaces, media?: MediaLookup,
): boolean {
  const mapped = !!places;
  return JSON.stringify(authoredContent(copy, reading, vrm, mapped, media)) === JSON.stringify(authoredContent(source, reading, vrm, mapped, media))
    && routineMatches(copy, source, reading, places);
}

/** The world-owned fields an update keeps from the copy. The placeholder lists and the carried blueprints are
 *  absent: the source writes them, and the bind and adopt passes turn its ids into this world's. */
export const KEPT_ON_UPDATE: readonly string[] = WORLD_OWNED_FIELDS
  .filter((field) => field !== 'placeholders' && field !== 'sharedPlaceholders' && field !== 'blueprints');

/** The content of one world, as the write-back reads it. */
export interface WorldContent {
  entities: Entity[];
  dictionaries: Dictionary[];
  /** The world's locations, which a routine maps into. */
  locations?: readonly Pick<GameLocation, 'id'>[];
}

/** One copy the world save writes to the library: the copy, the owned item it follows, and the content to
 *  store there. */
export interface WriteBack {
  copy: LinkableContent;
  source: LibrarySource;
  content: LinkableContent;
  /** The copy's connections once written, where the write-back added a place to the item (Q36). */
  connections?: Record<string, string>;
}

/**
 * The copies a world save writes to the library: each one Linked to an item the author owns, not a local
 * replacement, and holding content that differs from the item. `shape` rewrites a copy as a standalone
 * library item, the same rewrite Save to Library uses, so the world's own fields never reach the item. An entity
 * then takes its places back through the inverse of its carry, so the item stays usable from every world (Q34–Q39). The copy itself is returned untouched.
 *
 * `sources` is the answer to looking up every library id the world's copies name; a copy of an item the
 * lookup did not answer, or one without content, is not written.
 */
export function planWriteBack(
  world: WorldContent, sources: LibrarySource[], shape: (copy: LinkableContent) => LinkableContent, traitWorld?: TraitWorld,
  vrm?: VrmLookup, media?: MediaLookup,
): WriteBack[] {
  const byId = new Map(sources.map((source) => [source.id, source]));
  return [...world.entities, ...world.dictionaries].flatMap((copy) => {
    const libraryId = followedLibraryId(copy);
    if (!libraryId || copy.link?.localReplacement) return [];
    const source = byId.get(libraryId);
    if (!source?.owned || !source.data) return [];
    // Compared in library form, which names what the copy's owned traits require, as the item stores them.
    // A target this world lacks stays as the item stores it, since another world may still hold it.
    const shaped = shape(copy);
    const content = 'entries' in shaped || 'entries' in source.data ? shaped : keepLostTargets(shaped, source.data, media);
    const places = world.locations && { ...routinePlacesOf(world.locations), connections: copy.link?.connections };
    // Names stay as stored, so a target renamed here reaches the item.
    if (sameContent(content, source.data, { world: traitWorld }, vrm, places, media)) return [];
    if (!places || 'entries' in content || 'entries' in source.data) return [{ copy, source, content }];
    const back = returnedPlaces(content, source.data, places.connections ?? {}, places.known);
    return [{ copy, source, content: back.item, ...(Object.keys(back.connections).length && { connections: back.connections }) }];
  });
}
