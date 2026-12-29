import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldItemsDetail, useWorldItemsList, useWorldItemsToolbar } from '@/managers/useWorldItemsAdapter';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';

export function ItemToolbarBody({ target }: { target?: TargetAttribute }) {
  const onSelect = useSelectTab('items');
  const search = useEditorListSearch();
  const bar = useWorldItemsToolbar({ onSelect, collapse: useEditorTabCollapse('items') });
  return <>{listEditorToolbar(bar, { search })('', { after: false, target })}</>;
}
export const ItemToolbar = memo(ItemToolbarBody);

export function ItemListBody() {
  const selectedId = useEditorView('selection:items');
  const onSelect = useSelectTab('items');
  const search = useEditorListSearch();
  const { adapter, dialog } = useWorldItemsList({ selectedId, onSelect, collapse: useEditorTabCollapse('items') });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const ItemList = memo(ItemListBody);

export function ItemDetailBody() {
  const selectedId = useEditorView('selection:items');
  const onSelect = useSelectTab('items');
  const { showTab, navigateToItem } = useEditorActions();
  const { itemTabs } = useEditorTabTables();
  const itemTab = useEditorView('itemTab');
  const detail = useWorldItemsDetail({
    onSelect,
    // Simple mode hides some of the panel's tabs. The choice is kept, so Advanced returns to it.
    tab: itemTabs.some((t) => t.value === itemTab) ? itemTab : 'profile',
    onTabChange: useEditorViewSetter('itemTab'),
    placeholderId: useEditorView('itemPlaceholderId'),
    onPlaceholderIdChange: useEditorViewSetter('itemPlaceholderId'),
    onOpenWorldPlaceholder: useCallback((id: string) => navigateToItem('placeholders', id), [navigateToItem]),
    onOpenEffects: useCallback(() => showTab('effects'), [showTab]),
    onOpenSkills: useCallback(() => showTab('skills'), [showTab]),
    focusField: useEditorView('findField'),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const ItemDetail = memo(ItemDetailBody);
