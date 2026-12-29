import { createContext, useCallback, useContext, useMemo } from 'react';
import { useStoreSlice, useStoreSlices } from '@/contexts/storeSlice';
import { drawsSame, useTreeCollapseOver, type TreeKeyState } from '@/components/treeCollapse';
import type { ListSearch } from '@/components/listToolbarHooks';
import { EDITOR_VIEW_TABS, perTabKey, type EditorViewState, type EditorViewStore } from '@/lib/editorViewState';
import type { RevealTab } from '@/lib/historyReveal';
import type { SliceSetter } from '@/lib/sliceStore';

export const EditorViewStoreContext = createContext<EditorViewStore | null>(null);

/** The mounted editor's Editor View Store. */
export function useEditorViewStore(): EditorViewStore {
  const store = useContext(EditorViewStoreContext);
  if (!store) throw new Error('useEditorViewStore must be used within a World Editor');
  return store;
}

/** One Editor View Store value; re-renders only when that value changes. */
export function useEditorView<K extends keyof EditorViewState>(key: K): EditorViewState[K] {
  return useStoreSlice(useEditorViewStore(), key) as EditorViewState[K];
}

/** The write to one value; one identity for the editor's life. */
export function useEditorViewSetter<K extends keyof EditorViewState>(key: K): SliceSetter<EditorViewState[K]> {
  return useEditorViewStore().setters[key] as unknown as SliceSetter<EditorViewState[K]>;
}

const selectionKeys = EDITOR_VIEW_TABS.map((tab) => perTabKey('selection', tab));
const foldKeys = EDITOR_VIEW_TABS.map((tab) => perTabKey('folds', tab));
const byTab = <T,>(values: readonly T[]) =>
  Object.fromEntries(EDITOR_VIEW_TABS.map((tab, i) => [tab, values[i]])) as Record<RevealTab, T>;

/** Every tab's selection. */
export function useEditorSelections(): Record<RevealTab, string | null> {
  const values = useStoreSlices(useEditorViewStore(), selectionKeys) as readonly (string | null)[];
  return useMemo(() => byTab(values), [values]);
}

/** Each tab's tree folds, kept in the store. */
export function useEditorTreeCollapse() {
  const store = useEditorViewStore();
  const values = useStoreSlices(store, foldKeys) as readonly TreeKeyState[];
  const states = useMemo(() => byTab(values), [values]);
  const change = useCallback(
    (key: string, next: (prev: TreeKeyState) => TreeKeyState) => store.set(perTabKey('folds', key as RevealTab), next),
    [store],
  );
  return useTreeCollapseOver(states, change);
}

/** One tab's tree folds; another tab's fold or a newly recorded reveal redraws nothing here. */
export function useEditorTabCollapse(tab: RevealTab) {
  const store = useEditorViewStore();
  const state = useStoreSlice(store, perTabKey('folds', tab), drawsSame as (held: unknown, next: unknown) => boolean) as TreeKeyState;
  const states = useMemo(() => ({ [tab]: state }), [tab, state]);
  const change = useCallback(
    (_key: string, next: (prev: TreeKeyState) => TreeKeyState) => store.set(perTabKey('folds', tab), next),
    [store, tab],
  );
  return useTreeCollapseOver(states, change).stateFor(tab);
}

/** The editor's list filter, shaped for the list toolbar. */
export function useEditorListSearch(): ListSearch {
  const term = useEditorView('listFilter');
  const setTerm = useEditorViewSetter('listFilter');
  const clear = useCallback(() => setTerm(''), [setTerm]);
  return useMemo(() => ({ term, typed: term.trim(), setTerm, clear }), [term, setTerm, clear]);
}
