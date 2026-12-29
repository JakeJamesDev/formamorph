import { resolveOwnerKey, WORLD_OWNER_KEY } from '@/lib/openingsTab';
import { worldRules, type TabRules } from '../rules';
import type { World } from '@/types';

/** This World, or a location or entity the world holds, even one the list hides. */
export const holdsOpeningsOwner = (id: string, { locations, entities }: Pick<World, 'locations' | 'entities'>) =>
  !!resolveOwnerKey(id, locations ?? [], entities ?? []);

/** A key no owner answers to any more falls back to This World. */
export const openingsRules: TabRules = { ...worldRules(holdsOpeningsOwner), replacement: () => WORLD_OWNER_KEY };
