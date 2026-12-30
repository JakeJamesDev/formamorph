import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { PlaceholderOwnerRef } from '@/lib/placeholderHomes';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldPlaceholdersDetail, useWorldPlaceholdersList, useWorldPlaceholdersToolbar } from '@/managers/useWorldPlaceholdersAdapter';
import { usePlaceholderCopyFooter } from '@/managers/PlaceholderDetail';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

export function PlaceholderToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldPlaceholdersToolbar({ onSelect: useSelectTab('placeholders'), collapse: useEditorTabCollapse('placeholders') });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const PlaceholderToolbar = memo(PlaceholderToolbarBody);

export function PlaceholderListBody() {
  const selectedId = useEditorView('selection:placeholders');
  const onSelect = useSelectTab('placeholders');
  const search = useEditorListSearch();
  const { adapter, dialog } = useWorldPlaceholdersList({ selectedId, onSelect, collapse: useEditorTabCollapse('placeholders') });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const PlaceholderList = memo(PlaceholderListBody);

export function PlaceholderDetailBody() {
  const selectedId = useEditorView('selection:placeholders');
  const { navigateToItem } = useEditorActions();
  const { placeholderTabs } = useEditorTabTables();
  const tab = useEditorView('placeholderTab');
  const detail = useWorldPlaceholdersDetail({
    selectedId,
    onSelect: useSelectTab('placeholders'),
    tab: placeholderTabs.some((t) => t.value === tab) ? tab : 'details',
    onTabChange: useEditorViewSetter('placeholderTab'),
    onOpenOwner: useCallback((owner: PlaceholderOwnerRef) => (owner.kind === 'dictionary'
      ? navigateToItem('dictionary', owner.id)
      : navigateToItem(owner.kind === 'entity' ? 'entities' : 'items', owner.id, 'placeholders')), [navigateToItem]),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const PlaceholderDetail = memo(PlaceholderDetailBody);

/** The copy's footer under the detail. */
export function PlaceholderFooterBody() {
  return <>{usePlaceholderCopyFooter(useEditorView('selection:placeholders'), useSelectTab('placeholders'))}</>;
}
export const PlaceholderFooter = memo(PlaceholderFooterBody);
