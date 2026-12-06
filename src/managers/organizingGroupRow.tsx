import { i18n } from '@/i18n/instance';
import type { TreeRowSpec } from './SortableTree';

/** How many rows sit directly in each group, from every row's parent id. */
export function childCounts(parentIds: Iterable<string | null | undefined>): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const id of parentIds) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/** The row of a group that holds only a name and a position, with its direct-child count. A group with
 *  authored fields that play or the AI reads keeps the plain group row. */
export const organizingGroupRow = (count: number) => ({
  lead: 'chevron',
  collapseLabels: [
    i18n.t(($) => $.editor.organizingGroupRow.expandGroup),
    i18n.t(($) => $.editor.organizingGroupRow.collapseGroup),
  ],
  heading: 'folder',
  meta: count || undefined,
}) satisfies Partial<TreeRowSpec>;
