import { useMemo } from 'react';
import { Copy, FilePlus, FolderPlus, X } from 'lucide-react';
import { Hint } from '@/components/ui/typography';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { useGameData } from '@/contexts/GameDataContext';
import { blankEffect } from '@/lib/effects';
import { duplicateEffectNode, effectRootCount, flattenEffectTree } from '@/lib/effectGroupTree';
import { useEditorMode } from '@/lib/editorMode';
import { formatTimeLeft } from '@/lib/gameClock';
import { randomUUID } from '@/lib/uuid';
import type { EffectPanelTab } from '@/views/effectPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { Effect, FocusFieldHint } from '@/types';
import EffectManager from './EffectManager';
import EffectGroupManager from './EffectGroupManager';
import EffectTree from './EffectTree';

const durationOf = (effect: Effect) =>
  (effect.duration.kind === 'time' ? formatTimeLeft(effect.duration.hours) : effect.duration.kind === 'instant' ? 'Instant' : 'Permanent');

const durationMeta = (effect: Effect) => <span className="block truncate max-sm:max-w-20">{durationOf(effect)}</span>;

/**
 * The World Editor's Effects tab as a List Editor adapter: the folder tree, a flat search over Effects, and the
 * group or Effect panel. The panel's tab is held by the host, so it survives a switch between Effects.
 */
export function useWorldEffectsAdapter({ selectedId, onSelect, collapse, tab, onTabChange, focusField }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  /** The search target the find bar just navigated to. */
  focusField?: FocusFieldHint | null;
}): ListEditorAdapter {
  const {
    effects, effectGroups, setEffects, setEffectGroups, addEffectGroup, removeEffectGroup, removeEffect, placeholders, placementLetters, placeholderOwners,
  } = useGameData();
  const { advanced } = useEditorMode();
  const byId = useMemo(() => new Map(effects.map((effect) => [effect.id, effect])), [effects]);
  const groupById = useMemo(() => new Map(effectGroups.map((group) => [group.id, group])), [effectGroups]);
  const tree = useMemo(() => flattenEffectTree(effectGroups, effects), [effectGroups, effects]);
  const parents = useMemo(() => treeParentIds(tree), [tree]);

  // New Effects and groups append at the root; the author drags them into folders.
  const add = (typed: string) => {
    const effect = { ...blankEffect(typed || undefined), order: effectRootCount(effectGroups, effects) };
    setEffects([...effects, effect]);
    onSelect(effect.id);
  };
  const addGroup = (typed: string) => {
    const id = randomUUID();
    addEffectGroup({ id, name: typed || 'New Group', parentId: null, order: effectRootCount(effectGroups, effects) });
    onSelect(id);
  };
  const duplicate = (id: string) => {
    const next = duplicateEffectNode(effectGroups, effects, id);
    if (next.groups !== effectGroups) setEffectGroups(next.groups);
    setEffects(next.effects);
    onSelect(next.newId);
  };
  const remove = (id: string) => {
    removeEffect(id);
    if (selectedId === id) onSelect(null);
  };

  const detail = (id: string | null) => {
    const group = id ? groupById.get(id) : undefined;
    if (group) {
      return (
        <EffectGroupManager
          key={group.id}
          group={group}
          onDelete={() => removeEffectGroup(group.id)}
          onDuplicate={() => duplicate(group.id)}
        />
      );
    }
    const effect = id ? byId.get(id) : undefined;
    if (effect) {
      return <EffectManager key={effect.id} effect={effect} tab={tab} onTabChange={onTabChange} focusField={focusFieldForItem(focusField ?? null, effect.id)} />;
    }
    return (
      <div className="space-y-2">
        <span className="font-medium">Effects</span>
        <Hint>Lists conditions that change stats or give traits for a while</Hint>
      </div>
    );
  };

  return {
    tree: (
      <EffectTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} onDuplicate={duplicate} onRemoveEffect={remove} effectMeta={durationMeta} />
    ),
    collapse: { noun: 'Effects', parents, state: collapse },
    // The search results, in tree order. They don't drag: only the tree reorders.
    rows: () => tree.flatMap(({ leaf }) => (leaf ? [{
      id: leaf.id,
      name: leaf.name,
      meta: durationMeta(leaf),
      actions: [
        { icon: <Copy className="h-4 w-4" />, title: 'Duplicate', onClick: () => duplicate(leaf.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: 'Delete', onClick: () => remove(leaf.id) },
      ],
    }] : [])),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'Effects',
    detail,
    // The tabbed Effect panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    // Simple mode has no Add Group, so its + adds an Effect directly.
    add: advanced
      ? {
        label: 'Add to Effects',
        menu: (
          <>
            <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label="Add Group" onAdd={addGroup} />
            <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label="Add Effect" onAdd={add} />
          </>
        ),
      }
      : { label: 'Add Effect', onAdd: add },
    placeholder: 'Filter Effects',
    holds: (id) => byId.has(id) || groupById.has(id),
    isEmpty: effects.length === 0 && effectGroups.length === 0,
    emptyHint: <Hint className="p-3">Add an Effect an item can apply</Hint>,
  };
}
