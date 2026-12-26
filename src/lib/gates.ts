// The Gates of each record kind, the read and rewrite of one record, and the walk of a whole world.

import { mapConditions } from '@/lib/requirements';
import { galleryLinks } from '@/lib/entityImages';
import { locationLinks } from '@/lib/mediaGallery';
import { statBlueprintIds, statBroughtIds } from '@/lib/statLinks';
import { broughtIds } from '@/lib/owners';
import { blueprintItemIds } from '@/lib/traitTree';
import { skip, isSkip, type Skip } from '@/lib/formaquestion/worldKinds/skips';
import type { ClauseHost } from '@/lib/traitGates';
import type {
  Condition, Entity, EntityRoutine, GalleryLink, GameLocation, Item, LayeredMediaEntry, LayerVariant, MapBackground, MediaLayer,
  Requirement, Skill, Stat, StatLink, Trait, TraitLink, World,
} from '@/types';

type Join<Path extends string, Key extends string> = string extends Key ? `${Path}.*` : Path extends '' ? Key : `${Path}.${Key}`;
type Walk<T, Path extends string, Depth extends unknown[], Named extends string> =
  Depth['length'] extends 10 ? `too deep: ${Path}` :
  T extends readonly (infer Element)[] ? Walk<Element, Path, Depth, Named> :
  T extends object ? { [Key in keyof T & string]-?: Place<NonNullable<T[Key]>, Key, Join<Path, Key>, Depth, Named> }[keyof T & string] : never;
type Place<Value, Key extends string, Path extends string, Depth extends unknown[], Named extends string> =
  Key extends Named ? Path :
  [Value] extends [readonly Requirement[]] ? Path : Walk<Value, Path, [...Depth, 0], Named>;

/** Each path under `T` that holds Requirements, or whose last key is one of `Named`. Lists add no segment; a
 *  record keyed by any string adds `*`. */
export type PlacePaths<T, Named extends string = never> = Walk<T, '', [], Named>;

export type GatePlace = PlacePaths<World>;

/** `snapshot` is the Blueprint value stored beside an Override: no use of what it names, but a rewrite keeps it. */
type Role = 'gate' | 'snapshot';

/** Every place in a world that holds Requirements. A new field fails the typecheck until it has a line here. */
const gatePlaces: Record<GatePlace, Role | Skip> = {
  'traits.requires': 'gate',
  'stats.enabledWhen': 'gate',
  'entities.enabledWhen': 'gate',
  'entities.routines.requires': 'gate',
  'entities.images.requires': 'gate',
  'entities.images.layered.layers.variants.requires': 'gate',
  'entities.traits.requires': 'gate',
  'entities.traitLinks.overrides.*.requires.value': 'gate',
  'entities.traitLinks.overrides.*.requires.blueprint': 'snapshot',
  'entities.stats.enabledWhen': 'gate',
  'entities.statLinks.overrides.*.enabledWhen.value': 'gate',
  'entities.statLinks.overrides.*.enabledWhen.blueprint': 'snapshot',
  'locations.enabledWhen': 'gate',
  'locations.unlockedWhen': 'gate',
  'locations.images.requires': 'gate',
  'locations.images.layered.layers.variants.requires': 'gate',
  'items.equipRequires': 'gate',
  'items.images.requires': 'gate',
  'items.images.layered.layers.variants.requires': 'gate',
  'skills.requires': 'gate',
  'worldOverview.mapBackground.images.requires': 'gate',
  'worldOverview.mapBackground.images.layered.layers.variants.requires': 'gate',
  'worldOverview.mediaList.*.layers.variants.requires': 'gate',
  'bodies.backdrop.image.requires': skip('The editor offers no Visibility Rule on a Body backdrop'),
  'bodies.backdrop.image.layered.layers.variants.requires': skip('The editor offers no Visibility Rule on a Body backdrop'),
};

export interface GateRecords {
  trait: Trait;
  traitLink: TraitLink;
  stat: Stat;
  statLink: StatLink;
  entity: Entity;
  location: GameLocation;
  item: Item;
  skill: Skill;
  mapBackground: MapBackground;
  layeredImage: LayeredMediaEntry;
}
export type GateRecordKind = keyof GateRecords;

/** Where each record kind sits in the world. The declared type keeps each path a literal. */
interface RecordPrefix {
  trait: 'traits.';
  traitLink: 'entities.traitLinks.';
  stat: 'stats.';
  statLink: 'entities.statLinks.';
  entity: 'entities.';
  location: 'locations.';
  item: 'items.';
  skill: 'skills.';
  mapBackground: 'worldOverview.mapBackground.';
  layeredImage: 'worldOverview.mediaList.*.';
}
const recordPrefix: RecordPrefix = {
  trait: 'traits.',
  traitLink: 'entities.traitLinks.',
  stat: 'stats.',
  statLink: 'entities.statLinks.',
  entity: 'entities.',
  location: 'locations.',
  item: 'items.',
  skill: 'skills.',
  mapBackground: 'worldOverview.mapBackground.',
  layeredImage: 'worldOverview.mediaList.*.',
};

type Under<P extends string, Prefix extends string> = P extends `${Prefix}${infer Rest}` ? Rest : never;
/** A Gate's path inside a record of kind `K`. */
export type GatePath<K extends GateRecordKind> = Under<GatePlace, RecordPrefix[K]>;

export interface GateReadOptions {
  /** `false` leaves an entity's own traits and stats out. */
  own?: boolean;
  /** `false` leaves an entity's Links out. */
  links?: boolean;
  /** `false` leaves an entity's own traits out and keeps its own stats. */
  ownTraits?: boolean;
}

export type ConditionMap = (condition: Condition) => Condition;

interface Declared { path: string; role: Role }

const pathCache = new Map<GateRecordKind, readonly Declared[]>();
const declaredFor = (kind: GateRecordKind, { own = true, links = true, ownTraits = true }: GateReadOptions): readonly Declared[] => {
  let found = pathCache.get(kind);
  if (!found) {
    const prefix = recordPrefix[kind];
    found = Object.entries(gatePlaces).flatMap(([place, role]) =>
      (!isSkip(role) && place.startsWith(prefix) ? [{ path: place.slice(prefix.length), role }] : []));
    pathCache.set(kind, found);
  }
  if (own && links && ownTraits) return found;
  return found.filter(({ path }) => (own || !(path.startsWith('traits.') || path.startsWith('stats.')))
    && (links || !(path.startsWith('traitLinks.') || path.startsWith('statLinks.')))
    && (ownTraits || !path.startsWith('traits.')));
};

/** Every step into a record on the way to one Gate: `keys[i]` was read from `nodes[i]`. */
interface Trail {
  keys: readonly (string | number)[];
  nodes: readonly unknown[];
}

/** Where one Requirement list sits in a record. */
export interface GateStep<K extends GateRecordKind> extends Trail {
  path: GatePath<K>;
}

/** One Gate of a record. */
export interface RecordGate<K extends GateRecordKind> extends GateStep<K> {
  requirements: Requirement[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

function visit(node: unknown, segments: readonly string[], trail: Trail, found: (requirements: Requirement[], trail: Trail) => void): void {
  const step = (key: string | number, child: unknown, rest: readonly string[]) =>
    visit(child, rest, { keys: [...trail.keys, key], nodes: [...trail.nodes, node] }, found);
  if (Array.isArray(node)) {
    // An array of Requirements is the Gate itself; any other list adds no segment.
    if (!segments.length) found(node as Requirement[], trail);
    else node.forEach((child, i) => step(i, child, segments));
    return;
  }
  if (!segments.length || !isRecord(node)) return;
  const [head, ...rest] = segments;
  if (head === '*') Object.entries(node).forEach(([key, child]) => step(key, child, rest));
  else if (node[head] !== undefined) step(head, node[head], rest);
}

/** Each Gate `record` holds. A record's missing lists and fields hold none. */
export function gatesOf<K extends GateRecordKind>(kind: K, record: GateRecords[K], options: GateReadOptions = {}): RecordGate<K>[] {
  const gates: RecordGate<K>[] = [];
  for (const { path, role } of declaredFor(kind, options)) {
    if (role !== 'gate') continue;
    visit(record, path.split('.'), { keys: [], nodes: [] }, (requirements, trail) =>
      gates.push({ path: path as GatePath<K>, requirements, ...trail }));
  }
  return gates;
}

/** `node` with `change` applied to each Requirement list at `segments`; `node` itself when nothing changes. */
function rewrite(node: unknown, segments: readonly string[], trail: Trail, change: (requirements: Requirement[], trail: Trail) => Requirement[]): unknown {
  const step = (key: string | number, child: unknown, rest: readonly string[]) =>
    rewrite(child, rest, { keys: [...trail.keys, key], nodes: [...trail.nodes, node] }, change);
  if (Array.isArray(node)) {
    if (!segments.length) return change(node as Requirement[], trail);
    const next = node.map((child, i) => step(i, child, segments));
    return next.every((child, i) => child === node[i]) ? node : next;
  }
  if (!segments.length || !isRecord(node)) return node;
  const [head, ...rest] = segments;
  let next = node;
  for (const key of head === '*' ? Object.keys(node) : [head]) {
    if (node[key] === undefined) continue;
    const child = step(key, node[key], rest);
    if (child !== node[key]) next = { ...next, [key]: child };
  }
  return next;
}

/** `requirements` with `map` applied to each Condition; the same array when `map` returns each one it was given. */
export function mapRequirements(requirements: Requirement[], map: ConditionMap): Requirement[] {
  let changed = false;
  const next = mapConditions(requirements, (condition) => {
    const mapped = map(condition);
    changed ||= mapped !== condition;
    return mapped;
  });
  return changed ? next : requirements;
}

/** `record` with `change` applied to each Requirement list, the stored Blueprint value beside an Override included.
 *  The same object when `change` returns each list it was given. */
export function mapGateLists<K extends GateRecordKind>(
  kind: K, record: GateRecords[K], change: (requirements: Requirement[], gate: GateStep<K>) => Requirement[], options: GateReadOptions = {},
): GateRecords[K] {
  return declaredFor(kind, options).reduce<unknown>((node, { path }) => rewrite(node, path.split('.'), { keys: [], nodes: [] },
    (requirements, trail) => change(requirements, { path: path as GatePath<K>, ...trail })), record) as GateRecords[K];
}

/** `mapGateLists` with `map` applied to every Condition. */
export function mapGates<K extends GateRecordKind>(
  kind: K, record: GateRecords[K], map: ConditionMap, options: GateReadOptions = {},
): GateRecords[K] {
  return mapGateLists(kind, record, (requirements) => mapRequirements(requirements, map), options);
}

/** `mapGates` on each of `records`; the same array when none changes. */
export function mapAllGates<K extends GateRecordKind>(
  kind: K, records: GateRecords[K][], map: ConditionMap,
): GateRecords[K][] {
  const next = records.map((record) => mapGates(kind, record, map));
  return next.every((record, i) => record === records[i]) ? records : next;
}

/** The overview with `map` over the Gates of its Map Background and of each Media List Layered Image; the same
 *  object when nothing changes. */
export function mapOverviewGates<T extends Partial<World['worldOverview']>>(overview: T, map: ConditionMap): T {
  const { mapBackground, mediaList } = overview;
  const background = mapBackground && mapGates('mapBackground', mapBackground, map);
  let list = mediaList;
  for (const [id, entry] of Object.entries(mediaList ?? {})) {
    if (entry.kind !== 'layered') continue;
    const next = mapGates('layeredImage', entry, map);
    if (next !== entry) list = { ...list, [id]: next };
  }
  return background === mapBackground && list === mediaList
    ? overview : { ...overview, mapBackground: background, mediaList: list };
}

// ── The world walk ────────────────────────────────────────────────────────────────────────────────────────

/** What a Layered Image's Variant rules read: an entity, a location (the persona), or any owner (an item, or a
 *  Layered Image nothing links). */
export interface RigSubject { owner: string | null; kind: 'entity' | 'location' | 'anywhere'; name?: string; unused?: true }

export type GateWorld = Partial<Pick<World, 'traits' | 'traitGroups' | 'stats' | 'statGroups' | 'entities' | 'locations' | 'items' | 'skills'>> & {
  worldOverview?: Partial<World['worldOverview']>;
};

export function rigSubjects(world: GateWorld, rig: LayeredMediaEntry): RigSubject[] {
  const links = (list: GalleryLink[]) => list.some((l) => 'mediaId' in l && l.mediaId === rig.id);
  const found: RigSubject[] = [
    ...(world.entities ?? []).filter((e) => links(galleryLinks(e))).map((e): RigSubject => ({ owner: e.id, kind: 'entity', name: e.name })),
    ...((world.locations ?? []).some((l) => links(locationLinks(l))) ? [{ owner: null, kind: 'location' } as const] : []),
    ...((world.items ?? []).some((i) => links(galleryLinks(i))) ? [{ owner: null, kind: 'anywhere' } as const] : []),
  ];
  return found.length ? found : [{ owner: null, kind: 'anywhere', unused: true }];
}

/** The record a Gate sits on, and which of that record's Gates it is. */
export type GateAt =
  | { kind: 'trait'; trait: Trait; entity?: Entity }
  | { kind: 'linkedTrait'; entity: Entity; link: TraitLink; traitId: string }
  | { kind: 'stat'; stat: Stat; entity?: Entity }
  | { kind: 'linkedStat'; entity: Entity; link: StatLink; statId: string }
  | { kind: 'entityEnabled'; entity: Entity }
  | { kind: 'routine'; entity: Entity; routine: EntityRoutine }
  | { kind: 'locationEnabled' | 'locationUnlocked'; location: GameLocation }
  | { kind: 'itemEquip'; item: Item }
  | { kind: 'skill'; skill: Skill }
  /** `index` is the image's place in the stored list. */
  | { kind: 'entityImage'; entity: Entity; index: number }
  | { kind: 'locationImage'; location: GameLocation; index: number }
  | { kind: 'itemImage'; item: Item; index: number }
  | { kind: 'mapImage'; index: number }
  /** A Layered Image in the Media List. */
  | { kind: 'layer'; rig: LayeredMediaEntry; layer: MediaLayer; variant: LayerVariant }
  /** A Layered Image embedded in a gallery, on the record that holds the gallery; the Map Background when none. */
  | { kind: 'embeddedLayer'; record: Entity | GameLocation | Item | null; name: string; layer: MediaLayer; variant: LayerVariant };

export interface WorldGate {
  at: GateAt;
  requirements: Requirement[];
  /** What a Condition with no owner reads here. A Layered Image has one per thing that uses it. */
  hosts: ClauseHost[];
  /** A Media List Layered Image that nothing links. */
  unused?: boolean;
}

const persona: ClauseHost = { kind: 'persona' };
const anyItem: ClauseHost = { kind: 'item' };
const entityHost = (entity: Pick<Entity, 'id' | 'name'>): ClauseHost => ({ kind: 'entity', id: entity.id, name: entity.name });
const rigHost = (subject: RigSubject): ClauseHost => (subject.kind === 'entity'
  ? { kind: 'entity', id: subject.owner ?? undefined, name: subject.name }
  : subject.kind === 'location' ? persona : anyItem);

/** The image's place in the stored list: the index after `images`. */
const imageIndex = ({ keys }: Trail): number => Number(keys[keys.indexOf('images') + 1]);

/** The Layer and Variant of a Gate inside a Layered Image: the objects after `layers` and `variants`. */
const layerParts = ({ keys, nodes }: Trail) => ({
  layer: nodes[keys.indexOf('layers') + 2] as MediaLayer, variant: nodes[keys.indexOf('variants') + 2] as LayerVariant,
});

const embeddedLayer = (record: Entity | GameLocation | Item | null, trail: Trail): GateAt => {
  const { layered } = trail.nodes[trail.keys.indexOf('images') + 2] as { layered: { name: string } };
  return { kind: 'embeddedLayer', record, name: layered.name, ...layerParts(trail) };
};

function locationGate(gate: RecordGate<'location'>, location: GameLocation): GateAt {
  switch (gate.path) {
    case 'enabledWhen': return { kind: 'locationEnabled', location };
    case 'unlockedWhen': return { kind: 'locationUnlocked', location };
    case 'images.requires': return { kind: 'locationImage', location, index: imageIndex(gate) };
    case 'images.layered.layers.variants.requires': return embeddedLayer(location, gate);
  }
}

function itemGate(gate: RecordGate<'item'>, item: Item): GateAt {
  switch (gate.path) {
    case 'equipRequires': return { kind: 'itemEquip', item };
    case 'images.requires': return { kind: 'itemImage', item, index: imageIndex(gate) };
    case 'images.layered.layers.variants.requires': return embeddedLayer(item, gate);
  }
}

function mapGate(gate: RecordGate<'mapBackground'>): GateAt {
  switch (gate.path) {
    case 'images.requires': return { kind: 'mapImage', index: imageIndex(gate) };
    case 'images.layered.layers.variants.requires': return embeddedLayer(null, gate);
  }
}

function entityGate(gate: RecordGate<'entity'>, entity: Entity): WorldGate {
  const { path, requirements, nodes, keys } = gate;
  const on = (at: GateAt): WorldGate => ({ at, requirements, hosts: [entityHost(entity)] });
  switch (path) {
    case 'enabledWhen': return on({ kind: 'entityEnabled', entity });
    case 'routines.requires': return on({ kind: 'routine', entity, routine: nodes[2] as EntityRoutine });
    case 'images.requires': return on({ kind: 'entityImage', entity, index: imageIndex(gate) });
    case 'images.layered.layers.variants.requires': return on(embeddedLayer(entity, gate));
    case 'traits.requires': return on({ kind: 'trait', entity, trait: nodes[2] as Trait });
    case 'stats.enabledWhen': return on({ kind: 'stat', entity, stat: nodes[2] as Stat });
    case 'traitLinks.overrides.*.requires.value':
      return on({ kind: 'linkedTrait', entity, link: nodes[2] as TraitLink, traitId: String(keys[3]) });
    case 'statLinks.overrides.*.enabledWhen.value':
      return on({ kind: 'linkedStat', entity, link: nodes[2] as StatLink, statId: String(keys[3]) });
    case 'traitLinks.overrides.*.requires.blueprint':
    case 'statLinks.overrides.*.enabledWhen.blueprint':
      throw new Error(`${path} is not a Gate`);
  }
}

/** False for an Override Gate whose item left the Link: it is stored, but nobody reads it. */
export function linkBrings(world: GateWorld, at: GateAt): boolean {
  if (at.kind === 'linkedTrait') {
    const link = world.entities?.find((e) => e.id === at.entity.id)?.traitLinks?.find((l) => l.id === at.link.id);
    return !!link && broughtIds({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] }, link.originalId).includes(at.traitId);
  }
  if (at.kind === 'linkedStat') {
    const link = world.entities?.find((e) => e.id === at.entity.id)?.statLinks?.find((l) => l.id === at.link.id);
    return !!link && statBroughtIds({ stats: world.stats ?? [], statGroups: world.statGroups ?? [] }, link.originalId).includes(at.statId);
  }
  return true;
}

/** Every Gate in the world. */
export function worldGates(world: GateWorld): WorldGate[] {
  const traitBlueprints = blueprintItemIds({ traits: world.traits ?? [], traitGroups: world.traitGroups ?? [] });
  const statBlueprints = statBlueprintIds({ stats: world.stats ?? [], statGroups: world.statGroups ?? [] });
  const gates: WorldGate[] = [];

  for (const trait of world.traits ?? []) {
    const hosts: ClauseHost[] = [{ kind: traitBlueprints.has(trait.id) ? 'blueprint' : 'world' }];
    for (const { requirements } of gatesOf('trait', trait)) gates.push({ at: { kind: 'trait', trait }, requirements, hosts });
  }
  for (const entity of world.entities ?? []) {
    for (const gate of gatesOf('entity', entity)) {
      const found = entityGate(gate, entity);
      if (linkBrings(world, found.at)) gates.push(found);
    }
  }
  for (const location of world.locations ?? []) {
    for (const gate of gatesOf('location', location)) {
      gates.push({ at: locationGate(gate, location), requirements: gate.requirements, hosts: [persona] });
    }
  }
  for (const item of world.items ?? []) {
    for (const gate of gatesOf('item', item)) gates.push({ at: itemGate(gate, item), requirements: gate.requirements, hosts: [anyItem] });
  }
  for (const skill of world.skills ?? []) {
    for (const { requirements } of gatesOf('skill', skill)) gates.push({ at: { kind: 'skill', skill }, requirements, hosts: [{ kind: 'skill' }] });
  }
  for (const stat of world.stats ?? []) {
    const hosts: ClauseHost[] = [statBlueprints.has(stat.id) ? { kind: 'blueprint' } : persona];
    for (const { requirements } of gatesOf('stat', stat)) gates.push({ at: { kind: 'stat', stat }, requirements, hosts });
  }
  const map = world.worldOverview?.mapBackground;
  if (map) {
    for (const gate of gatesOf('mapBackground', map)) gates.push({ at: mapGate(gate), requirements: gate.requirements, hosts: [persona] });
  }
  for (const entry of Object.values(world.worldOverview?.mediaList ?? {})) {
    if (entry.kind !== 'layered') continue;
    const subjects = rigSubjects(world, entry);
    const hosts = subjects.map(rigHost);
    const unused = subjects.some((s) => s.unused);
    for (const gate of gatesOf('layeredImage', entry)) {
      gates.push({ at: { kind: 'layer', rig: entry, ...layerParts(gate) }, requirements: gate.requirements, hosts, unused });
    }
  }
  return gates;
}
