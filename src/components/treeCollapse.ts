import { useCallback, useRef, useState } from 'react';
import { collapsedAtCut, fitCutDepth, type FitRow, type TreePlace } from '@/lib/treeFit';

/** A tree's closed parent rows, and the selection whose parents it last opened. */
export type TreeCollapseState = { collapsed: Set<string>; revealed: string | null };

export const OPEN_TREE: TreeCollapseState = { collapsed: new Set(), revealed: null };

/** Opens the given groups and, when one is given, records the selection as revealed. Unchanged when nothing changes. */
export function revealKeys(prev: TreeCollapseState, keys: readonly string[], selectedId?: string): TreeCollapseState {
  const hidden = keys.some((key) => prev.collapsed.has(key));
  const revealed = selectedId ?? prev.revealed;
  if (!hidden && prev.revealed === revealed) return prev;
  return { collapsed: hidden ? new Set([...prev.collapsed].filter((key) => !keys.includes(key))) : prev.collapsed, revealed };
}

/** What a fit measured against: the list's height and the host's view of the tree. */
export type FitStamp = { height: number; view: string | undefined };

/** A store's hold on the fit, for the List Editor that measures; trees never read it. */
export type TreeFitHandle = {
  /** False once the author has folded the tree by hand. */
  auto: boolean;
  /** What the last fit measured against, or null while a fit is due and the tree draws fully open. */
  stamp: FitStamp | null;
  /** Draws the tree fully open for a new fit. */
  refit: () => void;
  /** Folds the deepest parent levels until the rows fit, holding `held` open. */
  apply: (rows: readonly FitRow[], fixedHeight: number, held: ReadonlySet<string>, stamp: FitStamp) => void;
};

/** A tree's collapse state, held by its host so it outlives the tree. */
export type TreeCollapse = {
  value: TreeCollapseState;
  /** The author's own fold: a toggle, Collapse All or Expand All. */
  update: (next: (prev: TreeCollapseState) => TreeCollapseState) => void;
  /** Opens groups so a row shows, leaving the fold with the fit; records `selectedId` as revealed when given. */
  reveal: (keys: readonly string[], selectedId?: string) => void;
  /** Set by a store, for the List Editor's fit. */
  fit?: TreeFitHandle;
};

/** A tree's collapse state kept by the tree itself, for a host that does not hold one. */
export function useLocalTreeCollapse(): TreeCollapse {
  const [value, setValue] = useState<TreeCollapseState>(OPEN_TREE);
  const reveal = useCallback((keys: readonly string[], selectedId?: string) => setValue((prev) => revealKeys(prev, keys, selectedId)), []);
  return { value, update: setValue, reveal };
}

/** What a list with a Collapse All button holds. */
export type CollapseNoun =
  | 'bodies' | 'connections' | 'effects' | 'entities' | 'entries' | 'groups' | 'items'
  | 'locations' | 'openings' | 'placeholders' | 'scripts' | 'skills' | 'stats' | 'traits' | 'values';

/** What a List Editor adapter offers its toolbar's Collapse All button. */
export type ListCollapse = {
  /** What the tree lists: `locations` reads "Collapse all locations". */
  noun: CollapseNoun;
  /** Every parent row of the full tree, or null while no tree is shown. */
  parents: readonly string[] | null;
  state: TreeCollapse;
  /** The shown tree's rows in depth order, with every group open; the List Editor fits the tree to them. */
  rows?: readonly TreePlace[];
  /** Which of the host's trees shows, for a host that swaps trees under one key. */
  view?: string;
};

/** Every row that has a deeper row right below it, in a flat depth-ordered tree. */
export function treeParentIds(rows: readonly TreePlace[]): string[] {
  return rows.filter((row, i) => (rows[i + 1]?.depth ?? -1) > row.depth).map((row) => row.id);
}

/** One tree's folds: `auto` folds what the last fit cut; `manual` is the author's own fold. */
export type TreeKeyState =
  | { mode: 'auto'; closed: ReadonlySet<string>; held: ReadonlySet<string>; stamp: FitStamp | null; revealed: string | null }
  | { mode: 'manual'; collapsed: Set<string>; revealed: string | null };

const NONE: ReadonlySet<string> = new Set();
export const UNFITTED: TreeKeyState = { mode: 'auto', closed: NONE, held: NONE, stamp: null, revealed: null };

// One value per state, so a tree that compares its closed set by identity redraws only on a change.
const values = new WeakMap<TreeKeyState, TreeCollapseState>();
function valueOf(state: TreeKeyState): TreeCollapseState {
  let value = values.get(state);
  if (!value) {
    const collapsed = state.mode === 'manual' ? state.collapsed : new Set(state.stamp ? state.closed : NONE);
    value = { collapsed, revealed: state.revealed };
    values.set(state, value);
  }
  return value;
}

function afterUpdate(state: TreeKeyState, next: (prev: TreeCollapseState) => TreeCollapseState): TreeKeyState {
  const was = valueOf(state);
  const now = next(was);
  if (now === was) return state;
  if (now.collapsed === was.collapsed) return { ...state, revealed: now.revealed };
  return { mode: 'manual', collapsed: now.collapsed, revealed: now.revealed };
}

/** Drops the last reveal, so the tree reveals its selection again, even one it already revealed. */
export function forgetReveal(state: TreeKeyState): TreeKeyState {
  return state.revealed === null ? state : { ...state, revealed: null };
}

/** Whether `next` draws as `held` does, so a newly recorded reveal redraws nothing. A forgotten one must reach the tree. */
export function drawsSame(held: TreeKeyState, next: TreeKeyState): boolean {
  if (next.revealed === null) return false;
  if (held.mode === 'manual') return next.mode === 'manual' && held.collapsed === next.collapsed;
  return next.mode === 'auto' && held.stamp === next.stamp
    && held.closed.size === next.closed.size && [...held.closed].every((key) => next.closed.has(key));
}

function afterReveal(state: TreeKeyState, keys: readonly string[], selectedId?: string): TreeKeyState {
  if (state.mode === 'manual') {
    const was = valueOf(state);
    const now = revealKeys(was, keys, selectedId);
    return now === was ? state : { mode: 'manual', collapsed: now.collapsed, revealed: now.revealed };
  }
  const reveal = selectedId ?? state.revealed;
  if (keys.every((key) => state.held.has(key)) && reveal === state.revealed) return state;
  return {
    ...state,
    held: new Set([...state.held, ...keys]),
    closed: new Set([...state.closed].filter((key) => !keys.includes(key))),
    revealed: reveal,
  };
}

function closedByFit(rows: readonly FitRow[], fixedHeight: number, available: number, held: ReadonlySet<string>) {
  const cut = fitCutDepth(rows, fixedHeight, available, held);
  return new Set(rows.filter((row) => collapsedAtCut(row, cut, held)).map((row) => row.id));
}

export type TreeCollapseStore = {
  stateFor: (key: string) => TreeCollapse;
  /** Asks the key's tree to open the groups above its selection again, as a navigation from outside it does. */
  requestReveal: (key: string) => void;
  /** Forgets every key's state, so each tree fits again when it next shows. */
  reset: () => void;
};

type KeyActions = Pick<TreeCollapse, 'update' | 'reveal'> & Pick<TreeFitHandle, 'refit' | 'apply'>;

type ChangeTree = (key: string, next: (prev: TreeKeyState) => TreeKeyState) => void;

/** The collapse calls over states a host holds. `change` must keep one identity. A key's functions stay the same. */
export function useTreeCollapseOver(
  states: Partial<Record<string, TreeKeyState>>, change: ChangeTree,
): Pick<TreeCollapseStore, 'stateFor' | 'requestReveal'> {
  const actions = useRef(new Map<string, KeyActions>());
  const actionsFor = useCallback((key: string) => {
    let found = actions.current.get(key);
    if (!found) {
      const edit = (next: (prev: TreeKeyState) => TreeKeyState) => change(key, next);
      found = {
        update: (next) => edit((state) => afterUpdate(state, next)),
        reveal: (keys, selectedId) => edit((state) => afterReveal(state, keys, selectedId)),
        refit: () => edit((state) => (state.mode === 'auto' && state.stamp ? { ...state, stamp: null } : state)),
        apply: (rows, fixedHeight, held, stamp) => edit((state) => (state.mode === 'auto'
          ? { ...state, closed: closedByFit(rows, fixedHeight, stamp.height, held), held, stamp }
          : state)),
      };
      actions.current.set(key, found);
    }
    return found;
  }, [change]);
  const stateFor = useCallback((key: string): TreeCollapse => {
    const state = states[key] ?? UNFITTED;
    const { update, reveal, refit, apply } = actionsFor(key);
    return {
      value: valueOf(state),
      update,
      reveal,
      fit: { auto: state.mode === 'auto', stamp: state.mode === 'auto' ? state.stamp : null, refit, apply },
    };
  }, [states, actionsFor]);
  const requestReveal = useCallback((key: string) => change(key, forgetReveal), [change]);
  return { stateFor, requestReveal };
}

/** One collapse state per key, for as long as the host stays mounted. A key starts in `auto`, fitted by the List
 *  Editor, and moves to `manual` on the author's first fold. */
export function useTreeCollapseStore(): TreeCollapseStore {
  const [states, setStates] = useState<Partial<Record<string, TreeKeyState>>>({});
  const change = useCallback<ChangeTree>((key, next) => setStates((prev) => {
    const was = prev[key] ?? UNFITTED;
    const now = next(was);
    return now === was ? prev : { ...prev, [key]: now };
  }), []);
  const { stateFor, requestReveal } = useTreeCollapseOver(states, change);
  const reset = useCallback(() => setStates((prev) => (Object.keys(prev).length ? {} : prev)), []);
  return { stateFor, requestReveal, reset };
}
