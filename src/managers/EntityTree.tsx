import { useMemo } from 'react';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import {
  buildEntityTree, flattenEntityTree, removeChildrenOf, getEntityDropProjection, applyEntityDrop,
  type FlatEntityNode,
} from '@/lib/entityGroupTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
import { childCounts, organizingGroupRow } from './organizingGroupRow';
import { TREE_INDENT } from '@/components/EditorRow';
import { useEditorMode } from '@/lib/editorMode';
import { EmptyListHint } from '@/components/EmptyListHint';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ContentLinkIcon } from '@/components/ContentLinkStatus';
import { useRemoveEntity } from './useRemoveEntity';
import type { TreeCollapse } from '@/components/treeCollapse';

/** The Entities tab's folder tree: a flat sortable list where horizontal drag sets nesting depth. Groups are
 *  editor-only folders (never sent to the AI); entities are leaves. Mirrors the Traits tab. */
const EntityTree = ({ selectedId, onSelect, onDuplicate, pendingLinks, collapse }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  onDuplicate: (id: string) => void;
  /** Library ids linked this session and not yet saved, for the row markers. */
  pendingLinks?: readonly string[];
  /** The host's collapsed groups, which outlive the tree. */
  collapse?: TreeCollapse;
}) => {
  const entities = useAuthoredWorld('entities');
  const entityGroups = useAuthoredWorld('entityGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setEntities, setEntityGroups } = useWorldActions();
  const { advanced } = useEditorMode();
  const { ask: askRemoveEntity, dialog: removeEntityDialog } = useRemoveEntity();

  const counts = useMemo(
    () => childCounts([...entityGroups.map((g) => g.parentId), ...entities.map((e) => e.groupId)]),
    [entityGroups, entities],
  );

  const adapter: SortableTreeAdapter<FlatEntityNode> = {
    visibleDeps: [entityGroups, entities],
    rowDeps: [pendingLinks],
    rowInputs: (node) => [chipInput(placeholders, node.kind === 'group' ? node.group?.name : node.leaf?.name), counts.get(node.id)],
    placeholders,
    getVisible: (collapsed) => removeChildrenOf(flattenEntityTree(buildEntityTree(entityGroups, entities)), collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) =>
      getEntityDropProjection(visible, activeId, overId, offsetLeft, TREE_INDENT)?.depth ?? null,
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      const next = applyEntityDrop(entityGroups, entities, collapsed, activeId, overId, offsetLeft, TREE_INDENT);
      if (next.groups !== entityGroups) setEntityGroups(next.groups);
      if (next.entities !== entities) setEntities(next.entities);
    },
    rowSpec: (node) => {
      const isGroup = node.kind === 'group';
      return {
        // Only groups collapse; entities get no leading slot (matching the flat list layout).
        ...(isGroup ? organizingGroupRow(counts.get(node.id) ?? 0) : {
          lead: 'none' as const,
          icon: <ContentLinkIcon link={node.leaf?.link} pending={pendingLinks} />,
        }),
        label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
        // A group's actions live in its panel's footer.
        ...(isGroup ? {} : {
          remove: () => askRemoveEntity(node.id),
          duplicate: () => onDuplicate(node.id),
        }),
      };
    },
  };

  if (!entities.length && !entityGroups.length) {
    // Simple mode has no groups, so its + adds the item directly.
    return <EmptyListHint noun="entities" grouped={advanced} />;
  }

  return (
    <>
      <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected={!!collapse} />
      {removeEntityDialog}
    </>
  );
};

export default EntityTree;
