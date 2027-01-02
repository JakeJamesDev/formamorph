import { EQUIPMENT_SOURCE_ID } from '@/lib/formaquestion/sharedPages';
import type { World } from '@/types';
import { worldRules } from '../rules';

/** The selection id of the pinned Equipment Settings entry; item ids are UUIDs, so it never meets one. */
export const EQUIPMENT_ID = EQUIPMENT_SOURCE_ID;
/** The selection id of the pinned Currencies entry. */
// eslint-disable-next-line no-restricted-syntax -- selection id, not text
export const CURRENCIES_ID = 'currencies';

/** A pinned entry, an item or one of its groups. */
export const holdsItem = (id: string, { items, itemGroups }: Pick<World, 'items' | 'itemGroups'>) =>
  id === EQUIPMENT_ID || id === CURRENCIES_ID || !!items?.some((held) => held.id === id) || !!itemGroups?.some((group) => group.id === id);

export const itemsRules = worldRules(holdsItem);
