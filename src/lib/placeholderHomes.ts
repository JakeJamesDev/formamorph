import { randomUUID } from '@/lib/uuid';
import { ancestors } from './ancestors';
import { buildTree, flattenTree } from './groupTree';
import {
  absorbPlaceholders, collectUsedPlaceholders, relinkedPin, remapPlaceholderIds, remapValuePins, remintPlaceholderDef,
  SHARED_PATH_SEP,
} from './placeholders';
import { holderOf, ownedDescendants } from './placeholderTree';
import type {
  Dictionary, DictionaryEntry, Entity, EntityGroup, Item, Placeholder, PlaceholderGroup, PlaceholderPin, TraitLink,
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

/** The shared placeholders an off-world export has to carry beside `owned`: everything `texts` and the owned
 *  values reach in `available` that is not the item's own — through their chips, and through the
 *  placeholders their pins hold, which no chip need place. */
export function sharedPlaceholdersUsed(texts: string[], owned: readonly Placeholder[], available: Placeholder[]): Placeholder[] {
  const ownedIds = new Set(owned.map((p) => p.id));
  const reached = collectUsedPlaceholders(
    [...texts, ...owned.flatMap((p) => (p.values ?? []).map((v) => v.text))],
    available,
    owned.flatMap((p) => (p.values ?? []).flatMap((v) => (v.pins ?? []).map((pin) => pin.placeholderId))),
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

/** The def with every reference in it re-aimed through `idMap`: a chip in a value, its `ownerId`, and the
 *  segments of a shared-weight key below the root (the root is one of the def's own value ids). A chip at
 *  something the map does not name is left as written. Value pins are settled by `remapValuePins`, which
 *  needs the new target's values and so runs once the whole list exists. */
export function remapPlaceholderRefs(p: Placeholder, idMap: Record<string, string>): Placeholder {
  const values = (p.values ?? []).map((v) => ({ ...v, text: remapPlaceholderIds(v.text, idMap) }));
  const sharedWeights = p.sharedWeights && Object.fromEntries(
    Object.entries(p.sharedWeights).map(([key, map]) => {
      const [root, ...under] = key.split(SHARED_PATH_SEP);
      return [[root, ...under.map((id) => idMap[id] ?? id)].join(SHARED_PATH_SEP), map] as const;
    }),
  );
  return {
    ...p,
    values,
    ...(p.ownerId ? { ownerId: idMap[p.ownerId] ?? p.ownerId } : {}),
    ...(sharedWeights ? { sharedWeights } : {}),
  };
}

/**
 * A copy of a scoped list for a duplicated owner: every def gets a fresh id, its values fresh ids and
 * placements (see `remintPlaceholderDef`), and every reference inside the list (a chip in a value, an
 * `ownerId`, a shared-weight key, a value pin) is re-aimed at the new ids. A reference to something outside
 * the list is left as written, so a pin at a shared placeholder still holds it. `idMap` is old id → new id,
 * for the owner's own texts.
 */
export function remintScopedPlaceholders(list: readonly Placeholder[]): { placeholders: Placeholder[]; idMap: Record<string, string> } {
  const idMap: Record<string, string> = {};
  for (const p of list) idMap[p.id] = randomUUID();
  const copied = list.map((p) => ({ ...remapPlaceholderRefs(remintPlaceholderDef(p), idMap), id: idMap[p.id] }));
  return { placeholders: remapValuePins(copied, idMap, copied), idMap };
}

/** What adopting an off-world item into a world produces: the item as the world keeps it, and the shared
 *  placeholders the world has to gain for the item's chips to resolve. */
interface Adopted<T> {
  item: T;
  toAdd: Placeholder[];
  /** Every carried id → the id it resolves to in this world, for the item's own texts. */
  idMap: Record<string, string>;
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
  if (!owned.length && !shared.length) return { item, toAdd: [], idMap: {}, connections: {}, unmatched: [] };
  const minted = remintScopedPlaceholders(owned);
  // A shared def may hold an owned one as a value or a pin; it compares against the world by what its
  // chips mean.
  const carried = remapValuePins(
    shared.map((p) => remapPlaceholderRefs(p, minted.idMap)), minted.idMap, minted.placeholders,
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
  return { item: adopted, toAdd: added, idMap: { ...minted.idMap, ...sharedMap }, connections: sharedMap, unmatched };
}

/** {@link adoptCarried} for a character card, with its chips re-aimed. */
export function adoptEntityPlaceholders(
  entity: Entity, worldShared: readonly Placeholder[], connections?: Record<string, string>,
): Omit<Adopted<Entity>, 'item' | 'idMap'> & { entity: Entity } {
  const { item, toAdd, idMap, ...resolved } = adoptCarried(entity, worldShared, connections);
  if (item === entity) return { entity, toAdd, ...resolved };
  const pool = [...(item.placeholders ?? []), ...worldShared, ...toAdd];
  // The re-mint keeps each owned list in order, so a value's new id sits at its old place.
  const valueIds: Record<string, string> = {};
  (entity.placeholders ?? []).forEach((p, i) => {
    const next = item.placeholders?.[i];
    if (next?.id === idMap[p.id]) p.values.forEach((v, j) => { if (next.values[j]) valueIds[v.id] = next.values[j].id; });
  });
  return { entity: remapOwnedTraitRefs(remapEntityChips(item, idMap), idMap, pool, valueIds), toAdd, ...resolved };
}

/** {@link adoptCarried} for a dictionary file, with its entries' chips re-aimed. */
export function adoptBookPlaceholders(
  book: Dictionary, worldShared: readonly Placeholder[], connections?: Record<string, string>,
): Omit<Adopted<Dictionary>, 'item' | 'idMap'> & { book: Dictionary } {
  const { item, toAdd, idMap, ...resolved } = adoptCarried(book, worldShared, connections);
  return { book: item === book ? book : remapBookChips(item, idMap), toAdd, ...resolved };
}

const remapText = (text: string | undefined, idMap: Record<string, string>) => (text ? remapPlaceholderIds(text, idMap) : text);
const remapTexts = (texts: string[] | undefined, idMap: Record<string, string>) => texts?.map((t) => remapPlaceholderIds(t, idMap));
const sameTexts = (a: string[] | undefined, b: string[] | undefined) => a === b || (!!a && !!b && sameElements(a, b));

/** The entity with every chip in its own fields re-aimed through `idMap`; the same object when nothing maps. */
export const remapEntityChips = (entity: Entity, idMap: Record<string, string>): Entity =>
  mapEntityChips(entity, (text) => remapPlaceholderIds(text, idMap));

/** The entity with `map` over each of its own chip fields; the same object when nothing changes. */
export function mapEntityChips<T extends Entity>(entity: T, map: (text: string) => string): T {
  const one = (text: string | undefined) => (text ? map(text) : text);
  const next: T = {
    ...entity,
    name: one(entity.name) ?? entity.name,
    ...(entity.aliases ? { aliases: entity.aliases.map(map) } : {}),
    ...(entity.playerDescription !== undefined ? { playerDescription: one(entity.playerDescription) } : {}),
    ...(entity.aiDescription !== undefined ? { aiDescription: one(entity.aiDescription) } : {}),
    ...(entity.aiSummary !== undefined ? { aiSummary: one(entity.aiSummary) } : {}),
    ...(entity.imageTags !== undefined ? { imageTags: one(entity.imageTags) } : {}),
    ...(entity.pronouns !== undefined ? { pronouns: one(entity.pronouns) } : {}),
    ...(entity.relationships ? { relationships: entity.relationships.map((r) => ({ ...r, label: one(r.label) ?? r.label })) } : {}),
    ...(entity.openings ? { openings: entity.openings.map((o) => ({ ...o, text: one(o.text) ?? o.text })) } : {}),
  };
  const same = next.name === entity.name && sameTexts(next.aliases, entity.aliases)
    && next.playerDescription === entity.playerDescription && next.aiDescription === entity.aiDescription
    && next.aiSummary === entity.aiSummary && next.imageTags === entity.imageTags
    && next.pronouns === entity.pronouns
    && sameTexts(next.relationships?.map((r) => r.label), entity.relationships?.map((r) => r.label))
    && sameTexts(next.openings?.map((o) => o.text), entity.openings?.map((o) => o.text));
  return same ? entity : next;
}

// eslint-disable-next-line no-restricted-syntax -- field names, not text
const TRAIT_TEXT_FIELDS = ['name', 'playerDescription', 'aiDescription'] as const;

/** The item with `text` over each chip field; the same object when nothing changes. */
function mapItemText<T extends { name: string; playerDescription?: string; aiDescription?: string }>(item: T, text: (t: string) => string): T {
  let out = item;
  for (const field of TRAIT_TEXT_FIELDS) {
    const before = item[field];
    const after = before && text(before);
    if (after !== before) out = { ...out, [field]: after };
  }
  return out;
}

/** The link with `pins` over each pin override, its snapshot included; the same link when nothing changes. */
function mapLinkPins(link: TraitLink, pins: (list: PlaceholderPin[]) => PlaceholderPin[]): TraitLink {
  let changed = false;
  const overrides = link.overrides && Object.fromEntries(Object.entries(link.overrides).map(([id, o]) => {
    if (!o.placeholderPins) return [id, o];
    const value = pins(o.placeholderPins.value);
    const blueprint = pins(o.placeholderPins.blueprint);
    if (value === o.placeholderPins.value && blueprint === o.placeholderPins.blueprint) return [id, o];
    changed = true;
    return [id, { ...o, placeholderPins: { value, blueprint } }];
  }));
  return changed ? { ...link, overrides } : link;
}

/**
 * The entity with its owned traits' and groups' text mapped through `text`, and every pin list its owned
 * traits and its links' overrides hold mapped through `pins`. `pins` returns the list itself when nothing
 * moves. The same entity when nothing changes.
 */
export function mapOwnedTraitRefs(
  entity: Entity, text: (t: string) => string, pins: (list: PlaceholderPin[]) => PlaceholderPin[],
): Entity {
  const traits = entity.traits?.map((t) => {
    const out = mapItemText(t, text);
    const placeholderPins = t.placeholderPins && pins(t.placeholderPins);
    if (placeholderPins === t.placeholderPins) return out;
    const { placeholderPins: _p, ...rest } = out;
    return placeholderPins?.length ? { ...rest, placeholderPins } : rest;
  });
  const traitGroups = entity.traitGroups?.map((g) => mapItemText(g, text));
  const traitLinks = entity.traitLinks?.map((l) => mapLinkPins(l, pins));
  const same = <T>(a: T[] | undefined, b: T[] | undefined) => !a || a.every((x, i) => x === b![i]);
  if (same(traits, entity.traits) && same(traitGroups, entity.traitGroups) && same(traitLinks, entity.traitLinks)) return entity;
  return { ...entity, ...(traits ? { traits } : {}), ...(traitGroups ? { traitGroups } : {}), ...(traitLinks ? { traitLinks } : {}) };
}

/**
 * {@link mapOwnedTraitRefs} re-aiming every chip and pin through `idMap`. A moved pin takes its value's new id
 * from `valueIds`, else re-binds it by value text against its new target in `available`; at a copy it keeps
 * it, since a copy keeps its blueprint's value ids.
 */
export function remapOwnedTraitRefs(
  entity: Entity, idMap: Record<string, string>, available: readonly Placeholder[], valueIds: Record<string, string> = {},
): Entity {
  const byId = new Map(available.map((p) => [p.id, p]));
  const pins = (list: PlaceholderPin[]) => (list.some((p) => idMap[p.placeholderId])
    ? list.map((p) => {
      const to = idMap[p.placeholderId];
      if (!to) return p;
      const target = byId.get(to);
      const aimed = { ...p, placeholderId: to };
      if (!target) return aimed;
      if (p.valueId && valueIds[p.valueId]) return { ...aimed, valueId: valueIds[p.valueId] };
      return target.blueprintId ? aimed : relinkedPin(aimed, target);
    })
    : list);
  return mapOwnedTraitRefs(entity, (t) => remapPlaceholderIds(t, idMap), pins);
}

/** The book with every chip in its entries re-aimed through `idMap`; the same object when nothing maps. */
export function remapBookChips(book: Dictionary, idMap: Record<string, string>): Dictionary {
  let changed = false;
  const entries = book.entries.map((e): DictionaryEntry => {
    const next: DictionaryEntry = {
      ...e,
      ...(e.name !== undefined ? { name: remapText(e.name, idMap) } : {}),
      ...(e.key ? { key: remapTexts(e.key, idMap) } : {}),
      ...(e.secondaryKeys ? { secondaryKeys: remapTexts(e.secondaryKeys, idMap) } : {}),
      ...(e.value !== undefined ? { value: remapText(e.value, idMap) } : {}),
    };
    const same = next.name === e.name && sameTexts(next.key, e.key) && sameTexts(next.secondaryKeys, e.secondaryKeys) && next.value === e.value;
    if (!same) changed = true;
    return same ? e : next;
  });
  return changed ? { ...book, entries } : book;
}

/** A duplicated entity with placeholders of its own: fresh records, and its chips pointed at the copies. */
export function duplicateEntityPlaceholders(entity: Entity): Entity {
  if (!entity.placeholders?.length) return entity;
  const { placeholders, idMap } = remintScopedPlaceholders(entity.placeholders);
  return remapEntityChips({ ...entity, placeholders }, idMap);
}
