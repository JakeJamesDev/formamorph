import { useMemo, type ReactNode } from 'react';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { applyEffectDrop, effectDropDepth, visibleEffectRows, type FlatEffectNode } from '@/lib/effectGroupTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
import { childCounts, organizingGroupRow } from './organizingGroupRow';
import { TREE_INDENT } from '@/components/EditorRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { TreeCollapse } from '@/components/treeCollapse';
import type { Effect } from '@/types';

/** The Effects tab's folder tree: a flat sortable list where horizontal drag sets nesting depth. Groups are
 *  editor-only folders; Effects are leaves. */
const EffectTree = ({ selectedId, onSelect, collapse, onDuplicate, onRemoveEffect, effectMeta }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The host's collapsed groups, which outlive the tree. */
  collapse: TreeCollapse;
  onDuplicate: (id: string) => void;
  onRemoveEffect: (id: string) => void;
  /** The text at the end of an Effect's row. */
  effectMeta: (effect: Effect) => ReactNode;
}) => {
  const effects = useAuthoredWorld('effects');
  const effectGroups = useAuthoredWorld('effectGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setEffects, setEffectGroups } = useGameDataActions();

  const counts = useMemo(
    () => childCounts([...effectGroups.map((g) => g.parentId), ...effects.map((l) => l.groupId)]),
    [effectGroups, effects],
  );

  const adapter: SortableTreeAdapter<FlatEffectNode> = {
    visibleDeps: [effectGroups, effects],
    rowDeps: [],
    rowInputs: (node) => [chipInput(placeholders, node.kind === 'group' ? node.group?.name : node.leaf?.name), counts.get(node.id)],
    placeholders,
    getVisible: (collapsed) => visibleEffectRows(effectGroups, effects, collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) => effectDropDepth(visible, activeId, overId, offsetLeft, TREE_INDENT),
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      const next = applyEffectDrop(effectGroups, effects, collapsed, activeId, overId, offsetLeft, TREE_INDENT);
      if (next.groups !== effectGroups) setEffectGroups(next.groups);
      if (next.effects !== effects) setEffects(next.effects);
    },
    rowSpec: (node) => {
      const isGroup = node.kind === 'group';
      return {
        ...(isGroup ? organizingGroupRow(counts.get(node.id) ?? 0) : { lead: 'none' as const }),
        label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
        // A leaf's end text; a group's count comes with its row.
        ...(node.leaf ? { meta: effectMeta(node.leaf) } : {}),
        // A group's actions live in its panel's footer.
        ...(isGroup ? {} : { remove: () => onRemoveEffect(node.id), duplicate: () => onDuplicate(node.id) }),
      };
    },
  };

  return <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />;
};

export default EffectTree;
