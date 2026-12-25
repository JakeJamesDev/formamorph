// The Placeholders tab's Blueprints group: a system folder at the root whose shared placeholders are
// blueprints, read per owner through copies (see lib/blueprints) and never as World placeholders. A chip or
// pin naming a blueprint belongs in blueprint-side text only: a world trait or group, a blueprint's values,
// a copy's values. lib/blueprintMove refuses a move across the group's edge that would strand one.

import { ancestors } from './ancestors';
import { isDescendantPlaceholderGroup, placeholderGroupOf } from './placeholderGroups';
import type { PlaceholderHomesWorld } from './placeholderHomes';
import type { Placeholder, PlaceholderGroup } from '@/types';

/** The world's Blueprints group, when the author added one. */
export const blueprintsPlaceholderGroup = (groups: readonly PlaceholderGroup[]): PlaceholderGroup | undefined =>
  groups.find((g) => g.system === 'blueprints');

/** The shared placeholders in the Blueprints group or any folder below it. */
export function blueprintIds(world: PlaceholderHomesWorld): Set<string> {
  const groups = world.placeholderGroups ?? [];
  const root = blueprintsPlaceholderGroup(groups);
  if (!root) return new Set();
  return new Set((world.placeholders ?? []).flatMap((p) => {
    const groupId = placeholderGroupOf(groups, p);
    return groupId !== null && isDescendantPlaceholderGroup(groups, root.id, groupId) ? [p.id] : [];
  }));
}

/** The world's blueprints: its shared placeholders in the Blueprints group or any folder below it. */
export function worldBlueprints(world: PlaceholderHomesWorld): Placeholder[] {
  const ids = blueprintIds(world);
  return (world.placeholders ?? []).filter((p) => ids.has(p.id));
}

/** The top-level placeholder `p` sits under, walking its owners through `byId`. */
export function rootPlaceholder(p: Placeholder, byId: ReadonlyMap<string, Placeholder>): Placeholder {
  const ownerOf = (id: string) => {
    const owner = byId.get(id)?.ownerId;
    return owner && byId.has(owner) ? owner : null;
  };
  const top = ancestors(p.id, ownerOf).pop();
  return (top && byId.get(top)) || p;
}

/** How the tree and the notices name a copy. */
export const copyName = (ownerName: string, blueprintName: string): string => `${ownerName}.${blueprintName}`;
