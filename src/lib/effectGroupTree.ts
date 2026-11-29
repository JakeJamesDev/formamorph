// The Effects tab folder tree: the generic groupTree machinery bound to Effect/EffectGroup. Groups are
// editor-only and never reach the AI or the player.

import {
  buildTree, flattenTree, getDropProjection, applyDrop, duplicateNode, removeChildrenOf, removeGroupPromotingChildren,
  type FlatTreeNode, type TreeLeaf,
} from './groupTree';
import { remintEffectCopy } from './effects';
import type { Effect, EffectGroup } from '@/types';

export type FlatEffectNode = FlatTreeNode<EffectGroup, Effect>;

/** The Effects tab's rows, depth-first, each tagged with its parent and depth. */
export const flattenEffectTree = (groups: readonly EffectGroup[], effects: readonly Effect[]): FlatEffectNode[] =>
  flattenTree(buildTree(groups, effects));

/** Effects in the order the Effects tab shows them, for author-facing lists. Play reads the world's list. */
export const effectsInTabOrder = <L extends TreeLeaf>(groups: readonly EffectGroup[] | undefined, effects: readonly L[]): L[] =>
  flattenTree(buildTree(groups ?? [], effects)).flatMap((n) => (n.leaf ? [n.leaf] : []));

/** The tab's rows with every row below a collapsed group left out. */
export const visibleEffectRows = (
  groups: readonly EffectGroup[], effects: readonly Effect[], collapsed: Iterable<string>,
): FlatEffectNode[] => removeChildrenOf(flattenEffectTree(groups, effects), collapsed);

/** The depth a drag would drop the active row at, or null when it has no drop. */
export const effectDropDepth = (
  rows: FlatEffectNode[], activeId: string, overId: string, offsetLeft: number, indent: number,
): number | null => getDropProjection(rows, activeId, overId, offsetLeft, indent)?.depth ?? null;

/** Resolves a drag into new groups and Effects (re-parent and reindex). An illegal or unfound move changes nothing. */
export function applyEffectDrop(
  groups: EffectGroup[], effects: Effect[], collapsedIds: Iterable<string>,
  activeId: string, overId: string, offsetLeft: number, indent: number,
): { groups: EffectGroup[]; effects: Effect[] } {
  const r = applyDrop(groups, effects, collapsedIds, activeId, overId, offsetLeft, indent);
  return { groups: r.groups, effects: r.leaves };
}

/** How many Effects and Effect groups sit at the tree's root: the `order` a new root row takes. */
export const effectRootCount = (groups: readonly EffectGroup[], effects: readonly Effect[]): number =>
  effects.filter((e) => (e.groupId ?? null) === null).length + groups.filter((g) => g.parentId === null).length;

/** Deep-copies an Effect or a whole group, placing the copy right after the original. Each copied Effect gets
 *  fresh row ids. */
export function duplicateEffectNode(
  groups: EffectGroup[], effects: Effect[], id: string,
): { groups: EffectGroup[]; effects: Effect[]; newId: string } {
  const r = duplicateNode(groups, effects, id);
  if (r.leaves === effects) return { groups: r.groups, effects, newId: r.newId };
  const original = new Set(effects.map((e) => e.id));
  const next = r.leaves.map((e) => (original.has(e.id) ? e : remintEffectCopy(e)));
  // A copied Effect also sits right after its source in the world's list, which play reads.
  const at = effects.findIndex((e) => e.id === id);
  if (at >= 0) next.splice(at + 1, 0, next.pop()!);
  return { groups: r.groups, effects: next, newId: r.newId };
}

/** Deletes a group by the item group rule: its subgroups and Effects take its slot in the parent. */
export function removeEffectGroupNode(
  groups: EffectGroup[], effects: Effect[], id: string,
): { groups: EffectGroup[]; effects: Effect[] } {
  const r = removeGroupPromotingChildren(groups, effects, id);
  return { groups: r.groups, effects: r.leaves };
}
