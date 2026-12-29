import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldStatsDetail, useWorldStatsFooter, useWorldStatsList, useWorldStatsToolbar } from '@/managers/useWorldStatsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

export function StatToolbarBody({ target }: { target?: TargetAttribute }) {
  const onSelect = useSelectTab('stats');
  const search = useEditorListSearch();
  const bar = useWorldStatsToolbar({ onSelect, collapse: useEditorTabCollapse('stats') });
  return <>{listEditorToolbar(bar, { search })('', { after: false, target })}</>;
}
export const StatToolbar = memo(StatToolbarBody);

export function StatListBody() {
  const selectedId = useEditorView('selection:stats');
  const onSelect = useSelectTab('stats');
  const search = useEditorListSearch();
  const { adapter, dialog } = useWorldStatsList({ selectedId, onSelect, collapse: useEditorTabCollapse('stats') });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const StatList = memo(StatListBody);

function useStatPanel() {
  const onSelect = useSelectTab('stats');
  const { navigateToItem } = useEditorActions();
  const { statTabs } = useEditorTabTables();
  const statTab = useEditorView('statTab');
  return useWorldStatsDetail({
    onSelect,
    navigate: navigateToItem,
    search: useEditorListSearch(),
    // Simple mode leaves Details and Appearance. The choice is kept, so Advanced returns to it.
    tab: statTabs.some((t) => t.value === statTab) ? statTab : 'details',
    onTabChange: useEditorViewSetter('statTab'),
    focusField: useEditorView('findField'),
  });
}

export function StatDetailBody() {
  const selectedId = useEditorView('selection:stats');
  return <>{listEditorDetail(useStatPanel(), selectedId).detail}</>;
}
export const StatDetail = memo(StatDetailBody);

export function StatFooterBody() {
  const selectedId = useEditorView('selection:stats');
  const footer = useWorldStatsFooter(useSelectTab('stats'));
  return <>{selectedId && footer(selectedId)}</>;
}
export const StatFooter = memo(StatFooterBody);
