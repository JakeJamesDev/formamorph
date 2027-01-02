/**
 * The component update review: which world copies a library item has left behind, what each world may do
 * about it, and what the source changed.
 *
 * A check compares one revision marker against another. Nothing here reads the network and nothing here
 * writes: the caller applies the answers the player gives.
 */

import { formatList } from '@/i18n/formatLocale';
import { i18n } from '@/i18n/instance';
import type { ContentLinkState } from '@/lib/contentLink';
import { storedConditionText } from '@/lib/traitGates';
import { ruleText } from '@/lib/traitGateLine';
import {
  offeredRoutine, routinePlacesOf, sameStarts, withoutWorldFields, type LinkableContent,
} from '@/lib/linkedContent';
import { carriedMembership, ROUTINE_FIELDS } from '@/lib/entityPresence';
import { namedPlacesOf } from '@/lib/entityPlaces';
import type { LibraryKind } from '@/lib/librarySources';
import { playerStartLabel, unnamedLocation } from '@/lib/locationCanvas';
import type { ActionKind } from '@/lib/routineEditing';
import { routineLabel } from '@/lib/routineList';
import { chancePercent, rangeText } from '@/lib/routineTime';
import { pickLabel, pickToken, type VrmLookup } from '@/lib/vrmPickMatch';
import { placesOf } from '@/lib/positionEngine';
import { galleryLinks } from '@/lib/entityImages';
import { comparableGallery, comparableSound, type MediaLookup } from '@/lib/libraryMedia';
import { PLAYER_START } from '@/lib/playerStart';
import type {
  ContentLink, Dictionary, DictionaryEntry, EntityKind, EntityRoutine, EntityStart, GalleryLink, GameLocation, MediaAsset, MediaRef, ScheduleRow,
  Requirement, Traversable, VrmPick,
} from '@/types';

/** What one world does with the update offered to its copy. */
export type UpdateAction = 'update' | 'keep' | 'unlink';

/** One world holding a copy that is behind the source. */
export interface UpdateRow {
  /** The world holding the copy. Two worlds can hold copies of one item, so this is the row's identity. */
  worldId: string;
  worldName: string;
  /** The copy inside that world. */
  itemId: string;
  itemName: string;
  kind: LibraryKind;
  /** Linked, or a local replacement whose edits the default protects. */
  state: ContentLinkState;
}

/**
 * Whether a copy is behind `revision` and has not already answered for it.
 *
 * Keep Mine writes the reviewed revision, so the same revision does not come back. A copy with no record,
 * or one that follows a published listing rather than this library item, is not this item's to offer.
 */
export function needsReview(link: ContentLink | undefined, revision: string): boolean {
  if (!link?.libraryId || !revision) return false;
  return link.sourceRevision !== revision && link.reviewedRevision !== revision;
}

/** The action a row starts on: an unmodified copy takes the update, a local replacement keeps its edits. */
export function defaultAction(state: ContentLinkState): UpdateAction {
  return state === 'local-replacement' ? 'keep' : 'update';
}

/**
 * The dropdown for one row, in order.
 *
 * Taking the source is one operation under two names: an unmodified copy is brought up to date, while a
 * local replacement is told whose version wins. Every row can decline the revision or stop following.
 */
export function actionChoices(state: ContentLinkState): { value: UpdateAction; label: string }[] {
  return state === 'local-replacement'
    ? [
      { value: 'keep', label: i18n.t(($) => $.game.componentUpdates.actions.keepMine) },
      { value: 'update', label: i18n.t(($) => $.game.componentUpdates.actions.useAuthors) },
      { value: 'unlink', label: i18n.t(($) => $.game.componentUpdates.actions.unlink) },
    ]
    : [
      { value: 'update', label: i18n.t(($) => $.game.componentUpdates.actions.update) },
      { value: 'keep', label: i18n.t(($) => $.game.componentUpdates.actions.keepMine) },
      { value: 'unlink', label: i18n.t(($) => $.game.componentUpdates.actions.unlink) },
    ];
}

/** The word the row's chosen action reads as, for the confirmation summary. */
export function actionLabel(state: ContentLinkState, action: UpdateAction): string {
  return actionChoices(state).find((choice) => choice.value === action)?.label ?? action;
}

/** The copy after Keep Mine: the same content, holding the revision it answered for. */
export function markReviewed<T extends LinkableContent>(item: T, revision: string): T {
  if (!item.link) return item;
  return { ...item, link: { ...item.link, reviewedRevision: revision } };
}

/** The fields whose value is bytes rather than text. A comparison says whether they changed, never what
 *  they hold. */
// eslint-disable-next-line no-restricted-syntax -- field ids
const MEDIA_FIELDS = new Set(['images', 'thumbnail', 'sound', 'model']);

/** Fields a comparison never lists: the source's own world wrote them, and the update drops them. */
// eslint-disable-next-line no-restricted-syntax -- field ids
const SKIPPED_FIELDS = new Set(['entries', 'locationRefs']);

/** What a field is called on screen, or undefined when nobody labeled it. */
function knownFieldLabel(field: string): string | undefined {
  switch (field) {
    case 'name': return i18n.t(($) => $.game.componentUpdates.fields.name);
    case 'aliases': return i18n.t(($) => $.game.componentUpdates.fields.aliases);
    case 'type': return i18n.t(($) => $.game.componentUpdates.fields.type);
    case 'playerDescription': return i18n.t(($) => $.game.componentUpdates.fields.playerDescription);
    case 'aiDescription': return i18n.t(($) => $.game.componentUpdates.fields.aiDescription);
    case 'aiSummary': return i18n.t(($) => $.game.componentUpdates.fields.aiSummary);
    case 'images': return i18n.t(($) => $.game.componentUpdates.fields.images);
    case 'tags': return i18n.t(($) => $.game.componentUpdates.fields.tags);
    case 'imageTags': return i18n.t(($) => $.game.componentUpdates.fields.imageTags);
    case 'sound': return i18n.t(($) => $.game.componentUpdates.fields.sound);
    case 'model': return i18n.t(($) => $.game.componentUpdates.fields.model);
    case 'description': return i18n.t(($) => $.game.componentUpdates.fields.description);
    case 'enabled': return i18n.t(($) => $.game.componentUpdates.fields.enabled);
    case 'thumbnail': return i18n.t(($) => $.game.componentUpdates.fields.thumbnail);
    case 'vrmPick': return i18n.t(($) => $.game.componentUpdates.fields.vrmPick);
    default: return undefined;
  }
}

/** A field's label; a field nobody labeled reads as its own name in words: `scanDepth` reads Scan Depth. */
function fieldLabel(field: string): string {
  const known = knownFieldLabel(field);
  if (known) return known;
  const spaced = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** One field's value as a line of text. Media reports its size, never its bytes. */
export function formatValue(field: string, value: unknown): string {
  if (value === undefined || value === null || value === '') return notSet();
  if (MEDIA_FIELDS.has(field)) {
    if (Array.isArray(value)) return i18n.t(($) => $.game.componentUpdates.images, { count: value.length });
    return i18n.t(($) => $.game.componentUpdates.set);
  }
  return valueText(value);
}

const notSet = (): string => i18n.t(($) => $.game.componentUpdates.notSet);

/** A text field's value as a line of text. */
function valueText(value: unknown): string {
  if (value === undefined || value === null || value === '') return notSet();
  if (typeof value === 'boolean') return value ? i18n.t(($) => $.game.componentUpdates.on) : i18n.t(($) => $.game.componentUpdates.off);
  if (Array.isArray(value)) return value.length ? formatList(value.map(String), 'unit') : notSet();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** One field, with what this world holds and what the source offers. */
export interface FieldChange {
  field: string;
  label: string;
  current: string;
  incoming: string;
}

/** One dictionary entry, on whichever side has it. */
export interface EntryChange {
  /** What matches the two sides: the entry's name, or its keywords where it has no name. */
  key: string;
  label: string;
  current?: string;
  incoming?: string;
}

/** What the source changed, ready to draw. Changed comes first; unchanged sits behind a disclosure. */
export interface ContentDiff {
  changed: FieldChange[];
  unchanged: FieldChange[];
  addedEntries: EntryChange[];
  removedEntries: EntryChange[];
  changedEntries: EntryChange[];
  unchangedEntries: EntryChange[];
}

/** What a dictionary entry is matched on across two copies. Ids are minted per copy and never match. */
function entryIdentity(entry: DictionaryEntry): string {
  const name = entry.name?.trim();
  if (name) return name.toLowerCase();
  return (entry.key ?? []).join(', ').toLowerCase();
}

/** One entry's content, for telling a changed entry from an unchanged one. */
function entryBody(entry: DictionaryEntry): string {
  const { id: _minted, ...rest } = entry;
  return JSON.stringify(rest);
}

/** The entry's value, as the comparison shows it. */
function entryText(entry: DictionaryEntry): string {
  return entry.value?.trim() || notSet();
}

/** The entry's heading: its name, or the keywords that stand in for one. */
function entryLabel(entry: DictionaryEntry): string {
  return entry.name?.trim() || (entry.key?.length ? formatList(entry.key, 'unit') : '') || i18n.t(($) => $.game.componentUpdates.untitledEntry);
}

/**
 * Pair the two sides' entries by identity, in order.
 *
 * Duplicate names are allowed, so an identity can name several entries: they pair off in the order each
 * side lists them, and whatever is left over on one side is an addition or a removal.
 */
function pairEntries(current: DictionaryEntry[], incoming: DictionaryEntry[]): {
  added: EntryChange[]; removed: EntryChange[]; changed: EntryChange[]; unchanged: EntryChange[];
} {
  const queued = new Map<string, DictionaryEntry[]>();
  for (const entry of current) {
    const key = entryIdentity(entry);
    queued.set(key, [...(queued.get(key) ?? []), entry]);
  }

  const added: EntryChange[] = [];
  const changed: EntryChange[] = [];
  const unchanged: EntryChange[] = [];
  for (const entry of incoming) {
    const key = entryIdentity(entry);
    const held = queued.get(key)?.shift();
    if (!held) {
      added.push({ key, label: entryLabel(entry), incoming: entryText(entry) });
      continue;
    }
    const row = { key, label: entryLabel(entry), current: entryText(held), incoming: entryText(entry) };
    if (entryBody(held) === entryBody(entry)) unchanged.push(row);
    else changed.push(row);
  }

  const removed = [...queued.values()].flat()
    .map((entry) => ({ key: entryIdentity(entry), label: entryLabel(entry), current: entryText(entry) }));
  return { added, removed, changed, unchanged };
}

const NO_LOOKUP: VrmLookup = { world: new Map(), library: new Map() };

const ROUTINE_FIELD_SET = new Set<string>(ROUTINE_FIELDS);

/** The routine rows a routine with a name of its own prefixes with that name. */
type RoutineRowKey = 'name' | 'starts' | 'requires' | 'traversable';

/** One schedule row in words: its hours, its action and its places. */
function rowText(row: ScheduleRow, nameOf: (id: string) => string): string {
  const time = row.time === 'allDay' ? i18n.t(($) => $.game.componentUpdates.allDay) : rangeText(row.time);
  const { action } = row;
  const places = formatList(placesOf(action).map(nameOf), 'unit');
  const doing = actionText(action.kind, places);
  return row.strict ? i18n.t(($) => $.game.componentUpdates.scheduleRowLocked, { time, doing }) : i18n.t(($) => $.game.componentUpdates.scheduleRow, { time, doing });
}

/** A schedule action in words, at its places. */
function actionText(kind: ActionKind, places: string): string {
  switch (kind) {
    case 'away': return i18n.t(($) => $.game.componentUpdates.rowAction.away);
    case 'patrol': return i18n.t(($) => $.game.componentUpdates.rowAction.patrol, { places });
    case 'stay': return i18n.t(($) => $.game.componentUpdates.rowAction.stay, { places });
    case 'wander': return i18n.t(($) => $.game.componentUpdates.rowAction.wander, { places });
  }
}

/** Each Start on a line, its place and, for a Unique entity with more than one, its chance, then its rows indented. */
function startsText(starts: readonly EntityStart[] | undefined, kind: EntityKind, nameOf: (id: string) => string): string {
  if (!starts?.length) return notSet();
  const weights = starts.map((s) => s.weight);
  return starts.map((start, i) => {
    const place = nameOf(start.place);
    const head = kind === 'unique' && starts.length > 1
      ? i18n.t(($) => $.game.componentUpdates.startChance, { n: i + 1, place, chance: chancePercent(start.weight, weights) })
      : i18n.t(($) => $.game.componentUpdates.start, { n: i + 1, place });
    const rows = start.schedule.map((row) => `\n  ${rowText(row, nameOf)}`).join('');
    return `${head}${rows}`;
  }).join('\n');
}

const traversableText = (value: Traversable | undefined, nameOf: (id: string) => string): string =>
  (value === 'anywhere' ? i18n.t(($) => $.game.componentUpdates.anywhere) : valueText(value?.map(nameOf)));

/** A Routine's Requires as text, in the editor's words by the names the copy stores; "Always" with no Requirements. */
const requiresText = (requirements: readonly Requirement[] | undefined): string =>
  (requirements?.length ? ruleText(requirements.map((requirement) => requirement.all.map((condition) => storedConditionText(condition)))) : i18n.t(($) => $.game.componentUpdates.always));

/**
 * The routine rows of an entity with a kind: what the copy holds against what an update would write, the source's
 * routine mapped into the copy's world through `locations` (Q30). Undefined for a dictionary or an entity with no kind.
 */
function routineChanges(
  copy: LinkableContent, source: LinkableContent, locations: readonly Pick<GameLocation, 'id' | 'name'>[] | undefined,
): { row: FieldChange; same: boolean }[] | undefined {
  if ('entries' in copy || 'entries' in source) return undefined;
  const kind = source.kind ?? copy.kind;
  if (!kind) return undefined;
  const byId = new Map((locations ?? []).map((l) => [l.id, l.name]));
  const nameOf = (id: string) => (id === PLAYER_START ? playerStartLabel() : byId.get(id) || unnamedLocation());
  const offered = source.kind ? offeredRoutine(copy, source, source.kind, locations && routinePlacesOf(locations)) : {};
  const held = copy.routines ?? [];
  const offers = offered.routines ?? [];
  const rows: { row: FieldChange; same: boolean }[] = [];
  // At most one ungated Routine a side, of one id and name, reads with no Routine name on the rows (Q30).
  const lone = held.length <= 1 && offers.length <= 1 && [...held, ...offers].every((r) => !r.requires?.length)
    && (!held.length || !offers.length || (held[0].id === offers[0].id && held[0].name === offers[0].name));
  const pairs = [
    ...offers.map((routine, i) => ({
      id: routine.id, name: routineLabel(routine, i), held: held.find((r) => r.id === routine.id), offers: routine as EntityRoutine | undefined,
    })),
    ...held.flatMap((routine, i) => (offers.some((o) => o.id === routine.id) ? []
      : [{ id: routine.id, name: routineLabel(routine, i), held: routine as EntityRoutine | undefined, offers: undefined }])),
  ];
  // Author order is priority (Q9), so a reorder of the Routines both sides hold is a row of its own.
  const shared = (list: readonly EntityRoutine[], other: readonly EntityRoutine[]) => list.filter((r) => other.some((o) => o.id === r.id));
  const orderOf = (list: readonly EntityRoutine[], other: readonly EntityRoutine[]) =>
    shared(list, other).map((r) => routineLabel(r, list.indexOf(r))).join(', ');
  if (shared(held, offers).map((r) => r.id).join() !== shared(offers, held).map((r) => r.id).join()) {
    rows.push({ row: { field: 'routines/order', label: i18n.t(($) => $.game.componentUpdates.rows.routineOrder), current: orderOf(held, offers), incoming: orderOf(offers, held) }, same: false });
  }
  for (const pair of pairs) {
    const { name } = pair;
    // eslint-disable-next-line i18next/no-literal-string -- diff field path, not text
    const field = (key: RoutineRowKey) => (lone ? key : `routines/${pair.id}/${key}`);
    const label = (text: string) => (lone ? text : i18n.t(($) => $.game.componentUpdates.rows.ofRoutine, { routine: name, label: text }));
    if (!lone && pair.held?.name !== pair.offers?.name) {
      rows.push({
        row: { field: field('name'), label: label(i18n.t(($) => $.game.componentUpdates.rows.name)), current: valueText(pair.held?.name), incoming: valueText(pair.offers?.name) },
        same: false,
      });
    }
    rows.push({
      row: { field: field('starts'), label: label(i18n.t(($) => $.game.componentUpdates.rows.starts)), current: startsText(pair.held?.starts, kind, nameOf), incoming: startsText(pair.offers?.starts, kind, nameOf) },
      same: !!pair.held && !!pair.offers && sameStarts(pair.held.starts, pair.offers.starts),
    });
    if (!lone) {
      const current = requiresText(pair.held?.requires);
      const incoming = requiresText(pair.offers?.requires);
      rows.push({ row: { field: field('requires'), label: label(i18n.t(($) => $.game.componentUpdates.rows.requires)), current, incoming }, same: !!pair.held && !!pair.offers && current === incoming });
    }
    if (kind === 'unique') {
      rows.push({
        row: {
          field: field('traversable'), label: label(i18n.t(($) => $.game.componentUpdates.rows.canAlsoGo)),
          current: traversableText(pair.held?.traversable, nameOf), incoming: traversableText(pair.offers?.traversable, nameOf),
        },
        same: !!pair.held && !!pair.offers && JSON.stringify(pair.held.traversable) === JSON.stringify(pair.offers.traversable),
      });
    }
  }
  // A kind change moves the copy between a location list and a routine (Q33), so the list shows too.
  if (!copy.kind !== !source.kind) {
    const member = copy.kind ? [] : namedPlacesOf(copy);
    const places = locations && routinePlacesOf(locations);
    const taken = source.kind || !places ? [] : carriedMembership(source, copy.link?.connections ?? {}, places.known);
    // One Routine's rows read Starts, Locations, Can Also Go.
    rows.splice(lone ? 1 : rows.length, 0, {
      // eslint-disable-next-line i18next/no-literal-string -- diff field id, not text
      row: { field: 'locations', label: i18n.t(($) => $.game.componentUpdates.rows.locations), current: valueText(member.map(nameOf)), incoming: valueText(taken.map(nameOf)) },
      same: false,
    });
  }
  return rows;
}

/**
 * What this world's copy holds against what the source offers.
 *
 * Only authored content is compared. The fields a world owns — where the copy sits, what it connects to —
 * are the world's own and are never the source's to change, so two copies differing only there compare
 * equal.
 */
export function diffContent(
  copy: LinkableContent, source: LinkableContent, vrm: VrmLookup = NO_LOOKUP, locations?: readonly Pick<GameLocation, 'id' | 'name'>[],
  media?: MediaLookup,
): ContentDiff {
  // Gallery pictures compare by hash token, so a linked copy and its embedded source read the same.
  const sameImages = (a: unknown, b: unknown) => (media
    ? JSON.stringify(comparableGallery(galleryLinks({ images: a as GalleryLink[] }), media))
      === JSON.stringify(comparableGallery(galleryLinks({ images: b as GalleryLink[] }), media))
    : JSON.stringify(a ?? null) === JSON.stringify(b ?? null));
  // A sound compares by hash token too.
  const sameSound = (a: unknown, b: unknown) => (media
    ? comparableSound(a as MediaAsset | MediaRef | undefined, media) === comparableSound(b as MediaAsset | MediaRef | undefined, media)
    : JSON.stringify(a ?? null) === JSON.stringify(b ?? null));
  const held = withoutWorldFields(copy) as Record<string, unknown>;
  const offered = withoutWorldFields(source) as Record<string, unknown>;
  const routine = routineChanges(copy, source, locations);
  const fields = [...new Set([...Object.keys(held), ...Object.keys(offered)])]
    .filter((field) => !SKIPPED_FIELDS.has(field) && !(routine && ROUTINE_FIELD_SET.has(field)))
    .sort();

  const changed: FieldChange[] = [];
  const unchanged: FieldChange[] = [];
  for (const field of fields) {
    // The pick names an Avatar by id, in the world's form on one side and the library's on the other.
    const pick = field === 'vrmPick';
    const row = {
      field,
      label: fieldLabel(field),
      current: pick ? pickLabel(held[field] as VrmPick | undefined, vrm) : formatValue(field, held[field]),
      incoming: pick ? pickLabel(offered[field] as VrmPick | undefined, vrm) : formatValue(field, offered[field]),
    };
    const same = pick
      ? pickToken(held[field] as VrmPick | undefined, vrm) === pickToken(offered[field] as VrmPick | undefined, vrm)
      : field === 'images' ? sameImages(held[field], offered[field])
      : field === 'sound' ? sameSound(held[field], offered[field])
      : JSON.stringify(held[field] ?? null) === JSON.stringify(offered[field] ?? null);
    (same ? unchanged : changed).push(row);
  }
  for (const { row, same } of routine ?? []) (same ? unchanged : changed).push(row);

  const entries = 'entries' in copy || 'entries' in source
    ? pairEntries((copy as Dictionary).entries ?? [], (source as Dictionary).entries ?? [])
    : { added: [], removed: [], changed: [], unchanged: [] };

  return {
    changed,
    unchanged,
    addedEntries: entries.added,
    removedEntries: entries.removed,
    changedEntries: entries.changed,
    unchangedEntries: entries.unchanged,
  };
}

/** Whether a comparison found anything the source changed. */
export function diffHasChanges(diff: ContentDiff): boolean {
  return !!(diff.changed.length || diff.addedEntries.length
    || diff.removedEntries.length || diff.changedEntries.length);
}
