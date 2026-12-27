import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import type { MediaHashes } from '@/lib/mediaList';
import type { LibraryVrm } from '@/lib/vrmPickMatch';
import type { ConnectionPlan } from '@/lib/worldReferences';
import type {
  Dictionary, Entity, GameLocation, Item, Placeholder, PlaceholderGroup, Stat, StatGroup, Trait, TraitGroup, WorldOption, WorldOverview,
} from '@/types';

/** The two stores an arriving file or Avatar goes into. */
export type ArrivalStores = Pick<WorldOverview, 'vrmStore' | 'mediaList'>;

/** The parts of a world an arrival reads and writes, under their stored names. */
export interface ArrivalWorld {
  worldOverview?: ArrivalStores;
  entities?: Entity[];
  dictionaries?: Dictionary[];
  placeholders?: Placeholder[];
  placeholderGroups?: PlaceholderGroup[];
  locations?: GameLocation[];
  traits?: Trait[];
  traitGroups?: TraitGroup[];
  stats?: Stat[];
  statGroups?: StatGroup[];
  items?: Item[];
  options?: WorldOption[];
}

/** A new copy of library or file content. The item holds the id the copy takes. */
export interface AddArrival {
  kind: 'add';
  item: LinkableContent;
  /** The library item the copy follows. Without it, the copy keeps the item's own link. */
  source?: LibrarySource;
  /** The author's answers to Connect World References. */
  answers: ConnectionPlan;
}

export type WorldArrival = AddArrival;

/** What Load read for the arriving items. */
export interface ArrivalReads {
  vrms: ReadonlyMap<string, LibraryVrm>;
  /** The world store's Avatar hashes, by store id. */
  vrmHashes: ReadonlyMap<string, string>;
  mediaHashes: MediaHashes;
}

export interface Arrived<W extends ArrivalWorld> {
  /** Add appends to the world's lists and changes no existing row. */
  world: W;
  /** Blueprint chips removed from the arriving text. */
  chipsRemoved: number;
}
