import { ownedStatTree } from '@/lib/ownedStatTree';
import type { World } from '@/types';
import { worldRules } from '../rules';

/** A world stat or group, an entity's node, or one of an entity's stat rows. Simple mode hides empty system nodes. */
export function holdsStat(id: string, { stats, statGroups = [], entities }: Pick<World, 'stats' | 'statGroups' | 'entities'>, advanced: boolean) {
  if (stats.some((held) => held.id === id) || statGroups.some((group) => group.id === id)) return true;
  const tree = ownedStatTree({ stats, statGroups }, entities, { emptySystemNodes: advanced });
  return tree.entityNodes.has(id) || tree.owned.has(id);
}

export const statsRules = worldRules((id, world, _view, advanced) => holdsStat(id, world, advanced));
