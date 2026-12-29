import { holdsPlaceholderRow } from '@/managers/useWorldPlaceholdersAdapter';
import { allPlaceholders, placeholderOwnerRef, placeholderOwners, type PlaceholderHomesWorld } from '@/lib/placeholderHomes';
import { ownerIdOfNode, placeholderTreeNodes } from '@/lib/placeholderScopes';
import { placeholderSelection } from '@/lib/placeholderTree';
import { worldRules } from '../rules';

/** A tree row or folder, an entity or book node, or a bare placeholder id. */
export const holdsPlaceholder = (id: string, world: PlaceholderHomesWorld) =>
  holdsPlaceholderRow(id, () => new Set(placeholderTreeNodes(world).map((n) => n.id)), allPlaceholders(world), world);

/** What a selection's panel is: whose it is, and whether it is the tabbed panel that fills the pane. */
export function placeholderPanel(id: string, world: PlaceholderHomesWorld): { ownerId?: string; fills: boolean } {
  if (world.placeholderGroups?.some((g) => g.id === id)) return { fills: false };
  const nodeOwner = ownerIdOfNode(id);
  if (nodeOwner && placeholderOwnerRef(world, nodeOwner)) return { ownerId: nodeOwner, fills: false };
  const placeholders = allPlaceholders(world);
  const row = placeholderSelection(placeholders, id)?.row;
  if (!row) return { fills: false };
  const { id: placeholderId, blueprintId } = row.placeholder;
  return { ownerId: placeholderOwners(world).get(placeholderId)?.id, fills: !(blueprintId && placeholders.some((p) => p.id === blueprintId)) };
}

export const placeholdersRules = worldRules(holdsPlaceholder);
