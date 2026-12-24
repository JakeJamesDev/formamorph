// The whole-world reading of the Chip Fields.

import { ENTITY_OWNS, readChipTexts, type ChipRecordKind, type ChipRecords } from './chipFields';
import { entitiesInTreeOrder } from './entityGroupTree';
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

/** One record's texts. `owner` is the owning entity. A connection gives one row per direction. */
export type WorldChipRecord = { texts: string[] } & (
  | { [K in Exclude<ChipRecordKind, 'connection'>]: { kind: K; record: ChipRecords[K]; owner?: Entity } }[Exclude<ChipRecordKind, 'connection'>]
  | { kind: 'connection'; record: Connection; owner?: undefined; from: string; to: string }
);

/** `ordered`, then whatever a tree walk left out of it: a record the walk misses reads as a use that is not there. */
const everyRecord = <T>(ordered: T[], all: T[]): T[] => {
  const seen = new Set(ordered);
  return [...ordered, ...all.filter((each) => !seen.has(each))];
};

/** Every record of a world with its texts, in document order. `values` covers plain and reworded ones. */
export function worldChipRecords(world: ChipWorld, { values = true }: { values?: boolean } = {}): WorldChipRecord[] {
  const out: WorldChipRecord[] = [];
  const add = <K extends Exclude<ChipRecordKind, 'connection'>>(kind: K, record: ChipRecords[K], owner?: Entity) => {
    out.push({ kind, record, owner, texts: readChipTexts(kind, record, { own: false }) } as WorldChipRecord);
  };
  const entities = world.entities ?? [];
  const locations = world.locations ?? [];
  const traits = world.traits ?? [];
  for (const entity of everyRecord(entitiesInTreeOrder(world.entityGroups ?? [], entities), entities)) {
    add('entity', entity);
    for (const [key, kind] of ENTITY_OWNS) {
      for (const each of entity[key] ?? []) add(kind, each as ChipRecords[typeof kind], entity);
    }
  }
  for (const item of world.items ?? []) add('item', item);
  for (const location of everyRecord(locationRows(locations).map((row) => row.location), locations)) add('location', location);
  for (const connection of world.connections ?? []) {
    for (const { key, from, to } of connectionLegs(connection)) {
      // A one-leg record, so each direction gets its own row.
      const texts = readChipTexts('connection', { [key]: connection[key] } as unknown as Connection);
      out.push({ kind: 'connection', record: connection, from, to, texts });
    }
  }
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
