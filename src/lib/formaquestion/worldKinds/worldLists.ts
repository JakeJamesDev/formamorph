/**
 * Every list and field of the world, with how Formaquestion reads it. The index's input type and the slices it
 * compares come from here, so a list with no entry, or a read of a skipped one, fails typecheck.
 */
import type { World } from '@/types';
import type { WorldItemKind } from '../helpWorldSource';
import { isSkip, skip, temporarySkip, type Skip } from './skips';

/** A list whose items have pages of this kind. */
interface PagedList { page: WorldItemKind | readonly WorldItemKind[] }
/** A list other pages read, with the page it still lacks. */
interface ReadList { readFor: string; gap?: Skip }

const FOLDERS = skip('Editor folders: names the author sorts by, which the game never reads');

export const WORLD_LISTS = {
  id: skip('An id'),
  version: skip('The format stamp of the file'),
  worldOverview: { page: ['details', 'prompt'] },
  stats: { page: 'stat' },
  statGroups: { readFor: 'the Blueprint stats in Conditions, and the group on its stats’ pages' },
  locations: { page: 'location' },
  connections: { readFor: 'the Connections of a location' },
  entities: { page: 'entity' },
  entityGroups: { readFor: 'the placeholders in tree order' },
  placeholderGroups: FOLDERS,
  traits: { page: 'trait' },
  traitGroups: { readFor: 'the group names in Conditions, and the group on its traits’ pages' },
  statUpdates: skip('A legacy list no editor tab shows'),
  dictionaries: { page: ['book', 'dictionary'] },
  placeholders: { readFor: 'the chips in world text', gap: temporarySkip('12', 'The Placeholder page') },
  scripts: { page: 'script' },
  tools: { page: 'tool' },
  items: { page: 'item' },
  itemGroups: { readFor: 'the row order of the Scripts tab' },
  effectGroups: { readFor: 'the row order of the Scripts tab' },
  currencies: { page: 'equipment' },
  effects: { page: 'effect' },
  slots: { page: 'equipment' },
  bodies: { page: 'equipment' },
  placements: { page: 'equipment' },
  options: { page: 'option' },
} satisfies Record<keyof World, (PagedList & { gap?: Skip }) | ReadList | Skip>;

type Lists = typeof WORLD_LISTS;

/** A world slice the index reads. */
export type WorldIndexSlice = { [K in keyof Lists]: Lists[K] extends Skip ? never : K }[keyof Lists];

/** The world slices the index reads and compares. */
export const WORLD_INDEX_SLICES = (Object.keys(WORLD_LISTS) as (keyof Lists)[]).filter((key): key is WorldIndexSlice => !isSkip(WORLD_LISTS[key]));

/** What the index reads of a world: an editor's live world. */
export type WorldIndexInput = Pick<World, WorldIndexSlice>;
