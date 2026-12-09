/** The fit that opens a tree folded just enough to show it without a scroll: the Enter World trait nav and every
 *  List Editor tree use it. */

/** A row as the fit sees it: its place in the tree and its height with the tree fully expanded. */
export interface FitRow {
  id: string;
  depth: number;
  hasChildren: boolean;
  ancestorIds: readonly string[];
  height: number;
}

/** Whether a parent row is folded under `cut`: at or below the cut depth, and not held open. */
export const collapsedAtCut = (row: Pick<FitRow, 'id' | 'depth' | 'hasChildren'>, cut: number, held: ReadonlySet<string>) =>
  row.hasChildren && row.depth >= cut && !held.has(row.id);

/** The shallowest-needed cut depth: folds the deepest parent level first, one level at a time, until the
 *  visible rows plus `fixedHeight` fit in `available`. Stops at the top level even when it still overflows.
 *  Infinity means nothing folds. */
export const fitCutDepth = (
  rows: readonly FitRow[], fixedHeight: number, available: number, held: ReadonlySet<string>,
): number => {
  const fits = (cut: number) => {
    const folded = new Set(rows.filter((row) => collapsedAtCut(row, cut, held)).map((row) => row.id));
    const visible = rows.filter((row) => !row.ancestorIds.some((id) => folded.has(id)));
    return fixedHeight + visible.reduce((sum, row) => sum + row.height, 0) <= available;
  };
  if (fits(Infinity)) return Infinity;
  const parentDepths = [...new Set(rows.filter((row) => row.hasChildren).map((row) => row.depth))].sort((a, b) => b - a);
  for (const depth of parentDepths) {
    if (fits(depth)) return depth;
  }
  return parentDepths.at(-1) ?? Infinity;
};

/** A row's place in a flat depth-ordered tree. */
export type TreePlace = { id: string; depth: number };

/** The ids of the rows above `rows[at]`, from its parent up to the top level. */
export function ancestorIdsAt(rows: readonly TreePlace[], at: number): string[] {
  const above: string[] = [];
  for (let i = at - 1, depth = rows[at]?.depth ?? 0; i >= 0 && depth > 0; i--) {
    if (rows[i].depth < depth) { above.push(rows[i].id); depth = rows[i].depth; }
  }
  return above;
}

/** A flat depth-ordered tree as fit rows, each at `heightOf` its id. */
export function treeFitRows(rows: readonly TreePlace[], heightOf: (id: string) => number): FitRow[] {
  const path: TreePlace[] = [];
  return rows.map((row, i) => {
    while (path.length && path[path.length - 1].depth >= row.depth) path.pop();
    const fit = {
      id: row.id,
      depth: row.depth,
      hasChildren: (rows[i + 1]?.depth ?? -1) > row.depth,
      ancestorIds: path.map((above) => above.id),
      height: heightOf(row.id),
    };
    path.push(row);
    return fit;
  });
}
