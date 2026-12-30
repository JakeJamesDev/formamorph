import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useWorldSelect } from '@/contexts/authoredWorldStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldEntitiesDetail, useWorldEntitiesList, useWorldEntitiesToolbar } from '@/managers/useWorldEntitiesAdapter';
import { useEditorTabTables, useLinking } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';
import { LibraryActions } from '../LibraryActions';

/** What the toolbar and the list share. */
function useEntitiesShared() {
  const onSelect = useSelectTab('entities');
  const linking = useLinking();
  const setOpenDialog = useEditorViewSetter('openDialog');
  return {
    onSelect,
    linking,
    search: useEditorListSearch(),
    collapse: useEditorTabCollapse('entities'),
    library: { onAddFromLibrary: () => setOpenDialog('addEntity'), onImport: () => linking.openImportFile('entity') },
  };
}

export function EntityToolbarBody({ target }: { target?: TargetAttribute }) {
  const { onSelect, collapse, library, search } = useEntitiesShared();
  const bar = useWorldEntitiesToolbar({ onSelect, collapse, library });
  return <>{listEditorToolbar(bar, { search })('', { after: false, target })}</>;
}
export const EntityToolbar = memo(EntityToolbarBody);

export function EntityListBody() {
  const selectedId = useEditorView('selection:entities');
  const { onSelect, collapse, library, search, linking } = useEntitiesShared();
  const { adapter, dialog } = useWorldEntitiesList({ selectedId, onSelect, collapse, library, pendingLinks: linking.pendingLinks });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return (
    <>
      <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>
      {dialog}
    </>
  );
}
export const EntityList = memo(EntityListBody);

export function EntityDetailBody() {
  const selectedId = useEditorView('selection:entities');
  const onSelect = useSelectTab('entities');
  const { showTab, navigateToItem } = useEditorActions();
  const { entityTabs } = useEditorTabTables();
  const entityTab = useEditorView('entityTab');
  const detail = useWorldEntitiesDetail({
    onSelect,
    // Simple mode has no Openings or Placeholders tab. The choice is kept, so Advanced returns to it.
    tab: entityTabs.some((t) => t.value === entityTab) ? entityTab : 'profile',
    onTabChange: useEditorViewSetter('entityTab'),
    // The panel's open rows live in the store, so a new entity keeps them.
    traitId: useEditorView('entityTraitId'),
    onTraitIdChange: useEditorViewSetter('entityTraitId'),
    statId: useEditorView('entityStatId'),
    onStatIdChange: useEditorViewSetter('entityStatId'),
    placeholderId: useEditorView('entityPlaceholderId'),
    onPlaceholderIdChange: useEditorViewSetter('entityPlaceholderId'),
    onOpenWorldPlaceholder: useCallback((id: string) => navigateToItem('placeholders', id), [navigateToItem]),
    onOpenEffects: useCallback(() => showTab('effects'), [showTab]),
    onOpenSkills: useCallback(() => showTab('skills'), [showTab]),
    focusField: useEditorView('findField'),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const EntityDetail = memo(EntityDetailBody);

export function EntityActionsBody() {
  const selectedId = useEditorView('selection:entities');
  const item = useWorldSelect(({ entities, entityGroups }) => (
    entityGroups.some((g) => g.id === selectedId) ? null : entities.find((e) => e.id === selectedId)
  ));
  return <LibraryActions item={item} />;
}
export const EntityActions = memo(EntityActionsBody);
