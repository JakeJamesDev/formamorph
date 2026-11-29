import type { ReactNode } from 'react';
import { useGameData } from '@/contexts/GameDataContext';
import { GroupIcon } from '@/lib/elementIcons';
import { applyEffectDrop, effectDropDepth, visibleEffectRows, type FlatEffectNode } from '@/lib/effectGroupTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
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
  const { effects, effectGroups, setEffects, setEffectGroups, removeEffectGroup, placeholders } = useGameData();

  const adapter: SortableTreeAdapter<FlatEffectNode> = {
    visibleDeps: [effectGroups, effects],
    rowDeps: [],
    rowInputs: (node) => [chipInput(placeholders, node.kind === 'group' ? node.group?.name : node.leaf?.name)],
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
        lead: isGroup ? 'chevron' : 'none',
        collapseLabels: ['Expand group', 'Collapse group'],
        icon: isGroup ? <GroupIcon className="h-4 w-4 shrink-0" /> : undefined,
        label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
        labelClass: isGroup ? 'font-medium' : undefined,
        meta: node.leaf ? effectMeta(node.leaf) : undefined,
        remove: () => { if (isGroup) removeEffectGroup(node.id); else onRemoveEffect(node.id); },
        duplicate: () => onDuplicate(node.id),
      };
    },
  };

  return <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />;
};

export default EffectTree;
