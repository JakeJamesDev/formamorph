import type { PersonaPick } from '@/lib/persona';
import type { CharacterData, Dictionary, Entity, OwnedTraitPicks, WorldOptionValues } from '@/types';

/** The player's setup picks for a new game. An absent or null field reads as its default at the start. */
export interface NewGamePicks {
  /** The global trait ids. */
  traits?: string[];
  /** Entity id → the owned traits picked. */
  ownedTraits?: OwnedTraitPicks;
  /** Option id → value. A missing id starts on its default. */
  options?: WorldOptionValues;
  locationId?: string | null;
  /** The books left on. Absent reads the world's own. */
  dictionaries?: Dictionary[] | null;
  /** Library characters placed in the starting location, as runtime entities only. */
  characters?: Entity[] | null;
  /** Absent reads as absent: the start makes it None only where it needs a reference. */
  persona?: PersonaPick | null;
  avatar?: CharacterData | null;
}
