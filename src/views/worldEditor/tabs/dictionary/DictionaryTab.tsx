import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldDictionaryDetail, useWorldDictionaryList, useWorldDictionaryToolbar } from '@/managers/useWorldDictionaryAdapter';
import { useEditorTabTables, useLinking } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';
import { LibraryActions } from '../LibraryActions';

function useLibraryRoutes() {
  const linking = useLinking();
  const setOpenDialog = useEditorViewSetter('openDialog');
  return {
    library: { onAddFromLibrary: () => setOpenDialog('addDictionary'), onImport: () => linking.openImportFile('dictionary') },
    pendingLinks: linking.pendingLinks,
  };
}

export function DictionaryToolbarBody({ target }: { target?: TargetAttribute }) {
  const search = useEditorListSearch();
  const adapter = useWorldDictionaryToolbar({
    onSelect: useSelectTab('dictionary'), collapse: useEditorTabCollapse('dictionary'), library: useLibraryRoutes().library,
  });
  return <>{listEditorToolbar(adapter, { search })('', { after: false, target })}</>;
}
export const DictionaryToolbar = memo(DictionaryToolbarBody);

export function DictionaryListBody() {
  const selectedId = useEditorView('selection:dictionary');
  const onSelect = useSelectTab('dictionary');
  const search = useEditorListSearch();
  const { adapter, dialog } = useWorldDictionaryList({
    selectedId, onSelect, collapse: useEditorTabCollapse('dictionary'), ...useLibraryRoutes(),
  });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const DictionaryList = memo(DictionaryListBody);

export function DictionaryDetailBody() {
  const selectedId = useEditorView('selection:dictionary');
  const { navigateToItem } = useEditorActions();
  const { bookTabs, entryTabs } = useEditorTabTables();
  const bookTab = useEditorView('bookTab');
  const entryTab = useEditorView('entryTab');
  const detail = useWorldDictionaryDetail({
    // Simple mode drops a tab from each strip. The choice is kept, so Advanced returns to it.
    bookTab: bookTabs.some((t) => t.value === bookTab) ? bookTab : 'details',
    onBookTabChange: useEditorViewSetter('bookTab'),
    // The book's open placeholder row lives in the store, so another book keeps it.
    bookPlaceholderId: useEditorView('bookPlaceholderId'),
    onBookPlaceholderIdChange: useEditorViewSetter('bookPlaceholderId'),
    onOpenWorldPlaceholder: useCallback((id: string) => navigateToItem('placeholders', id), [navigateToItem]),
    entryTab: entryTabs.some((t) => t.value === entryTab) ? entryTab : 'details',
    onEntryTabChange: useEditorViewSetter('entryTab'),
    focusField: useEditorView('findField'),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const DictionaryDetail = memo(DictionaryDetailBody);

export function DictionaryActionsBody() {
  const selectedId = useEditorView('selection:dictionary');
  const { dictionaries } = useDictionaryStore();
  // An open entry's book does not count.
  return <LibraryActions item={dictionaries.find((b) => b.id === selectedId)} />;
}
export const DictionaryActions = memo(DictionaryActionsBody);
