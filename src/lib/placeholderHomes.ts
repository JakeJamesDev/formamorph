import { randomUUID } from '@/lib/uuid';
import { ancestors } from './ancestors';
import {
  mapChipTexts, mapPins, placeholderValueTexts, readChipTexts, readPins,
  type ChipRecordKind, type ChipRecords, type PinRecordKind, type PinRecords,
} from './chipFields';
import { buildTree, flattenTree } from './groupTree';
import {
  absorbPlaceholders, collectUsedPlaceholders, pinRepointer, remapPlaceholderIds, remapValuePins, remintPlaceholderDef,
  SHARED_PATH_SEP,
} from './placeholders';
import { holderOf, ownedDescendants } from './placeholderTree';
import type {
  Dictionary, Entity, EntityGroup, Item, Placeholder, PlaceholderGroup,
} from '@/types';

/**
 * Where a placeholder lives. A world keeps four kinds of list: its own shared placeholders, and the ones
 * an entity, an item or a dictionary book carries as its own. Every reader sees one combined view; a write goes to
 * the list that holds the id.
 */
export type PlaceholderHome =
  | { kind: 'world' }
  | { kind: 'entity'; ownerId: string }
  | { kind: 'item'; ownerId: string }
  | { kind: 'dictionary'; ownerId: string };

/** The kinds of record that carry a placeholder list of their own. */
export type PlaceholderOwnerKind = Exclude<PlaceholderHome['kind'], 'world'>;

/** The world slices the combined view reads. Each is optional: world JSON is hand-editable. */
export interface PlaceholderHomesWorld {
  placeholders?: Placeholder[];
  entities?: Entity[];
  entityGroups?: EntityGroup[];
  items?: Item[];
  dictionaries?: Dictionary[];
  /** The folders the tab and the chip menus sort the shared placeholders by. */
  placeholderGroups?: PlaceholderGroup[];
}

/** A record that carries a placeholder list of its own. */
type PlaceholderOwner = { id: string; placeholders?: Placeholder[] };
type NamedOwner = PlaceholderOwner & { name: string };

/** The lists a write can land on, as the slices a caller writes back. A drop that moved a folder
 *  carries the folders too; absent, they are untouched. */
export interface PlaceholderSlices {
  placeholders: Placeholder[];
  entities: Entity[];
  items: Item[];
  dictionaries: Dictionary[];
  placeholderGroups?: PlaceholderGroup[];
}

/** The entity, item or book a scoped placeholder belongs to, as a name surface reads it: `Molly › Eyes`. */
export interface PlaceholderOwnerRef {
  kind: PlaceholderOwnerKind;
  id: string;
  name: string;
}

/** Placeholder id → its owner, for every scoped placeholder a world has. A shared one has no entry. */
export type PlaceholderOwners = ReadonlyMap<string, PlaceholderOwnerRef>;

export const NO_OWNERS: PlaceholderOwners = new Map();

const WORLD: PlaceholderHome = { kind: 'world' };
const EMPTY: Placeholder[] = [];
// eslint-disable-next-line no-restricted-syntax -- owner kind ids, not text
const OWNER_KINDS: readonly PlaceholderOwnerKind[] = ['entity', 'item', 'dictionary'];

/** The records of one owner kind. */
const ownersOf = (world: PlaceholderHomesWorld, kind: PlaceholderOwnerKind): readonly NamedOwner[] =>
  (kind === 'entity' ? world.entities : kind === 'item' ? world.items : world.dictionaries) ?? [];

/** True when two homes name the same list. */
export const sameHome = (a: PlaceholderHome, b: PlaceholderHome): boolean =>
  a.kind === b.kind && (a.kind === 'world' || b.kind === 'world' || a.ownerId === b.ownerId);

const cache = new WeakMap<PlaceholderHomesWorld, { deps: unknown[]; result: Placeholder[] }>();
const ownersCache = new WeakMap<PlaceholderHomesWorld, { deps: unknown[]; result: PlaceholderOwners }>();

/** True when both lists hold the same items, by identity, in the same order. */
export function sameElements<T>(a: readonly T[], b: readonly T[]): boolean {
  return a === b || (a.length === b.length && a.every((p, i) => p === b[i]));
}

/** Entities as the Entities tab orders them, walked through the generic tree so this module and the
 *  entity tree never import each other. */
const entitiesInTreeOrder = (groups: EntityGroup[], entities: Entity[]): Entity[] =>
  flattenTree(buildTree(groups, entities)).flatMap((n) => (n.leaf ? [n.leaf] : []));

/**
 * Every placeholder a world can resolve: the world's own list, then each entity's in tree order, then each
 * item's, then each book's in book order. The same world object answers with the same array while its slices are unchanged,
 * and a world where nothing but the world list carries placeholders answers with that list itself.
 */
export function allPlaceholders(world: PlaceholderHomesWorld): Placeholder[] {
  const deps = [world.placeholders, world.entities, world.entityGroups, world.items, world.dictionaries];
  const hit = cache.get(world);
  if (hit && hit.deps.every((d, i) => d === deps[i])) return hit.result;
  const carries = (owners: readonly PlaceholderOwner[] = []) => owners.some((o) => o.placeholders?.length);
  // The tree walk is only worth building once something outside the world list carries a placeholder.
  const scoped = !carries(world.entities) && !carries(world.items) && !carries(world.dictionaries) ? [] : [
    ...entitiesInTreeOrder(world.entityGroups ?? [], world.entities ?? []).flatMap((e) => e.placeholders ?? []),
    ...(world.items ?? []).flatMap((i) => i.placeholders ?? []),
    ...(world.dictionaries ?? []).flatMap((b) => b.placeholders ?? []),
  ];
  const result = scoped.length ? [...(world.placeholders ?? []), ...scoped] : world.placeholders ?? EMPTY;
  cache.set(world, { deps, result });
  return result;
}

/**
 * Who owns each scoped placeholder. The same world object answers with the same map while its entities,
 * items and books are unchanged, and a world with nothing scoped answers with the one shared empty map.
 */
export function placeholderOwners(world: PlaceholderHomesWorld): PlaceholderOwners {
  const deps = [world.entities, world.items, world.dictionaries];
  const hit = ownersCache.get(world);
  if (hit && hit.deps.every((d, i) => d === deps[i])) return hit.result;
  const map = new Map<string, PlaceholderOwnerRef>();
  for (const kind of OWNER_KINDS) {
    for (const o of ownersOf(world, kind)) for (const p of o.placeholders ?? []) map.set(p.id, { kind, id: o.id, name: o.name });
  }
  const result = map.size ? map : NO_OWNERS;
  ownersCache.set(world, { deps, result });
  return result;
}

/** True when two owner maps say the same thing — what lets a memo keep its instance across a keystroke. */
export function sameOwners(a: PlaceholderOwners, b: PlaceholderOwners): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const [id, owner] of a) {
    const other = b.get(id);
    if (!other || other.kind !== owner.kind || other.id !== owner.id || other.name !== owner.name) return false;
  }
  return true;
}

/** The list a home names; empty for an owner the world does not have. */
export function placeholderList(world: PlaceholderHomesWorld, home: PlaceholderHome): Placeholder[] {
  if (home.kind === 'world') return world.placeholders ?? EMPTY;
  return ownersOf(world, home.kind).find((o) => o.id === home.ownerId)?.placeholders ?? EMPTY;
}

/** Joined pools by owned list, then shared list — so a pool keeps its identity across a keystroke. */
const carriedCache = new WeakMap<Placeholder[], WeakMap<Placeholder[], Placeholder[]>>();

/** An off-world item's whole pool: the placeholders it owns, then the shared ones it carries for its chips.
 *  The same two lists always give the same array. */
export function carriedPlaceholders(item: { placeholders?: Placeholder[]; sharedPlaceholders?: Placeholder[] }): Placeholder[] {
  const owned = item.placeholders ?? EMPTY;
  const shared = item.sharedPlaceholders;
  if (!shared?.length) return owned;
  let byShared = carriedCache.get(owned);
  if (!byShared) carriedCache.set(owned, (byShared = new WeakMap()));
  let pool = byShared.get(shared);
  if (!pool) byShared.set(shared, (pool = [...owned, ...shared]));
  return pool;
}

/** Placeholder id → the list holding it, for every placeholder the world has. */
export function placeholderHomeIndex(world: PlaceholderHomesWorld): ReadonlyMap<string, PlaceholderHome> {
  const out = new Map<string, PlaceholderHome>();
  for (const p of world.placeholders ?? []) out.set(p.id, WORLD);
  for (const kind of OWNER_KINDS) {
    for (const o of ownersOf(world, kind)) for (const p of o.placeholders ?? []) out.set(p.id, { kind, ownerId: o.id });
  }
  return out;
}

/** The entity, item or book `id` names, as an owner reference; undefined when the world has none. */
export function placeholderOwnerRef(world: PlaceholderHomesWorld, id: string): PlaceholderOwnerRef | undefined {
  for (const kind of OWNER_KINDS) {
    const owner = ownersOf(world, kind).find((o) => o.id === id);
    if (owner) return { kind, id: owner.id, name: owner.name };
  }
  return undefined;
}

/** Split a whole pool written back to an off-world item into the lists it was read from: an id the item
 *  carried as shared stays shared, so it stays shared on export; everything else is the item's own. */
export function splitCarriedPlaceholders<T extends { placeholders?: Placeholder[]; sharedPlaceholders?: Placeholder[] }>(
  item: T, next: Placeholder[],
): T {
  const sharedIds = new Set((item.sharedPlaceholders ?? []).map((p) => p.id));
  const owned = next.filter((p) => !sharedIds.has(p.id));
  const shared = next.filter((p) => sharedIds.has(p.id));
  const { placeholders: _owned, sharedPlaceholders: _shared, ...rest } = item;
  // The spread keeps every other field, so the shape is T again; only the two lists moved.
  return {
    ...rest,
    ...(owned.length ? { placeholders: owned } : {}),
    ...(shared.length ? { sharedPlaceholders: shared } : {}),
  } as T;
}

/** The shared placeholders an off-world `item` has to carry beside `owned`: everything its Chip Fields, its
 *  Pins and the owned records reach in `available` that is not the item's own. */
export function sharedPlaceholdersUsed(
  item: Entity | Dictionary, owned: readonly Placeholder[], available: Placeholder[],
): Placeholder[] {
  const ownedIds = new Set(owned.map((p) => p.id));
  const book = 'entries' in item;
  const texts = book ? item.entries.flatMap((entry) => readChipTexts('entry', entry)) : readChipTexts('entity', item);
  const pins = [...(book ? [] : readPins('entity', item)), ...owned.flatMap((p) => readPins('placeholder', p))];
  const reached = collectUsedPlaceholders(
    [...texts, ...owned.flatMap(placeholderValueTexts), ...pins.map((pin) => pin.value)],
    available,
    pins.map((pin) => pin.placeholderId),
  );
  return reached.filter((p) => !ownedIds.has(p.id));
}

/** The list holding `id`, or null when no list does. */
export function placeholderHome(world: PlaceholderHomesWorld, id: string): PlaceholderHome | null {
  if ((world.placeholders ?? []).some((p) => p.id === id)) return WORLD;
  for (const kind of OWNER_KINDS) {
    const owner = ownersOf(world, kind).find((o) => (o.placeholders ?? []).some((p) => p.id === id));
    if (owner) return { kind, ownerId: owner.id };
  }
  return null;
}

/** The record with `list` as its placeholders; an empty list drops the field rather than leaving `[]`. */
function withList<T extends PlaceholderOwner>(record: T, list: Placeholder[]): T {
  const { placeholders: _drop, ...rest } = record;
  // The spread keeps every other field, so the shape is T again; only the key set moved.
  return (list.length ? { ...rest, placeholders: list } : rest) as T;
}

/** `owners` with each record's list replaced by `next(owner, list)`. A record whose list comes back the
 *  same keeps its identity, and so does the array when no record changed. */
function mapOwnerLists<T extends PlaceholderOwner>(
  owners: T[], next: (owner: T, list: Placeholder[]) => Placeholder[],
): T[] {
  let changed = false;
  const mapped = owners.map((owner) => {
    const before = owner.placeholders ?? EMPTY;
    const after = next(owner, before);
    if (after === before || sameElements(before, after)) return owner;
    changed = true;
    return withList(owner, after);
  });
  return changed ? mapped : owners;
}

/**
 * Where a create lands: the home the caller names; else, for a placeholder born owned (a part typed into a
 * parent placeholder's value), the list its parent placeholder lives in; else the world list. A named owner the world no longer
 * has falls back to the world list rather than dropping the placeholder.
 */
export function placeholderHomeFor(
  world: PlaceholderHomesWorld, placeholder: Placeholder, home?: PlaceholderHome,
): PlaceholderHome {
  const known = (h: PlaceholderHome) => h.kind === 'world' || ownersOf(world, h.kind).some((o) => o.id === h.ownerId);
  if (home && known(home)) return home;
  return (placeholder.ownerId && placeholderHome(world, placeholder.ownerId)) || WORLD;
}

/**
 * Route a whole combined list back to the lists that hold each id, keeping the combined order within each.
 * An id no list holds yet lands beside the record before it (a duplicate is inserted right after its
 * source), or on the world list when nothing precedes it. An owned placeholder follows its parent placeholder: where a
 * row sits and what it belongs to live in one list, so a drop that makes one placeholder a part of another
 * moves it beside the parent placeholder. Every unchanged slice keeps its identity.
 */
export function scatterPlaceholders(world: PlaceholderHomesWorld, combined: readonly Placeholder[]): PlaceholderSlices {
  const homeOf = placeholderHomeIndex(world);
  const byId = new Map(combined.map((p) => [p.id, p]));
  const resolve = (p: Placeholder, fallback: PlaceholderHome): PlaceholderHome => {
    const top = ancestors(p.id, (id) => holderOf(combined, byId.get(id)!)).pop() ?? p.id;
    return homeOf.get(top) ?? fallback;
  };

  const worldList: Placeholder[] = [];
  // Owner ids are unique across kinds, so one map holds every owner's list.
  const ownerLists = new Map<string, Placeholder[]>();
  let previous: PlaceholderHome = WORLD;
  for (const p of combined) {
    const home = resolve(p, previous);
    previous = home;
    if (home.kind === 'world') { worldList.push(p); continue; }
    const list = ownerLists.get(home.ownerId);
    if (list) list.push(p); else ownerLists.set(home.ownerId, [p]);
  }
  const current = world.placeholders ?? EMPTY;
  const owned = (o: PlaceholderOwner) => ownerLists.get(o.id) ?? EMPTY;
  return {
    placeholders: sameElements(current, worldList) ? current : worldList,
    entities: mapOwnerLists(world.entities ?? [], owned),
    items: mapOwnerLists(world.items ?? [], owned),
    dictionaries: mapOwnerLists(world.dictionaries ?? [], owned),
  };
}

/**
 * Apply `change` to the list of whichever owner holds `id`. Returns `owners` itself when no owner holds
 * the id or the change returns the list untouched, so a setter can bail out of a render.
 */
export function mapListHolding<T extends PlaceholderOwner>(
  owners: T[], id: string, change: (list: Placeholder[]) => Placeholder[],
): T[] {
  const index = owners.findIndex((o) => (o.placeholders ?? []).some((p) => p.id === id));
  if (index === -1) return owners;
  const before = owners[index].placeholders ?? EMPTY;
  const after = change(before);
  if (after === before) return owners;
  return owners.map((o, i) => (i === index ? withList(o, after) : o));
}

/** Every slice with `change` applied to each placeholder, whichever list holds it. A list where no
 *  placeholder changed keeps its identity, and so does the record and array around it. */
export function mapAllPlaceholders(world: PlaceholderHomesWorld, change: (placeholder: Placeholder) => Placeholder): PlaceholderSlices {
  const mapList = (list: Placeholder[]) => {
    const next = list.map(change);
    return sameElements(list, next) ? list : next;
  };
  return {
    placeholders: mapList(world.placeholders ?? EMPTY),
    entities: mapOwnerLists(world.entities ?? [], (_o, list) => mapList(list)),
    items: mapOwnerLists(world.items ?? [], (_o, list) => mapList(list)),
    dictionaries: mapOwnerLists(world.dictionaries ?? [], (_o, list) => mapList(list)),
  };
}

/** Every slice with the given ids removed from whichever list holds them. Unchanged slices keep identity. */
export function withoutPlaceholders(world: PlaceholderHomesWorld, ids: ReadonlySet<string>): PlaceholderSlices {
  const keep = (list: Placeholder[]) => (list.some((p) => ids.has(p.id)) ? list.filter((p) => !ids.has(p.id)) : list);
  return {
    placeholders: keep(world.placeholders ?? EMPTY),
    entities: mapOwnerLists(world.entities ?? [], (_o, list) => keep(list)),
    items: mapOwnerLists(world.items ?? [], (_o, list) => keep(list)),
    dictionaries: mapOwnerLists(world.dictionaries ?? [], (_o, list) => keep(list)),
  };
}

/** The world's slices as they stand. */
const currentSlices = (world: PlaceholderHomesWorld): PlaceholderSlices => ({
  placeholders: world.placeholders ?? EMPTY, entities: world.entities ?? [], items: world.items ?? [], dictionaries: world.dictionaries ?? [],
});

/** `slices` with `change` over the list of the owner `home` names. */
function withOwnerList(
  slices: PlaceholderSlices, home: Exclude<PlaceholderHome, { kind: 'world' }>, change: (list: Placeholder[]) => Placeholder[],
): PlaceholderSlices {
  const swap = <T extends PlaceholderOwner>(owners: T[]) => mapOwnerLists(owners, (o, list) => (o.id === home.ownerId ? change(list) : list));
  if (home.kind === 'entity') return { ...slices, entities: swap(slices.entities) };
  if (home.kind === 'item') return { ...slices, items: swap(slices.items) };
  return { ...slices, dictionaries: swap(slices.dictionaries) };
}

/**
 * Move one placeholder into the list `home` names, id kept, so no chip re-aims. What it owns goes with it
 * (an owned row lives beside its parent placeholder), and the moved one is released from any parent placeholder of its own: its
 * parent keeps the value, which now draws it as a shared row. A move to the list it already lives in, of an
 * id no list holds, or to an owner the world lacks changes nothing; unchanged slices keep identity.
 */
export function movePlaceholderHome(world: PlaceholderHomesWorld, id: string, home: PlaceholderHome): PlaceholderSlices {
  const current = currentSlices(world);
  const from = placeholderHome(world, id);
  if (!from || sameHome(from, home)) return current;
  const known = home.kind === 'world' || ownersOf(world, home.kind).some((o) => o.id === home.ownerId);
  if (!known) return current;
  const all = allPlaceholders(world);
  const record = all.find((p) => p.id === id);
  if (!record) return current;
  // A folder is the world list's own, so a record leaving that list leaves its folder too.
  const { ownerId: _released, groupId: _ungrouped, ...root } = record;
  const moving = [root, ...ownedDescendants(all, id)];
  const stripped = withoutPlaceholders(world, new Set(moving.map((p) => p.id)));
  if (home.kind === 'world') return { ...stripped, placeholders: [...stripped.placeholders, ...moving] };
  return withOwnerList(stripped, home, (list) => [...list, ...moving]);
}

/** Every slice with the list `home` names replaced by `list`. Unchanged slices keep identity. */
export function withPlaceholderList(world: PlaceholderHomesWorld, home: PlaceholderHome, list: Placeholder[]): PlaceholderSlices {
  const current = currentSlices(world);
  if (home.kind === 'world') return sameElements(current.placeholders, list) ? current : { ...current, placeholders: list };
  return withOwnerList(current, home, () => list);
}

/** The def with every reference in it re-aimed through `idMap`: a chip in a value or a reworded value, its
 *  `ownerId`, and the segments of a shared-weight key below the root (the root is one of the def's own value
 *  ids). A chip at something the map does not name is left as written. Value pins are settled by
 *  `remapValuePins`, which needs the new target's values and so runs once the whole list exists. */
export function remapPlaceholderRefs(p: Placeholder, idMap: Record<string, string>): Placeholder {
  const text = (t: string) => remapPlaceholderIds(t, idMap);
  const next = mapChipTexts('copy', mapChipTexts('placeholder', p, text), text);
  const ownerId = p.ownerId && (idMap[p.ownerId] ?? p.ownerId);
  const sharedWeights = p.sharedWeights && Object.fromEntries(
    Object.entries(p.sharedWeights).map(([key, map]) => {
      const [root, ...under] = key.split(SHARED_PATH_SEP);
      return [[root, ...under.map((id) => idMap[id] ?? id)].join(SHARED_PATH_SEP), map] as const;
    }),
  );
  const moved = !!sharedWeights && Object.keys(p.sharedWeights!).some((key) => !(key in sharedWeights));
  if (ownerId === p.ownerId && !moved) return next;
  return { ...next, ...(ownerId ? { ownerId } : {}), ...(sharedWeights ? { sharedWeights } : {}) };
}

/** Each value's new id on a re-minted list, which keeps both the placeholders and their values in order. */
function remintedValueIds(before: readonly Placeholder[], after: readonly Placeholder[]): Record<string, string> {
  const ids: Record<string, string> = {};
  before.forEach((p, i) => (p.values ?? []).forEach((v, j) => {
    const next = after[i]?.values[j];
    if (next) ids[v.id] = next.id;
  }));
  return ids;
}

/**
 * A copy of a scoped list for a duplicated owner: every def gets a fresh id, its values fresh ids and
 * placements (see `remintPlaceholderDef`), and every reference inside the list (a chip in a value, an
 * `ownerId`, a shared-weight key, a value pin) is re-aimed at the new ids. A reference to something outside
 * the list is left as written, so a pin at a shared placeholder still holds it. `idMap` is old id → new id,
 * for the owner's own texts.
 */
export function remintScopedPlaceholders(
  list: readonly Placeholder[],
): { placeholders: Placeholder[]; idMap: Record<string, string>; valueIds: Record<string, string> } {
  const idMap: Record<string, string> = {};
  for (const p of list) idMap[p.id] = randomUUID();
  const copied = list.map((p) => ({ ...remapPlaceholderRefs(remintPlaceholderDef(p), idMap), id: idMap[p.id] }));
  const valueIds = remintedValueIds(list, copied);
  return { placeholders: remapValuePins(copied, idMap, copied, false, valueIds), idMap, valueIds };
}

/** What adopting an off-world item into a world produces: the item as the world keeps it, and the shared
 *  placeholders the world has to gain for the item's chips to resolve. */
interface Adopted<T> {
  item: T;
  toAdd: Placeholder[];
  /** Every carried id → the id it resolves to in this world, for the item's own texts. */
  idMap: Record<string, string>;
  /** Each owned value's old id → its new one, for the item's own pins. */
  valueIds: Record<string, string>;
  /** The carried *shared* ids only, each against the world def it landed on — the record a linked copy
   *  stores so the same reference survives the source renaming it. */
  connections: Record<string, string>;
  /** The carried shared ids that neither a connection nor a perfect match settled. */
  unmatched: string[];
}

/**
 * Bring a card's or file's placeholders into a world. The owned ones stay owned under fresh ids (the same
 * card added twice must not share ids); the carried shared ones merge with the world's shared list by name
 * and values, as `absorbPlaceholders` decides, or join it as fresh records. A card with no
 * `sharedPlaceholders` carries owned ones only, so nothing of it merges.
 *
 * `connections` is the author's own answer for the shared ones, from the Connect World References step.
 */
function adoptCarried<T extends { placeholders?: Placeholder[]; sharedPlaceholders?: Placeholder[] }>(
  item: T, worldShared: readonly Placeholder[], connections?: Record<string, string>,
): Adopted<T> {
  const owned = item.placeholders ?? EMPTY;
  const shared = item.sharedPlaceholders ?? EMPTY;
  if (!owned.length && !shared.length) return { item, toAdd: [], idMap: {}, valueIds: {}, connections: {}, unmatched: [] };
  const minted = remintScopedPlaceholders(owned);
  // A shared def may hold an owned one as a value or a pin; it compares against the world by what its
  // chips mean.
  const carried = remapValuePins(
    shared.map((p) => remapPlaceholderRefs(p, minted.idMap)), minted.idMap, minted.placeholders, false, minted.valueIds,
  );
  const { toAdd, idMap: sharedMap, unmatched } = absorbPlaceholders(carried, [...worldShared], connections);
  const aimed = minted.placeholders.map((p) => remapPlaceholderRefs(p, sharedMap));
  // Every def a pin may name once the item is in: the item's own, the world's shared list, and the shared
  // ones joining it. A pin at anything else has no target here, so it goes rather than dangle.
  const pool = [...aimed, ...worldShared, ...toAdd];
  const placeholders = remapValuePins(aimed, sharedMap, pool, true);
  const added = remapValuePins(toAdd, sharedMap, pool, true);
  const { placeholders: _owned, sharedPlaceholders: _shared, ...rest } = item;
  // The spread keeps every other field, so the shape is T again; only the two carried lists moved.
  const adopted = (placeholders.length ? { ...rest, placeholders } : rest) as T;
  return {
    item: adopted, toAdd: added, idMap: { ...minted.idMap, ...sharedMap }, valueIds: minted.valueIds,
    connections: sharedMap, unmatched,
  };
}

/** {@link adoptCarried} for a character card, with its chips re-aimed. */
export function adoptEntityPlaceholders(
  entity: Entity, worldShared: readonly Placeholder[], connections?: Record<string, string>,
): Omit<Adopted<Entity>, 'item' | 'idMap' | 'valueIds'> & { entity: Entity } {
  const { item, toAdd, idMap, valueIds, ...resolved } = adoptCarried(entity, worldShared, connections);
  if (item === entity) return { entity, toAdd, ...resolved };
  const pool = [...(item.placeholders ?? []), ...worldShared, ...toAdd];
  return { entity: repointRecord('entity', item, idMap, pool, valueIds), toAdd, ...resolved };
}

/** {@link adoptCarried} for a dictionary file, with its entries' chips re-aimed. */
export function adoptBookPlaceholders(
  book: Dictionary, worldShared: readonly Placeholder[], connections?: Record<string, string>,
): Omit<Adopted<Dictionary>, 'item' | 'idMap' | 'valueIds'> & { book: Dictionary } {
  const { item, toAdd, idMap, valueIds: _ids, ...resolved } = adoptCarried(book, worldShared, connections);
  return { book: item === book ? book : remapBookChips(item, idMap), toAdd, ...resolved };
}

/**
 * The record with every chip and pin re-aimed through `idMap`; the same object when nothing maps. `available`
 * and `valueIds` settle a moved pin's value (see `pinRepointer`).
 */
export function repointRecord<K extends ChipRecordKind, T extends ChipRecords[K]>(
  kind: K, record: T, idMap: Record<string, string>, available: readonly Placeholder[] = [],
  valueIds: Record<string, string> = {},
): T {
  const text = (t: string) => remapPlaceholderIds(t, idMap);
  const mapped = mapChipTexts(kind, record, text) as PinRecords[PinRecordKind];
  return mapPins(kind as PinRecordKind, mapped, pinRepointer(idMap, available, valueIds)) as T;
}

/** The book with every chip in its entries re-aimed through `idMap`; the same object when nothing maps. */
export function remapBookChips(book: Dictionary, idMap: Record<string, string>): Dictionary {
  const entries = book.entries.map((e) => repointRecord('entry', e, idMap));
  return entries.some((e, i) => e !== book.entries[i]) ? { ...book, entries } : book;
}

/**
 * A library copy whose connections now answer differently: every chip and pin it holds follows `idMap`, those
 * of its own placeholders included. `available` is what the world holds once the repair lands.
 */
export function repointLinked<T extends Entity | Dictionary>(
  kind: 'entity' | 'dictionary', linked: T, idMap: Record<string, string>, available: readonly Placeholder[],
): T {
  const own = linked.placeholders;
  const pool = [...available, ...(own ?? [])];
  const next = (kind === 'entity'
    ? repointRecord('entity', linked as Entity, idMap, pool)
    : remapBookChips(linked as Dictionary, idMap)) as T;
  if (!own) return next;
  const settled = remapValuePins(own.map((p) => remapPlaceholderRefs(p, idMap)), idMap, pool);
  return sameElements(own, settled) ? next : { ...next, placeholders: settled };
}

/** A duplicated entity with placeholders of its own: fresh records, and its chips and pins pointed at the copies. */
export function duplicateEntityPlaceholders(entity: Entity): Entity {
  if (!entity.placeholders?.length) return entity;
  const { placeholders, idMap, valueIds } = remintScopedPlaceholders(entity.placeholders);
  return repointRecord('entity', { ...entity, placeholders }, idMap, placeholders, valueIds);
}
