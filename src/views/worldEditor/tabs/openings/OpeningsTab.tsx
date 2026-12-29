import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter, useEditorViewStore } from '@/contexts/editorViewStore';
import { useStoreSlice } from '@/contexts/storeSlice';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useIsMobile } from '@/lib/useIsMobile';
import {
  useSameOpeningsToolbar, useWorldOpeningsDetail, useWorldOpeningsList, useWorldOpeningsToolbar,
} from '@/managers/useWorldOpeningsEditor';
import { useSelectTab } from '../useSelectTab';

/** What the toolbar and the list share: the search, and the folds of the tree and of a search. */
const useOwnerListOptions = () => ({
  onSelect: useSelectTab('openings'),
  search: useEditorListSearch(),
  collapse: useEditorTabCollapse('openings'),
  searchFolds: useEditorView('openingsSearchFolds'),
  setSearchFolds: useEditorViewSetter('openingsSearchFolds'),
});

export function OpeningToolbarBody({ target }: { target?: TargetAttribute }) {
  const selectedId = useStoreSlice(useEditorViewStore(), 'selection:openings', useSameOpeningsToolbar()) ?? null;
  const toolbar = useWorldOpeningsToolbar({ selectedId, ...useOwnerListOptions() });
  return <>{toolbar('', { after: false, target })}</>;
}
export const OpeningToolbar = memo(OpeningToolbarBody);

export function OpeningListBody() {
  const selectedId = useEditorView('selection:openings');
  const options = useOwnerListOptions();
  const { onSelect } = options;
  const list = useWorldOpeningsList({ selectedId, defaultToWorld: !useIsMobile(), ...options });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const OpeningList = memo(OpeningListBody);

export function OpeningDetailBody() {
  const { navigateToItem } = useEditorActions();
  const setLocationTab = useEditorViewSetter('locationTab');
  const { detail } = useWorldOpeningsDetail({
    selectedId: useEditorView('selection:openings'),
    typed: useEditorListSearch().typed,
    defaultToWorld: !useIsMobile(),
    onOpenEntity: useCallback((id: string) => navigateToItem('entities', id, 'openings'), [navigateToItem]),
    onOpenLocation: useCallback((id: string) => { navigateToItem('locations', id); setLocationTab('openings'); }, [navigateToItem, setLocationTab]),
  });
  return <>{detail}</>;
}
export const OpeningDetail = memo(OpeningDetailBody);
