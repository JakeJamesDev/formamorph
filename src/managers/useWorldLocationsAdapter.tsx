import { useMemo } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyListHint } from '@/components/EmptyListHint';
import type { DetailSideAdapter, ListEditorAdapter, ListEditorRow, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import type { ListSearch } from '@/components/listToolbarHooks';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { newLocation } from '@/lib/blankWorld';
import { copyWithFreshRolls, duplicateAfter } from '@/lib/duplicateAfter';
import { matchesListSearch } from '@/lib/listSearch';
import { locationRows } from '@/lib/locationTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { FocusFieldHint, GameLocation } from '@/types';
import { focusFieldForItem } from '@/views/findFocus';
import type { LocationPanelTab } from '@/views/locationPanelTabs';
import type { LocationView } from '@/views/locationViews';
import { PanelErrorBoundary } from '@/components/PanelErrorBoundary';
import LocationCanvas, { type ConnectionReveal, type SelectionReveal } from './LocationCanvas';
import LocationManager from './LocationManager';
import type { ConnectionOpen } from './LocationConnections';
import LocationTree from './LocationTree';
import type { EntityPick } from './useEntityPick';
import { holdsLocation } from '@/views/worldEditor/tabs/locations/rules';

type LocationsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type LocationsListOptions = LocationsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  view: LocationView;
  /** A connection the canvas should select, as an undo brings it back. */
  revealConnection?: ConnectionReveal | null;
  onConnectionRevealed?: () => void;
  /** The locations the canvas should make its whole selection, as an undo restores them. */
  revealSelection?: SelectionReveal | null;
  onSelectionRevealed?: () => void;
  /** Every selection the canvas reports. */
  onCanvasSelection?: (ids: string[]) => void;
  /** The World Editor's entity pick, which the canvas picks and shows. */
  entityPick?: EntityPick;
};

export type LocationsDetailOptions = {
  /** The World Editor's shared search, which hides the open location while it leaves the location out. */
  search: ListSearch;
  tab: LocationPanelTab;
  onTabChange: (tab: LocationPanelTab) => void;
  focusField: FocusFieldHint | null;
  /** Opens an entity's Routine tab from the Presence tab. */
  onOpenEntityRoutine?: (entityId: string) => void;
  /** A Connection row the open location's Connections tab should open. */
  connectionOpen?: ConnectionOpen | null;
  onConnectionOpened?: () => void;
  entityPick?: EntityPick;
};

/** The location whose panel shows: a search that leaves it out blanks its detail, in either view (drift log #2). */
export function shownLocation(
  id: string | null, locations: readonly GameLocation[], term: string, names: Parameters<typeof matchesListSearch>[2],
) {
  const location = id ? locations.find((l) => l.id === id) : undefined;
  return location && matchesListSearch(location.name, term, names) ? location : undefined;
}

/** What the Locations toolbar draws: the + control and the folds. */
export function useWorldLocationsToolbar({ onSelect, collapse, view }: Pick<LocationsListOptions, 'onSelect' | 'collapse' | 'view'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const locations = useAuthoredWorld('locations');
  const { addLocation } = useWorldActions();
  const treeRows = useMemo(() => locationRows(locations), [locations]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);
  const canvas = view === 'canvas';

  const handleAdd = (typed: string) => {
    const id = randomUUID();
    addLocation(newLocation(id, typed || undefined));
    onSelect(id);
  };
  return {
    ownsSlot: canvas,
    collapse: { noun: 'locations', parents: canvas ? null : parents, rows: canvas ? undefined : treeRows, state: collapse },
    add: { label: t(($) => $.editor.useWorldLocationsAdapter.addMenu), onAdd: handleAdd },
    placeholder: t(($) => $.editor.useWorldLocationsAdapter.filter),
    isEmpty: locations.length === 0,
  };
}

/** The Locations tab's list side: the tree or the canvas, and a flat sortable search. */
export function useWorldLocationsList({
  selectedId, onSelect, collapse, view, revealConnection, onConnectionRevealed, revealSelection, onSelectionRevealed,
  onCanvasSelection, entityPick,
}: LocationsListOptions): ListSideAdapter {
  const { t } = useTranslation(['editor', 'shared']);
  const locations = useAuthoredWorld('locations');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { removeLocation, setLocations } = useWorldActions();
  const bar = useWorldLocationsToolbar({ onSelect, collapse, view });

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
    ...bar,
    rows,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'locations',
    onReorder,
    holds: (id) => holdsLocation(id, { locations }),
    emptyHint: <EmptyListHint noun="locations" />,
  };
}

/** The Locations tab's detail side: the location panel. */
export function useWorldLocationsDetail({
  search, tab, onTabChange, focusField, onOpenEntityRoutine, connectionOpen, onConnectionOpened, entityPick,
}: LocationsDetailOptions): DetailSideAdapter {
  const locations = useAuthoredWorld('locations');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const names = { placeholders, letters: placementLetters, owners: placeholderOwners };
  const shown = (id: string | null) => shownLocation(id, locations, search.term, names);

  return {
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
    holds: (id) => holdsLocation(id, { locations }),
  };
}

/** The World Editor's Locations tab as one List Editor adapter. */
export function useWorldLocationsAdapter(options: LocationsListOptions & LocationsDetailOptions): ListEditorAdapter {
  const list = useWorldLocationsList(options);
  const detail = useWorldLocationsDetail(options);
  return { ...list, ...detail };
}
