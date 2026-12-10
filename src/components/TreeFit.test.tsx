import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { TreeFit } from '@/components/TreeFit';
import { treeParentIds, useTreeCollapseStore } from '@/components/treeCollapse';
import { mockTreeLayout, shownTreeRows, treeLayout } from '@/test/treeFitLayout';

// a > a1 > a1x and b > b1 > b1x. Each row is 44 px with the gap; the list's fixed part adds 40.
const ROWS = [
  { id: 'a', depth: 0 }, { id: 'a1', depth: 1 }, { id: 'a1x', depth: 2 },
  { id: 'b', depth: 0 }, { id: 'b1', depth: 1 }, { id: 'b1x', depth: 2 },
];

/** c > c1 > c1x: the host's other view, under the same key. */
const OTHER_VIEW = [{ id: 'c', depth: 0 }, { id: 'c1', depth: 1 }, { id: 'c1x', depth: 2 }];

/** A bare tree that draws what the closed set leaves open, as every List Editor tree does. */
function Tree({ rows = ROWS, view }: { rows?: typeof ROWS; view?: string }) {
  const state = useTreeCollapseStore().stateFor('tree');
  const closed = state.value.collapsed;
  const hidden = new Set<string>();
  rows.forEach((row, i) => {
    if (!closed.has(row.id) && !hidden.has(row.id)) return;
    for (let j = i + 1; j < rows.length && rows[j].depth > row.depth; j++) hidden.add(rows[j].id);
  });
  return (
    <ScrollArea className="h-full">
      <TreeFit collapse={{ noun: 'scripts', parents: treeParentIds(rows), rows, view, state }} selectedId={null}>
        {rows.filter((row) => !hidden.has(row.id)).map((row) => <div key={row.id} data-tree-row={row.id}>{row.id}</div>)}
      </TreeFit>
    </ScrollArea>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TreeFit', () => {
  it('fits again when the host shows another tree under the same key', () => {
    mockTreeLayout();
    treeLayout.available = 140;
    const view = render(<Tree view="first" />);
    expect(shownTreeRows()).toEqual(['a', 'b']);
    // At the same height: c and c1 take 40 + 88, so only c1 folds.
    view.rerender(<Tree rows={OTHER_VIEW} view="second" />);
    expect(shownTreeRows()).toEqual(['c', 'c1']);
  });

  it('folds a refit in the frame that measures it, so no fully open frame paints', async () => {
    mockTreeLayout();
    // Too short for anything but the top level.
    treeLayout.available = 140;
    render(<Tree />);
    expect(shownTreeRows()).toEqual(['a', 'b']);

    // Each microtask checkpoint comes before the browser may paint; record what each one would show.
    const seen: string[][] = [];
    const observer = new MutationObserver(() => { seen.push(shownTreeRows()); });
    observer.observe(document.body, { childList: true, subtree: true });
    // Outside act, React schedules the resize's update as the browser does.
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const actEnvironment = scope.IS_REACT_ACT_ENVIRONMENT;
    scope.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      // Room for depth 1 (40 + 4 × 44 = 216), not for the leaves.
      treeLayout.available = 240;
      window.dispatchEvent(new Event('resize'));
      await new Promise((settle) => { setTimeout(settle, 50); });
    } finally {
      observer.disconnect();
      scope.IS_REACT_ACT_ENVIRONMENT = actEnvironment;
    }
    expect(shownTreeRows()).toEqual(['a', 'a1', 'b', 'b1']);
    expect(seen.length, 'the observer saw the refit').toBeGreaterThan(0);
    expect(seen.filter((rows) => rows.includes('a1x'))).toEqual([]);
  });
});
