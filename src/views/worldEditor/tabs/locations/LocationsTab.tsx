import { memo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useEditorActions } from '@/contexts/editorActionsHost';
import { useEditorListSearch, useEditorTabCollapse, useEditorView, useEditorViewSetter } from '@/contexts/editorViewStore';
import { EditorRowDeselectProvider } from '@/components/EditorRow';
import { listEditorDetail, listEditorToolbar, useListEditorList } from '@/components/listEditorHooks';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tip } from '@/components/ui/tooltip';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { useWorldLocationsDetail, useWorldLocationsList, useWorldLocationsToolbar } from '@/managers/useWorldLocationsAdapter';
import { LOCATION_VIEWS, type LocationView } from '../../../locationViews';
import { useEditorTabTables } from '../../editorParts';
import { useSelectTab } from '../useSelectTab';
import { useEntityPickValue } from './entityPickContext';
import { useLocationLinks } from './locationLinks';

/** The Locations toolbar's List/Canvas switch, icon buttons past the search box. */
function LocationViewToggle() {
  const { t } = useTranslation('editor');
  const locationView = useEditorView('locationView');
  const setLocationView = useEditorViewSetter('locationView');
  return (
    <ToggleGroup
      type="single"
      value={locationView}
      onValueChange={(v) => { if (v) setLocationView(v as LocationView); }}
      aria-label={t(($) => $.editor.worldEditor.locationsView)}
      className="flex-shrink-0"
    >
      {LOCATION_VIEWS.map((v) => (
        <Tip key={v.value} tip={v.label}>
          <ToggleGroupItem value={v.value} className="px-2">
            <v.icon className="h-4 w-4" />
          </ToggleGroupItem>
        </Tip>
      ))}
    </ToggleGroup>
  );
}

export function LocationToolbarBody({ target }: { target?: TargetAttribute }) {
  const onSelect = useSelectTab('locations');
  const search = useEditorListSearch();
  const bar = useWorldLocationsToolbar({
    onSelect, collapse: useEditorTabCollapse('locations'), view: useEditorView('locationView'),
  });
  return <>{listEditorToolbar(bar, { search })('', { after: <LocationViewToggle />, target })}</>;
}
export const LocationToolbar = memo(LocationToolbarBody);

export function LocationListBody() {
  const selectedId = useEditorView('selection:locations');
  const onSelect = useSelectTab('locations');
  const search = useEditorListSearch();
  const links = useLocationLinks();
  const adapter = useWorldLocationsList({
    selectedId,
    onSelect,
    collapse: useEditorTabCollapse('locations'),
    view: useEditorView('locationView'),
    revealConnection: links.connectionReveal,
    onConnectionRevealed: links.clearConnectionReveal,
    revealSelection: links.selectionReveal,
    onSelectionRevealed: links.clearSelectionReveal,
    onCanvasSelection: links.onCanvasSelection,
    entityPick: useEntityPickValue(),
  });
  const { list } = useListEditorList(adapter, { selectedId, onSelect, search });
  const back = useCallback(() => onSelect(null), [onSelect]);
  return <EditorRowDeselectProvider value={back}>{list}</EditorRowDeselectProvider>;
}
export const LocationList = memo(LocationListBody);

export function LocationDetailBody() {
  const selectedId = useEditorView('selection:locations');
  const { navigateToItem } = useEditorActions();
  const { locationTabs } = useEditorTabTables();
  const locationTab = useEditorView('locationTab');
  const setConnectionOpen = useEditorViewSetter('connectionOpen');
  const detail = useWorldLocationsDetail({
    search: useEditorListSearch(),
    // Simple mode hides some of the panel's tabs. The choice is kept, so Advanced returns to it.
    tab: locationTabs.some((t) => t.value === locationTab) ? locationTab : 'details',
    onTabChange: useEditorViewSetter('locationTab'),
    focusField: useEditorView('findField'),
    onOpenEntityRoutine: useCallback((id: string) => navigateToItem('entities', id, 'presence'), [navigateToItem]),
    connectionOpen: useEditorView('connectionOpen'),
    onConnectionOpened: useCallback(() => setConnectionOpen(null), [setConnectionOpen]),
    entityPick: useEntityPickValue(),
  });
  return <>{listEditorDetail(detail, selectedId).detail}</>;
}
export const LocationDetail = memo(LocationDetailBody);
