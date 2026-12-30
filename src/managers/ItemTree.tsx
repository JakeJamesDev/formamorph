import { useMemo } from 'react';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { applyItemDrop, itemDropDepth, visibleItemRows, type FlatItemNode } from '@/lib/itemGroupTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
import { childCounts, organizingGroupRow } from './organizingGroupRow';
import { TREE_INDENT } from '@/components/EditorRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { TreeCollapse } from '@/components/treeCollapse';

/** The Items tab's folder tree: a flat sortable list where horizontal drag sets nesting depth. Groups are
 *  editor-only folders; items are leaves. */
const ItemTree = ({ selectedId, onSelect, collapse, onDuplicate, onRemoveItem }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The host's collapsed groups, which outlive the tree. */
  collapse: TreeCollapse;
  onDuplicate: (id: string) => void;
  /** An item's delete, which may ask first. */
  onRemoveItem: (id: string) => void;
}) => {
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setItems, setItemGroups } = useWorldActions();

  const counts = useMemo(
    () => childCounts([...itemGroups.map((g) => g.parentId), ...items.map((l) => l.groupId)]),
    [itemGroups, items],
  );

  const adapter: SortableTreeAdapter<FlatItemNode> = {
    visibleDeps: [itemGroups, items],
    rowDeps: [],
    rowInputs: (node) => [chipInput(placeholders, node.kind === 'group' ? node.group?.name : node.leaf?.name), counts.get(node.id)],
    placeholders,
    getVisible: (collapsed) => visibleItemRows(itemGroups, items, collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) => itemDropDepth(visible, activeId, overId, offsetLeft, TREE_INDENT),
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      const next = applyItemDrop(itemGroups, items, collapsed, activeId, overId, offsetLeft, TREE_INDENT);
      if (next.groups !== itemGroups) setItemGroups(next.groups);
      if (next.items !== items) setItems(next.items);
    },
    rowSpec: (node) => {
      const isGroup = node.kind === 'group';
      return {
        ...(isGroup ? organizingGroupRow(counts.get(node.id) ?? 0) : { lead: 'none' as const }),
        label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
        // A group's actions live in its panel's footer.
        ...(isGroup ? {} : { remove: () => onRemoveItem(node.id), duplicate: () => onDuplicate(node.id) }),
      };
    },
  };

  return <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />;
};

export default ItemTree;
