import { useMemo } from 'react';
import { Copy, FilePlus, FolderPlus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ListMenuRow } from '@/components/ListToolbar';
import { Hint } from '@/components/ui/typography';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter } from '@/components/listEditorHooks';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { useGameData } from '@/contexts/GameDataContext';
import { useEditorMode } from '@/lib/editorMode';
import { duplicateSkillNode, flattenSkillTree, skillRootCount } from '@/lib/skillGroupTree';
import { blankSkill } from '@/lib/skills';
import { randomUUID } from '@/lib/uuid';
import type { SkillPanelTab } from '@/views/skillPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { FocusFieldHint, Skill } from '@/types';
import { holdsSkill } from '@/views/worldEditor/tabs/skills/rules';
import SkillManager from './SkillManager';
import SkillGroupManager from './SkillGroupManager';
import SkillTree from './SkillTree';
import { skillTargetLabel } from './skillLabels';

const targetMeta = (skill: Skill) => <span className="block truncate max-sm:max-w-20">{skillTargetLabel(skill.target)}</span>;

type SkillsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type SkillsListOptions = SkillsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type SkillsDetailOptions = {
  onSelect: (id: string | null) => void;
  tab: SkillPanelTab;
  onTabChange: (tab: SkillPanelTab) => void;
  onOpenEffects?: () => void;
  /** The search target the find bar just navigated to. */
  focusField?: FocusFieldHint | null;
};

function useDuplicateSkill(onSelect: (id: string | null) => void) {
  const { skills, skillGroups, setSkills, setSkillGroups } = useGameData();
  return (id: string) => {
    const next = duplicateSkillNode(skillGroups, skills, id);
    if (next.groups !== skillGroups) setSkillGroups(next.groups);
    setSkills(next.skills);
    onSelect(next.newId);
  };
}

/** The Skills tab's list side: the folder tree and a flat search over Skills. */
export function useWorldSkillsList({ selectedId, onSelect, collapse }: SkillsListOptions): ListSideAdapter {
  const { t } = useTranslation(['editor', 'shared']);
  const {
    skills, skillGroups, setSkills, addSkillGroup, removeSkill, placeholders, placementLetters, placeholderOwners,
  } = useGameData();
  const { advanced } = useEditorMode();
  const tree = useMemo(() => flattenSkillTree(skillGroups, skills), [skillGroups, skills]);
  const parents = useMemo(() => treeParentIds(tree), [tree]);
  const duplicate = useDuplicateSkill(onSelect);

  // New Skills and groups append at the root; the author drags them into folders.
  const addSkill = (typed: string) => {
    const skill = { ...blankSkill(typed || undefined), order: skillRootCount(skillGroups, skills) };
    setSkills([...skills, skill]);
    onSelect(skill.id);
  };
  const addGroup = (typed: string) => {
    const id = randomUUID();
    addSkillGroup({ id, name: typed || i18n.t(($) => $.editor.useWorldSkillsAdapter.newGroupName), parentId: null, order: skillRootCount(skillGroups, skills) });
    onSelect(id);
  };
  const remove = (id: string) => {
    removeSkill(id);
    if (selectedId === id) onSelect(null);
  };

  return {
    tree: (
      <SkillTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} onDuplicate={duplicate} onRemoveSkill={remove} skillMeta={targetMeta} />
    ),
    collapse: { noun: 'skills', parents, rows: tree, state: collapse },
    // The search results, in tree order. They don't drag: only the tree reorders.
    rows: () => tree.flatMap(({ leaf }) => (leaf ? [{
      id: leaf.id,
      name: leaf.name,
      meta: targetMeta(leaf),
      actions: [
        { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicate(leaf.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => remove(leaf.id) },
      ],
    }] : [])),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'skills',
    add: {
      label: t(($) => $.editor.useWorldSkillsAdapter.addMenu),
      menu: (
        <>
          {advanced && <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldSkillsAdapter.addGroup)} onAdd={addGroup} />}
          <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldSkillsAdapter.addSkill)} onAdd={addSkill} />
        </>
      ),
    },
    placeholder: t(($) => $.editor.useWorldSkillsAdapter.filter),
    holds: (id) => holdsSkill(id, { skills, skillGroups }),
    isEmpty: skills.length === 0 && skillGroups.length === 0,
    emptyHint: <Hint className="p-3">{t(($) => $.editor.useWorldSkillsAdapter.emptyHint)}</Hint>,
  };
}

/** The Skills tab's detail side: the group or Skill panel. */
export function useWorldSkillsDetail({ onSelect, tab, onTabChange, onOpenEffects, focusField }: SkillsDetailOptions): DetailSideAdapter {
  const { t } = useTranslation('editor');
  const { skills, skillGroups, removeSkillGroup } = useGameData();
  const byId = useMemo(() => new Map(skills.map((item) => [item.id, item])), [skills]);
  const groupById = useMemo(() => new Map(skillGroups.map((group) => [group.id, group])), [skillGroups]);
  const duplicate = useDuplicateSkill(onSelect);

  const detail = (id: string | null) => {
    const group = id ? groupById.get(id) : undefined;
    if (group) {
      return (
        <SkillGroupManager
          key={group.id}
          group={group}
          onDelete={() => removeSkillGroup(group.id)}
          onDuplicate={() => duplicate(group.id)}
        />
      );
    }
    const skill = id ? byId.get(id) : undefined;
    if (skill) {
      return (
        <SkillManager
          key={skill.id} skill={skill} tab={tab} onTabChange={onTabChange} onOpenEffects={onOpenEffects}
          focusField={focusFieldForItem(focusField ?? null, skill.id)}
        />
      );
    }
    return (
      <div className="space-y-2">
        <span className="font-medium">{t(($) => $.editor.useWorldSkillsAdapter.skills)}</span>
        <Hint>{t(($) => $.editor.useWorldSkillsAdapter.selectHint)}</Hint>
      </div>
    );
  };

  return {
    detail,
    // The tabbed Skill panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    holds: (id) => holdsSkill(id, { skills, skillGroups }),
  };
}

/** The World Editor's Skills tab as one List Editor adapter. The panel's tab is held by the host, so it survives a switch between Skills. */
export function useWorldSkillsAdapter(options: SkillsListOptions & SkillsDetailOptions): ListEditorAdapter {
  return { ...useWorldSkillsList(options), ...useWorldSkillsDetail(options) };
}
