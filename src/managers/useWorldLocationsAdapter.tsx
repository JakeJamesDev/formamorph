import { useMemo } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyListHint } from '@/components/EmptyListHint';
import type { ListEditorAdapter, ListEditorRow } from '@/components/listEditorHooks';
import type { ListSearch } from '@/components/listToolbarHooks';
import { useGameData } from '@/contexts/GameDataContext';
import { newLocation } from '@/lib/blankWorld';
import { copyWithFreshRolls, duplicateAfter } from '@/lib/duplicateAfter';
import { matchesListSearch } from '@/lib/listSearch';
import { locationRows } from '@/lib/locationTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { FocusFieldHint } from '@/types';
import { focusFieldForItem } from '@/views/findFocus';
import type { LocationPanelTab } from '@/views/locationPanelTabs';
import type { LocationView } from '@/views/locationViews';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import LocationCanvas, { type ConnectionReveal, type SelectionReveal } from './LocationCanvas';
import LocationManager from './LocationManager';
import type { ConnectionOpen } from './LocationConnections';
import LocationTree from './LocationTree';
import type { EntityPick } from './useEntityPick';

/** The World Editor's Locations tab as a List Editor adapter: the tree or the canvas, a flat sortable search, and the location panel. */
export function useWorldLocationsAdapter({
  selectedId, onSelect, search, collapse, view, tab, onTabChange, focusField, revealConnection, onConnectionRevealed,
  revealSelection, onSelectionRevealed, onCanvasSelection, onOpenEntityRoutine, connectionOpen, onConnectionOpened,
  entityPick,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The World Editor's shared search, which hides the open location while it leaves the location out. */
  search: ListSearch;
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  view: LocationView;
  tab: LocationPanelTab;
  onTabChange: (tab: LocationPanelTab) => void;
  focusField: FocusFieldHint | null;
  /** A connection the canvas should select, as an undo brings it back. */
  revealConnection?: ConnectionReveal | null;
  onConnectionRevealed?: () => void;
  /** The locations the canvas should make its whole selection, as an undo restores them. */
  revealSelection?: SelectionReveal | null;
  onSelectionRevealed?: () => void;
  /** Every selection the canvas reports. */
  onCanvasSelection?: (ids: string[]) => void;
  /** Opens an entity's Routine tab from the Presence tab. */
  onOpenEntityRoutine?: (entityId: string) => void;
  /** A Connection row the open location's Connections tab should open. */
  connectionOpen?: ConnectionOpen | null;
  onConnectionOpened?: () => void;
  /** The World Editor's entity pick, which the canvas picks and shows. */
  entityPick?: EntityPick;
}): ListEditorAdapter {
  const { t } = useTranslation(['editor', 'shared']);
  const { locations, placeholders, placementLetters, placeholderOwners, addLocation, removeLocation, setLocations } = useGameData();
  const names = { placeholders, letters: placementLetters, owners: placeholderOwners };
  const treeRows = useMemo(() => locationRows(locations), [locations]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);

  const handleAdd = (typed: string) => {
    const id = randomUUID();
    addLocation(newLocation(id, typed || undefined));
    onSelect(id);
  };
  // The copy lands right after its original.
  const handleDuplicate = (id: string) => {
    const { list, copy } = duplicateAfter(locations, id, copyWithFreshRolls);
    if (!copy) return;
    setLocations(list);
    onSelect(copy.id);
  };

  const rows = (): ListEditorRow[] => locations.map((l) => ({
    id: l.id,
    name: l.name,
    sortable: true,
    actions: [
      { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => handleDuplicate(l.id) },
      { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => { removeLocation(l.id); onSelect(null); } },
    ],
  }));

  // Drift log #3: the drop moves the row by its index in the whole array.
  const onReorder = (activeId: string, overId: string) => {
    const oldIndex = locations.findIndex((l) => l.id === activeId);
    const newIndex = locations.findIndex((l) => l.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;
    setLocations(arrayMove(locations, oldIndex, newIndex));
  };

  // A search that leaves the open location out blanks its detail, in either view (drift log #2).
  const shown = (id: string | null) => {
    const location = id ? locations.find((l) => l.id === id) : undefined;
    return location && matchesListSearch(location.name, search.term, names) ? location : undefined;
  };

  const canvas = view === 'canvas';
  return {
    tree: canvas
      ? (
        <PanelErrorBoundary>
          <LocationCanvas
            selectedId={selectedId}
            onSelect={onSelect}
            revealConnection={revealConnection}
            onConnectionRevealed={onConnectionRevealed}
            revealSelection={revealSelection}
            onSelectionRevealed={onSelectionRevealed}
            onSelectionChange={onCanvasSelection}
            entityPick={entityPick}
          />
        </PanelErrorBoundary>
      )
      : <LocationTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} />,
    ownsSlot: canvas,
    collapse: { noun: 'locations', parents: canvas ? null : parents, rows: canvas ? undefined : treeRows, state: collapse },
    rows,
    names,
    noun: 'locations',
    detail: (id) => {
      const location = shown(id);
      return location && (
        <LocationManager
          key={location.id}
          location={location}
          tab={tab}
          onTabChange={onTabChange}
          focusField={focusFieldForItem(focusField, location.id)}
          connectionOpen={connectionOpen}
          onConnectionOpened={onConnectionOpened}
          onOpenEntityRoutine={onOpenEntityRoutine}
          entityPick={entityPick}
        />
      );
    },
    // The tabbed panel keeps its strip above a body that scrolls itself.
    fills: (id) => !!shown(id),
    onReorder,
    add: { label: t(($) => $.editor.useWorldLocationsAdapter.addMenu), onAdd: handleAdd },
    placeholder: t(($) => $.editor.useWorldLocationsAdapter.filter),
    holds: (id) => locations.some((l) => l.id === id),
    isEmpty: locations.length === 0,
    emptyHint: <EmptyListHint noun="locations" />,
  };
}
