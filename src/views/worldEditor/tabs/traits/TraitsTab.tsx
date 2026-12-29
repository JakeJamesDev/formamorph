import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldTraitsDetail, useWorldTraitsFooter, useWorldTraitsList, useWorldTraitsToolbar } from '@/managers/useWorldTraitsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

export function TraitToolbarBody({ target }: { target?: TargetAttribute }) {
  const onSelect = useSelectTab('traits');
  const search = useEditorListSearch();
  const bar = useWorldTraitsToolbar({ onSelect, collapse: useEditorTabCollapse('traits') });
  return <>{listEditorToolbar(bar, { search })('', { after: false, target })}</>;
}
export const TraitToolbar = memo(TraitToolbarBody);

export function TraitListBody() {
  const selectedId = useEditorView('selection:traits');
  const onSelect = useSelectTab('traits');
  const search = useEditorListSearch();
  const { adapter, dialog } = useWorldTraitsList({ selectedId, onSelect, collapse: useEditorTabCollapse('traits') });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const TraitList = memo(TraitListBody);

function useTraitPanel(selectedId: string | null) {
  const onSelect = useSelectTab('traits');
  const { showTab, navigateToItem } = useEditorActions();
  const { traitTabs } = useEditorTabTables();
  const traitTab = useEditorView('traitTab');
  return useWorldTraitsDetail({
    selectedId,
    onSelect,
    navigate: navigateToItem,
    // Pins is Advanced only. The choice is kept, so Advanced returns to it.
    tab: traitTabs.some((t) => t.value === traitTab) ? traitTab : 'details',
    onTabChange: useEditorViewSetter('traitTab'),
    focusField: useEditorView('findField'),
    onOpenEffects: useCallback(() => showTab('effects'), [showTab]),
    onOpenSkills: useCallback(() => showTab('skills'), [showTab]),
  });
}

export function TraitDetailBody() {
  const selectedId = useEditorView('selection:traits');
  return <>{listEditorDetail(useTraitPanel(selectedId), selectedId).detail}</>;
}
export const TraitDetail = memo(TraitDetailBody);

export function TraitFooterBody() {
  const selectedId = useEditorView('selection:traits');
  const footer = useWorldTraitsFooter(selectedId, useSelectTab('traits'));
  return <>{footer()}</>;
}
export const TraitFooter = memo(TraitFooterBody);
