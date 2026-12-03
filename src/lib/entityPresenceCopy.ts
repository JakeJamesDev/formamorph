import type { PickMode } from '@/lib/entityPicking';

/** The labels and help lines of the Known In control and the canvas pick modes, shared by every surface that
 *  shows them. */

export type KnownInChoice = 'nearby' | 'nowhere' | 'picked';

export const KNOWN_IN_LABEL: Record<KnownInChoice, string> = {
  nearby: 'Nearby',
  nowhere: 'Nowhere',
  picked: 'Picked Locations',
};

/** The ⓘ body beside Known In. */
export const KNOWN_IN_INFO = `Sets where the AI gets this entity’s summary while it’s somewhere else

- **Nearby:** At locations Nearby to where it is
- **Nowhere:** At no other location
- **Picked Locations:** Anywhere inside the locations you pick`;

export const PICK_MODE_HELP: Record<PickMode, string> = {
  locations: 'Click a location to add it or remove it',
  knownIn: 'Click a location to pick it and every location inside it',
};

export const PICKED_IN_FULL_SCREEN_HELP = 'Pick its locations in full screen';

export const ROUTINE_MAP_HELP = 'Select a row to see only its locations';
