/**
 * The group guides beside each row of a flattened tree, from its rows' depths in display order. Entry `k`
 * of a row's guides is true while the group at depth `k` above it holds another row below this one, and
 * false on that group's last row, where the guide ends in a corner.
 */
export function treeGuides(depths: readonly number[]): boolean[][] {
  return depths.map((depth, i) => {
    const next = depths[i + 1] ?? -1;
    return Array.from({ length: depth }, (_, k) => next > k);
  });
}
