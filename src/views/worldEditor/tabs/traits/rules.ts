import { findOwnedItem } from '@/lib/ownedTraits';
import { ownedTraitTree } from '@/lib/traitTree';
import type { World } from '@/types';
import { worldRules } from '../rules';

/** A trait or group of the world or an entity, an entity's node, or a Link row. Simple mode hides empty system nodes. */
export function holdsTrait(id: string, { traits, traitGroups = [], entities }: Pick<World, 'traits' | 'traitGroups' | 'entities'>, advanced: boolean) {
  if (traits.some((held) => held.id === id) || traitGroups.some((group) => group.id === id) || findOwnedItem(entities, id)) return true;
  const tree = ownedTraitTree({ traits, traitGroups }, entities, [], { links: true, emptySystemNodes: advanced });
  return tree.entityNodes.has(id) || tree.linkRows.has(id);
}

export const traitsRules = worldRules((id, world, _view, advanced) => holdsTrait(id, world, advanced));
