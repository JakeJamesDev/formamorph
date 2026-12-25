// The whole-world reading of the Chip Fields.

import { ENTITY_OWNS, readChipTexts, type ChipRecordKind, type ChipRecords } from './chipFields';
import { entitiesInTreeOrder } from './entityGroupTree';
import { buildTree, flattenTree } from './groupTree';
import { connectionLegs } from './locationGraph';
import { locationRows } from './locationTree';
import { allPlaceholders } from './placeholderHomes';
import { inAuthoredOrder, traitOrderIndex } from './traitEffects';
import type {
  Connection, Dictionary, Entity, EntityGroup, GameLocation, Item, Placeholder, Stat, StatGroup, Trait, TraitGroup,
  WorldOverview,
} from '@/types';

/** The world slices the walk reads. */
export interface ChipWorld {
  entities?: Entity[];
  entityGroups?: EntityGroup[];
  items?: Item[];
  locations?: GameLocation[];
  connections?: Connection[];
  traits?: Trait[];
  traitGroups?: TraitGroup[];
  stats?: Stat[];
  statGroups?: StatGroup[];
  dictionaries?: Dictionary[];
  worldOverview?: WorldOverview;
  placeholders?: Placeholder[];
}

/** One record of a world. `owner` is the owning entity. */
export type WorldChipRef =
  | { [K in Exclude<ChipRecordKind, 'connection'>]: { kind: K; record: ChipRecords[K]; owner?: Entity } }[Exclude<ChipRecordKind, 'connection'>]
  | { kind: 'connection'; record: Connection; owner?: undefined };

/** One record's texts. A connection gives one row per direction. */
export type WorldChipRecord = { texts: string[] } & (
  | Exclude<WorldChipRef, { kind: 'connection' }>
  | { kind: 'connection'; record: Connection; owner?: undefined; from: string; to: string }
);

/** `ordered`, then whatever a tree walk left out of it: a record the walk misses reads as a use that is not there. */
const everyRecord = <T>(ordered: T[], all: T[]): T[] => {
  const seen = new Set(ordered);
  return [...ordered, ...all.filter((each) => !seen.has(each))];
};

/** Where each kind an entity owns sits among its records: a stat Link shares its stats' place. */
const OWN_SECTION: Partial<Record<ChipRecordKind, number>> = { trait: 0, traitGroup: 1, stat: 2, statLink: 2, statGroup: 3 };

/** An entity's own records with Chip Fields. Traits, stats and stat Links run as its panel's trees list them;
 *  groups follow them, as the world's do. */
export function ownedChipRefs(entity: Entity): WorldChipRef[] {
  const links = (entity.statLinks ?? []).map((link) => ({ ...link, name: link.originalName }));
  const stats = [...(entity.stats ?? []), ...links];
  const rows = flattenTree(buildTree(entity.statGroups ?? [], stats));
  const place = new Map([
    ...traitOrderIndex(entity.traits ?? [], entity.traitGroups ?? []),
    ...rows.flatMap((node, i): Array<[string, number]> => (node.leaf ? [[node.leaf.id, i]] : [])),
  ]);
  const at = (ref: WorldChipRef) => place.get((ref.record as { id: string }).id) ?? Number.MAX_SAFE_INTEGER;
  return ENTITY_OWNS
    .flatMap(([key, kind]) => (entity[key] ?? []).map((record) => ({ kind, record, owner: entity }) as WorldChipRef))
    .sort((a, b) => (OWN_SECTION[a.kind] ?? 0) - (OWN_SECTION[b.kind] ?? 0) || at(a) - at(b));
}

/** Every record of a world in document order, unread. `values` covers plain and reworded ones. */
export function worldChipRefs(world: ChipWorld, { values = true }: { values?: boolean } = {}): WorldChipRef[] {
  const out: WorldChipRef[] = [];
  const add = <K extends ChipRecordKind>(kind: K, record: ChipRecords[K], owner?: Entity) => {
    out.push({ kind, record, owner } as WorldChipRef);
  };
  const entities = world.entities ?? [];
  const locations = world.locations ?? [];
  const traits = world.traits ?? [];
  for (const entity of everyRecord(entitiesInTreeOrder(world.entityGroups ?? [], entities), entities)) {
    add('entity', entity);
    out.push(...ownedChipRefs(entity));
  }
  for (const item of world.items ?? []) add('item', item);
  for (const location of everyRecord(locationRows(locations).map((row) => row.location), locations)) add('location', location);
  for (const connection of world.connections ?? []) add('connection', connection);
  for (const trait of inAuthoredOrder(traits, traitOrderIndex(traits, world.traitGroups ?? []))) add('trait', trait);
  for (const group of world.traitGroups ?? []) add('traitGroup', group);
  for (const stat of world.stats ?? []) add('stat', stat);
  for (const group of world.statGroups ?? []) add('statGroup', group);
  for (const book of world.dictionaries ?? []) for (const entry of book.entries ?? []) add('entry', entry);
  if (world.worldOverview) add('overview', world.worldOverview);
  if (values) {
    for (const placeholder of allPlaceholders(world)) {
      add('placeholder', placeholder);
      if (placeholder.valueOverrides) add('copy', placeholder);
    }
  }
  return out;
}

/** Every record of a world with its texts, in document order. */
export function worldChipRecords(world: ChipWorld, options?: { values?: boolean }): WorldChipRecord[] {
  return worldChipRefs(world, options).flatMap((ref): WorldChipRecord[] => {
    if (ref.kind !== 'connection') {
      return [{ ...ref, texts: readChipTexts(ref.kind, ref.record, { own: false }) } as WorldChipRecord];
    }
    const connection = ref.record;
    return connectionLegs(connection).map(({ key, from, to }) => {
      // A one-leg record, so each direction gets its own row.
      const texts = readChipTexts('connection', { [key]: connection[key] } as unknown as Connection);
      return { kind: 'connection', record: connection, from, to, texts };
    });
  });
}
