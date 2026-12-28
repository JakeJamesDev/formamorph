import type { LibrarySource, LinkableContent } from '@/lib/linkedContent';
import type { MediaHashes } from '@/lib/mediaList';
import type { LibraryVrm } from '@/lib/vrmPickMatch';
import type { InstalledSource } from '@/lib/worldDependencies';
import type { ConnectionPlan } from '@/lib/worldReferences';
import type {
  Body, Dictionary, Effect, EffectGroup, Entity, EntityGroup, GameLocation, Item, Placeholder, PlaceholderGroup, Skill, SkillGroup, Slot,
  Stat, StatGroup, Trait, TraitGroup, WorldOption, WorldOverview,
} from '@/types';

/** The two stores an arriving file or Avatar goes into. */
export type ArrivalStores = Pick<WorldOverview, 'vrmStore' | 'mediaList'>;

/** The parts of a world an arrival reads and writes, under their stored names. */
export interface ArrivalWorld {
  worldOverview?: ArrivalStores;
  entities?: Entity[];
  entityGroups?: EntityGroup[];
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
  skills?: Skill[];
  skillGroups?: SkillGroup[];
  effects?: Effect[];
  effectGroups?: EffectGroup[];
  slots?: Slot[];
  bodies?: Body[];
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

/** One component the update must not overwrite, and what happens to its record instead. */
export interface ProtectedCopy {
  /** The copy in the installed world. */
  itemId: string;
  sourceId: string;
  action: 'keep' | 'unlink';
  /** Where the run put the source in the library. Keep Mine rewrites the copy's record from it, so a copy
   *  still follows the item even when the library stored it under a fresh id. */
  installed?: InstalledSource;
  /** The player chose Keep Mine for a source the run could not install, so the decline is still recorded. */
  declines?: boolean;
  /** The world no longer requires this source, so the author may have embedded their copy of it with no
   *  record at all. Only such a copy is matched by name, because only such a copy has nothing else to
   *  match on. A source still required always publishes a copy naming it. */
  embedded?: boolean;
}

/** A copy of the previous world that stands in for the new version's, with every part it uses. */
export interface KeepArrival extends ProtectedCopy {
  kind: 'keep';
  /** The world before the update, in its current form. */
  previous: ArrivalWorld;
}

/** The library item's current content for a copy the world already holds. */
export interface UpdateArrival {
  kind: 'update';
  /** The copy's id in the world. A world without it stays as it is. */
  copyId: string;
  item: LinkableContent;
  /** The library item the copy follows afterwards. */
  source: LibrarySource;
}

export type WorldArrival = AddArrival | UpdateArrival | KeepArrival;

/** What Load read for the arriving items. */
export interface ArrivalReads {
  vrms: ReadonlyMap<string, LibraryVrm>;
  /** The world store's Avatar hashes, by store id. */
  vrmHashes: ReadonlyMap<string, string>;
  mediaHashes: MediaHashes;
}

export interface Arrived<W extends ArrivalWorld> {
  /** Add appends to the world's lists and changes no existing row. Update also rewrites its own copy's row. */
  world: W;
  /** Blueprint chips removed from the arriving text. */
  chipsRemoved: number;
}
