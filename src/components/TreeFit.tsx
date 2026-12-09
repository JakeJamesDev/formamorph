import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { ListCollapse } from '@/components/treeCollapse';
import { ROW_ESTIMATE, ROW_GAP } from '@/components/VirtualRowList';
import { ancestorIdsAt, treeFitRows, type TreePlace } from '@/lib/treeFit';

const viewportOf = (el: HTMLElement | null) => el?.closest<HTMLElement>('[data-radix-scroll-area-viewport]') ?? null;

const BODY = '#fit-body';

/** Each group body's own height: the frame around its rows (`data-tree-body`), which folds away with them. Its
 *  child rows and nested bodies drop out, an unmounted child row at the virtual list's estimate. */
function bodyHeights(root: HTMLElement, rows: readonly TreePlace[], mounted: ReadonlyMap<string, HTMLElement>): Map<string, number> {
  const heights = new Map<string, number>();
  root.querySelectorAll<HTMLElement>('[data-tree-body]').forEach((body) => {
    const id = body.dataset.treeBody ?? '';
    const at = rows.findIndex((row) => row.id === id);
    if (at < 0) return;
    let inner = 0;
    body.querySelectorAll<HTMLElement>('[data-tree-row], [data-tree-body]').forEach((el) => {
      if (el.parentElement?.closest('[data-tree-body]') !== body) return;
      inner += el.hasAttribute('data-tree-row') ? el.offsetHeight + ROW_GAP : el.offsetHeight;
    });
    for (let i = at + 1; i < rows.length && rows[i].depth > rows[at].depth; i++) {
      if (rows[i].depth === rows[at].depth + 1 && !mounted.has(rows[i].id)) inner += ROW_ESTIMATE + ROW_GAP;
    }
    heights.set(id, Math.max(0, body.offsetHeight - inner));
  });
  return heights;
}

/** The rows with each measured body as a leaf right under its group. */
function withBodies(rows: readonly TreePlace[], bodies: ReadonlyMap<string, number>): TreePlace[] {
  if (!bodies.size) return [...rows];
  return rows.flatMap((row) => (bodies.has(row.id) ? [row, { id: `${row.id}${BODY}`, depth: row.depth + 1 }] : [row]));
}

/**
 * Fits a List Editor tree to its scroll viewport while the fit owns the fold: before paint when the tree first
 * shows, when it shows at another height or in another view, and on every resize.
 */
export function TreeFit({ collapse, selectedId, children }: {
  collapse: ListCollapse;
  /** Its groups stay open through the fit. */
  selectedId: string | null;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const handle = collapse.state.fit;
  const auto = !!handle?.auto && !!collapse.rows;
  const latest = useRef({ handle, collapse, selectedId });
  latest.current = { handle, collapse, selectedId };

  // A fit made at another height or in another view is due again.
  useLayoutEffect(() => {
    const { handle: fit } = latest.current;
    const viewport = viewportOf(ref.current);
    if (!auto || !fit?.stamp || !viewport) return;
    if (fit.stamp.height !== viewport.clientHeight || fit.stamp.view !== collapse.view) fit.refit();
  }, [auto, collapse.view]);

  const due = auto && handle?.stamp === null;
  // Measures the fully open tree that a due fit draws, in the same commit, so no open frame paints.
  useLayoutEffect(() => {
    const root = ref.current;
    const viewport = viewportOf(root);
    const content = viewport?.firstElementChild;
    const { handle: fit, collapse: { rows, view }, selectedId: selection } = latest.current;
    if (!due || !fit || !rows || !root || !viewport || !(content instanceof HTMLElement)) return;
    const mounted = new Map<string, HTMLElement>();
    root.querySelectorAll<HTMLElement>('[data-tree-row]').forEach((el) => mounted.set(el.dataset.treeRow ?? '', el));
    const bodies = bodyHeights(root, rows, mounted);
    const fitRows = treeFitRows(withBodies(rows, bodies), (id) => {
      if (id.endsWith(BODY)) return bodies.get(id.slice(0, -BODY.length)) ?? 0;
      // A row the virtual list has not mounted counts at its estimate.
      return (mounted.get(id)?.offsetHeight ?? ROW_ESTIMATE) + ROW_GAP;
    });
    const rowsHeight = fitRows.reduce((sum, row) => sum + row.height, 0);
    const held = new Set(selection === null ? [] : ancestorIdsAt(rows, rows.findIndex((row) => row.id === selection)));
    fit.apply(fitRows, content.offsetHeight - rowsHeight, held, { height: viewport.clientHeight, view });
  }, [due]);

  // Until the author folds by hand, a resize of the window or the list fits again.
  useEffect(() => {
    const viewport = viewportOf(ref.current);
    if (!auto || !viewport) return;
    const refit = () => latest.current.handle?.refit();
    window.addEventListener('resize', refit);
    let height = viewport.clientHeight;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      if (viewport.clientHeight === height) return;
      height = viewport.clientHeight;
      refit();
    });
    observer?.observe(viewport);
    return () => {
      window.removeEventListener('resize', refit);
      observer?.disconnect();
    };
  }, [auto]);

  return <div ref={ref} className="contents">{children}</div>;
}
