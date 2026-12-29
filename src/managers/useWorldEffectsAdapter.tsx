import { useMemo } from 'react';
import { Copy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Hint } from '@/components/ui/typography';
import type { DetailSideAdapter, ListEditorAdapter, ListRowsAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { useAuthoredWorld, useDerivedWorld } from '@/contexts/authoredWorldStore';
import { useGameDataActions } from '@/contexts/GameDataContext';
import { usePlacementLetters } from '@/contexts/PlacementLettersContext';
import { presetEffect } from '@/lib/effectPresets';
import { blankEffect } from '@/lib/effects';
import { duplicateEffectNode, effectRootCount, flattenEffectTree } from '@/lib/effectGroupTree';
import { useEditorMode } from '@/lib/editorMode';
import { formatTimeLeft } from '@/lib/gameClock';
import { regenUnitOf } from '@/lib/regenUnits';
import { randomUUID } from '@/lib/uuid';
import type { EffectPanelTab } from '@/views/effectPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { Effect, FocusFieldHint } from '@/types';
import { holdsEffect } from '@/views/worldEditor/tabs/effects/rules';
import EffectManager from './EffectManager';
import EffectGroupManager from './EffectGroupManager';
import EffectTree from './EffectTree';
import { EffectsAddMenu } from './EffectsAddMenu';
import { useStatOwners } from './ItemEffectsFields';

const durationOf = (effect: Effect) =>
  (effect.duration.kind === 'time' ? formatTimeLeft(effect.duration.hours) : effect.duration.kind === 'instant'
    ? i18n.t(($) => $.editor.useWorldEffectsAdapter.instant) : i18n.t(($) => $.editor.useWorldEffectsAdapter.untilRemoved));

const durationMeta = (effect: Effect) => <span className="block truncate max-sm:max-w-20">{durationOf(effect)}</span>;

type EffectsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type EffectsListOptions = EffectsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type EffectsDetailOptions = {
  onSelect: (id: string | null) => void;
  tab: EffectPanelTab;
  onTabChange: (tab: EffectPanelTab) => void;
  onOpenSkills?: () => void;
  /** The search target the find bar just navigated to. */
  focusField?: FocusFieldHint | null;
};

function useDuplicateEffect(onSelect: (id: string | null) => void) {
  const effects = useAuthoredWorld('effects');
  const effectGroups = useAuthoredWorld('effectGroups');
  const { setEffects, setEffectGroups } = useGameDataActions();
  return (id: string) => {
    const next = duplicateEffectNode(effectGroups, effects, id);
    if (next.groups !== effectGroups) setEffectGroups(next.groups);
    setEffects(next.effects);
    onSelect(next.newId);
  };
}

/** The folders and Effects as the tree lists them, and the tree's folds. */
function useEffectRows(collapse: TreeCollapse) {
  const effects = useAuthoredWorld('effects');
  const effectGroups = useAuthoredWorld('effectGroups');
  const tree = useMemo(() => flattenEffectTree(effectGroups, effects), [effectGroups, effects]);
  const parents = useMemo(() => treeParentIds(tree), [tree]);
  const list: Pick<ListRowsAdapter, 'collapse' | 'isEmpty'> = {
    collapse: { noun: 'effects', parents, rows: tree, state: collapse },
    isEmpty: effects.length === 0 && effectGroups.length === 0,
  };
  return { effects, effectGroups, tree, list };
}

/** The bar above the Effects list: its + menu, its filter and its collapse button. */
export function useWorldEffectsToolbar({ onSelect, collapse }: Pick<EffectsListOptions, 'onSelect' | 'collapse'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const { effects, effectGroups, list } = useEffectRows(collapse);
  const { setEffects, addEffectGroup } = useGameDataActions();
  const { advanced } = useEditorMode();
  const { known: knownStats } = useStatOwners();

  // New Effects and groups append at the root; the author drags them into folders.
  const append = (made: Effect) => {
    const effect = { ...made, order: effectRootCount(effectGroups, effects) };
    setEffects([...effects, effect]);
    onSelect(effect.id);
  };
  const addGroup = (typed: string) => {
    const id = randomUUID();
    addEffectGroup({ id, name: typed || i18n.t(($) => $.editor.useWorldEffectsAdapter.newGroupName), parentId: null, order: effectRootCount(effectGroups, effects) });
    onSelect(id);
  };

  return {
    ...list,
    add: {
      label: t(($) => $.editor.useWorldEffectsAdapter.addMenu),
      menu: (
        <EffectsAddMenu
          onAddGroup={advanced ? addGroup : undefined}
          onAddEffect={(typed) => append(blankEffect(typed || undefined))}
          onAddPreset={(preset, statId, typed) => append(presetEffect(preset, statId, typed, regenUnitOf(knownStats.get(statId) ?? {})))}
        />
      ),
    },
    placeholder: t(($) => $.editor.useWorldEffectsAdapter.filter),
  };
}

/** The Effects tab's list side: the folder tree and a flat search over Effects. */
export function useWorldEffectsList({ selectedId, onSelect, collapse }: EffectsListOptions): ListRowsAdapter {
  const { t } = useTranslation(['editor', 'shared']);
  const { effects, effectGroups, tree, list } = useEffectRows(collapse);
  const { removeEffect } = useGameDataActions();
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = usePlacementLetters();
  const duplicate = useDuplicateEffect(onSelect);
  const remove = (id: string) => {
    removeEffect(id);
    if (selectedId === id) onSelect(null);
  };

  return {
    ...list,
    tree: (
      <EffectTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} onDuplicate={duplicate} onRemoveEffect={remove} effectMeta={durationMeta} />
    ),
    // The search results, in tree order. They don't drag: only the tree reorders.
    rows: () => tree.flatMap(({ leaf }) => (leaf ? [{
      id: leaf.id,
      name: leaf.name,
      meta: durationMeta(leaf),
      actions: [
        { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicate(leaf.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => remove(leaf.id) },
      ],
    }] : [])),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'effects',
    holds: (id) => holdsEffect(id, { effects, effectGroups }),
    emptyHint: <Hint className="p-3">{t(($) => $.editor.useWorldEffectsAdapter.emptyHint)}</Hint>,
  };
}

/** The Effects tab's detail side: the group or Effect panel. */
export function useWorldEffectsDetail({ onSelect, tab, onTabChange, onOpenSkills, focusField }: EffectsDetailOptions): DetailSideAdapter {
  const { t } = useTranslation('editor');
  const effects = useAuthoredWorld('effects');
  const effectGroups = useAuthoredWorld('effectGroups');
  const { removeEffectGroup } = useGameDataActions();
  const byId = useMemo(() => new Map(effects.map((item) => [item.id, item])), [effects]);
  const groupById = useMemo(() => new Map(effectGroups.map((group) => [group.id, group])), [effectGroups]);
  const duplicate = useDuplicateEffect(onSelect);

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
      return <EffectManager key={effect.id} effect={effect} tab={tab} onTabChange={onTabChange} onOpenSkills={onOpenSkills} focusField={focusFieldForItem(focusField ?? null, effect.id)} />;
    }
    return (
      <div className="space-y-2">
        <span className="font-medium">{t(($) => $.editor.useWorldEffectsAdapter.effects)}</span>
        <Hint>{t(($) => $.editor.useWorldEffectsAdapter.selectHint)}</Hint>
      </div>
    );
  };

  return {
    detail,
    // The tabbed Effect panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    holds: (id) => holdsEffect(id, { effects, effectGroups }),
  };
}

/** The World Editor's Effects tab as one List Editor adapter. The panel's tab is held by the host, so it survives a switch between Effects. */
export function useWorldEffectsAdapter(options: EffectsListOptions & EffectsDetailOptions): ListEditorAdapter {
  return { ...useWorldEffectsToolbar(options), ...useWorldEffectsList(options), ...useWorldEffectsDetail(options) };
}
