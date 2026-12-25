// The Skills tab folder tree: the generic groupTree machinery bound to Skill/SkillGroup. Groups are
// editor-only and never reach the AI or the player.

import {
  buildTree, flattenTree, getDropProjection, applyDrop, duplicateNode, removeChildrenOf, removeGroupPromotingChildren,
  type FlatTreeNode, type TreeLeaf,
} from './groupTree';
import { remintSkillCopy } from './skills';
import type { Skill, SkillGroup } from '@/types';

export type FlatSkillNode = FlatTreeNode<SkillGroup, Skill>;

/** The Skills tab's rows, depth-first, each tagged with its parent and depth. */
export const flattenSkillTree = (groups: readonly SkillGroup[], skills: readonly Skill[]): FlatSkillNode[] =>
  flattenTree(buildTree(groups, skills));

/** Skills in the order the Skills tab shows them, for author-facing lists. */
export const skillsInTabOrder = <L extends TreeLeaf>(groups: readonly SkillGroup[] | undefined, skills: readonly L[]): L[] =>
  flattenTree(buildTree(groups ?? [], skills)).flatMap((n) => (n.leaf ? [n.leaf] : []));

/** The tab's rows with every row below a collapsed group left out. */
export const visibleSkillRows = (
  groups: readonly SkillGroup[], skills: readonly Skill[], collapsed: Iterable<string>,
): FlatSkillNode[] => removeChildrenOf(flattenSkillTree(groups, skills), collapsed);

/** The depth a drag would drop the active row at, or null when it has no drop. */
export const skillDropDepth = (
  rows: FlatSkillNode[], activeId: string, overId: string, offsetLeft: number, indent: number,
): number | null => getDropProjection(rows, activeId, overId, offsetLeft, indent)?.depth ?? null;

/** Resolves a drag into new groups and Skills (re-parent and reindex). An illegal or unfound move changes nothing. */
export function applySkillDrop(
  groups: SkillGroup[], skills: Skill[], collapsedIds: Iterable<string>,
  activeId: string, overId: string, offsetLeft: number, indent: number,
): { groups: SkillGroup[]; skills: Skill[] } {
  const r = applyDrop(groups, skills, collapsedIds, activeId, overId, offsetLeft, indent);
  return { groups: r.groups, skills: r.leaves };
}

/** How many Skills and Skill groups sit at the tree's root: the `order` a new root row takes. */
export const skillRootCount = (groups: readonly SkillGroup[], skills: readonly Skill[]): number =>
  skills.filter((e) => (e.groupId ?? null) === null).length + groups.filter((g) => g.parentId === null).length;

/** Deep-copies a Skill or a whole group, placing the copy right after the original. Each copied Skill gets
 *  fresh row and script ids. */
export function duplicateSkillNode(
  groups: SkillGroup[], skills: Skill[], id: string,
): { groups: SkillGroup[]; skills: Skill[]; newId: string } {
  const r = duplicateNode(groups, skills, id);
  if (r.leaves === skills) return { groups: r.groups, skills, newId: r.newId };
  const original = new Set(skills.map((e) => e.id));
  const next = r.leaves.map((e) => (original.has(e.id) ? e : remintSkillCopy(e)));
  // A copied Skill also sits right after its source in the world's list.
  const at = skills.findIndex((e) => e.id === id);
  if (at >= 0) next.splice(at + 1, 0, next.pop()!);
  return { groups: r.groups, skills: next, newId: r.newId };
}

/** Deletes a group by the item group rule: its subgroups and Skills take its slot in the parent. */
export function removeSkillGroupNode(
  groups: SkillGroup[], skills: Skill[], id: string,
): { groups: SkillGroup[]; skills: Skill[] } {
  const r = removeGroupPromotingChildren(groups, skills, id);
  return { groups: r.groups, skills: r.leaves };
}
