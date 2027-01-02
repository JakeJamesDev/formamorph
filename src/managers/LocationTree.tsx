import { copyWithFreshRolls, duplicateAfter } from "@/lib/duplicateAfter";
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import {
  locationRows, removeCollapsedChildren, getLocationDropProjection,
  applyLocationDrop, type FlatLocationNode,
} from '@/lib/locationTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
import { TREE_INDENT } from '@/components/EditorRow';
import { EmptyListHint } from '@/components/EmptyListHint';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { TreeCollapse } from '@/components/treeCollapse';

/** The Locations tab's sub-location tree: a flat sortable list where horizontal drag sets nesting depth. */
const LocationTree = ({ selectedId, onSelect, collapse }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The host's collapsed groups, which outlive the tree. */
  collapse?: TreeCollapse;
}) => {
  const { t } = useTranslation('editor');
  const locations = useAuthoredWorld('locations');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setLocations, removeLocation } = useWorldActions();

  // Ids that are a parent of at least one location — drives the chevron (from the full list, so a
  // collapsed node still shows its expand chevron).
  const parentIds = useMemo(
    () => new Set(locations.map((l) => l.parentId ?? null).filter((p): p is string => p !== null)),
    [locations],
  );

  const adapter: SortableTreeAdapter<FlatLocationNode> = {
    visibleDeps: [locations],
    rowDeps: [],
    rowInputs: (node) => [parentIds.has(node.id), chipInput(placeholders, node.location.name)],
    placeholders,
    getVisible: (collapsed) => removeCollapsedChildren(locationRows(locations), collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) =>
      getLocationDropProjection(visible, activeId, overId, offsetLeft, TREE_INDENT)?.depth ?? null,
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      const next = applyLocationDrop(locations, collapsed, activeId, overId, offsetLeft, TREE_INDENT);
      if (next !== locations) setLocations(next);
    },
    rowSpec: (node) => ({
      lead: parentIds.has(node.id) ? 'chevron' : 'none',
      collapseLabels: [t(($) => $.editor.locationTree.expand), t(($) => $.editor.locationTree.collapse)],
      label: <PlaceholderText text={node.location.name} placeholders={placeholders} />,
      remove: () => removeLocation(node.id),
      duplicate: () => {
        const { list, copy } = duplicateAfter(locations, node.id, copyWithFreshRolls);
        if (!copy) return;
        setLocations(list);
        onSelect(copy.id);
      },
    }),
  };

  if (!locations.length) {
    return <EmptyListHint noun="locations" />;
  }

  return <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />;
};

export default LocationTree;
