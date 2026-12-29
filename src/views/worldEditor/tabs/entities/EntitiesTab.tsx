import { memo, useCallback } from 'react';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { useGameData } from '@/contexts/GameDataContext';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, useListEditorList } from '@/components/listEditorHooks';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldEntitiesDetail, useWorldEntitiesList } from '@/managers/useWorldEntitiesAdapter';
import { useEditorTabTables, useLinking } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';
import { LibraryActions } from '../LibraryActions';

function useEntitiesList(selectedId: string | null) {
  const onSelect = useSelectTab('entities');
  const search = useEditorListSearch();
  const linking = useLinking();
  const setOpenDialog = useEditorViewSetter('openDialog');
  const { adapter, dialog } = useWorldEntitiesList({
    selectedId,
    onSelect,
    collapse: useEditorTabCollapse('entities'),
    library: { onAddFromLibrary: () => setOpenDialog('addEntity'), onImport: () => linking.openImportFile('entity') },
    pendingLinks: linking.pendingLinks,
  });
  return { ...useListEditorList(adapter, { selectedId, onSelect, search }), dialog, onSelect };
}

export function EntityToolbarBody({ target }: { target?: TargetAttribute }) {
  // The toolbar draws no selection, so selecting an entity leaves it alone.
  return <>{useEntitiesList(null).toolbar('', { after: false, target })}</>;
}
export const EntityToolbar = memo(EntityToolbarBody);

export function EntityListBody() {
  const { list, dialog, onSelect } = useEntitiesList(useEditorView('selection:entities'));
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
  const { entities, entityGroups } = useGameData();
  const item = entityGroups.some((g) => g.id === selectedId) ? null : entities.find((e) => e.id === selectedId);
  return <LibraryActions item={item} />;
}
export const EntityActions = memo(EntityActionsBody);
