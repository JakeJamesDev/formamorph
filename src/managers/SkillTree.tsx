import { useMemo, type ReactNode } from 'react';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { applySkillDrop, skillDropDepth, visibleSkillRows, type FlatSkillNode } from '@/lib/skillGroupTree';
import { SortableTree, type SortableTreeAdapter } from './SortableTree';
import { chipInput } from './chipInput';
import { childCounts, organizingGroupRow } from './organizingGroupRow';
import { TREE_INDENT } from '@/components/EditorRow';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import type { TreeCollapse } from '@/components/treeCollapse';
import type { Skill } from '@/types';

/** The Skills tab's folder tree: a flat sortable list where horizontal drag sets nesting depth. Groups are
 *  editor-only folders; Skills are leaves. */
const SkillTree = ({ selectedId, onSelect, collapse, onDuplicate, onRemoveSkill, skillMeta }: {
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** The host's collapsed groups, which outlive the tree. */
  collapse: TreeCollapse;
  onDuplicate: (id: string) => void;
  onRemoveSkill: (id: string) => void;
  /** The text at the end of a Skill's row. */
  skillMeta: (skill: Skill) => ReactNode;
}) => {
  const skills = useAuthoredWorld('skills');
  const skillGroups = useAuthoredWorld('skillGroups');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { setSkills, setSkillGroups } = useWorldActions();

  const counts = useMemo(
    () => childCounts([...skillGroups.map((g) => g.parentId), ...skills.map((l) => l.groupId)]),
    [skillGroups, skills],
  );

  const adapter: SortableTreeAdapter<FlatSkillNode> = {
    visibleDeps: [skillGroups, skills],
    rowDeps: [],
    rowInputs: (node) => [chipInput(placeholders, node.kind === 'group' ? node.group?.name : node.leaf?.name), counts.get(node.id)],
    placeholders,
    getVisible: (collapsed) => visibleSkillRows(skillGroups, skills, collapsed),
    projectDepth: (visible, activeId, overId, offsetLeft) => skillDropDepth(visible, activeId, overId, offsetLeft, TREE_INDENT),
    onDrop: (activeId, overId, offsetLeft, collapsed) => {
      const next = applySkillDrop(skillGroups, skills, collapsed, activeId, overId, offsetLeft, TREE_INDENT);
      if (next.groups !== skillGroups) setSkillGroups(next.groups);
      if (next.skills !== skills) setSkills(next.skills);
    },
    rowSpec: (node) => {
      const isGroup = node.kind === 'group';
      return {
        ...(isGroup ? organizingGroupRow(counts.get(node.id) ?? 0) : { lead: 'none' as const }),
        label: <PlaceholderText text={isGroup ? node.group?.name ?? '' : node.leaf?.name ?? ''} placeholders={placeholders} />,
        // A leaf's end text; a group's count comes with its row.
        ...(node.leaf ? { meta: skillMeta(node.leaf) } : {}),
        // A group's actions live in its panel's footer.
        ...(isGroup ? {} : { remove: () => onRemoveSkill(node.id), duplicate: () => onDuplicate(node.id) }),
      };
    },
  };

  return <SortableTree adapter={adapter} selectedId={selectedId} onSelect={onSelect} collapse={collapse} revealSelected />;
};

export default SkillTree;
