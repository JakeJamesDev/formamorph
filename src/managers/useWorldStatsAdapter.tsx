import { useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { FilePlus, FolderPlus } from 'lucide-react';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import type { ListSearch } from '@/components/listToolbarHooks';
import type { ListSearchNames } from '@/lib/listSearch';
import { useAuthoredWorld, useAuthoredWorldStore, useDerivedWorld, useWorldActions, useWorldSelect } from '@/contexts/authoredWorldStore';
import { useFolderIds, useTreeSelect } from './useTreeSelect';
import { newStat } from '@/lib/blankWorld';
import { backingStatNames, lostStatIds } from '@/lib/currencyDeletes';
import { BlueprintIcon } from '@/lib/elementIcons';
import { useEditorMode } from '@/lib/editorMode';
import { updateOwnedStatGroup } from '@/lib/ownedStats';
import { ownedStatRows, ownedStatTree } from '@/lib/ownedStatTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { labelPlaceholders } from '@/lib/placementLetters';
import { duplicateStatNode, newStatGroup, statRootCount } from '@/lib/statGroupTree';
import {
  entityStatRows, removeStatBlueprints, resolvedEntityStats, statLinksTo, statOriginalOf,
  type StatBlueprintsRemoval,
} from '@/lib/statLinks';
import { blueprintsGroup } from '@/lib/blueprintGroups';
import type { FindingSection } from '@/lib/testBench/rules';
import { usedByText } from '@/lib/usedByText';
import { StatLinkToButton } from './OwnerPicker';
import { randomUUID } from '@/lib/uuid';
import type { FocusFieldHint, Stat, World } from '@/types';
import type { EntityPanelTab } from '@/views/entityPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { StatPanelTab } from '@/views/statPanelTabs';
import { EmptyListHint } from '@/components/EmptyListHint';
import { EntityNodePanel } from './EntityNodePanel';
import { entityStatPanels } from './entityStatPanels';
import StatGroupManager from './StatGroupManager';
import StatManager from './StatManager';
import { shownStat, statDetailSide, statListAdapter } from './statListAdapter';
import { RemoveStatDialog, type PendingStatRemoval } from './RemoveStatDialog';
import WorldStatTree from './WorldStatTree';

/** What removing the Blueprints stat group does to the links and the stats it holds. */
function blueprintsLine({ detached, movedUp }: StatBlueprintsRemoval): string {
  return [
    detached === 1 ? i18n.t(($) => $.editor.useWorldStatsAdapter.detachedOne)
      : detached ? i18n.t(($) => $.editor.useWorldStatsAdapter.detachedMany, { count: detached }) : '',
    !movedUp ? '' : detached ? i18n.t(($) => $.editor.useWorldStatsAdapter.otherStatsMoveUp)
      : i18n.t(($) => $.editor.useWorldStatsAdapter.statsMoveUp),
  ].filter(Boolean).join(' ');
}

type StatsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type StatsListOptions = StatsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type StatsDetailOptions = {
  onSelect: (id: string | null) => void;
  /** Lands on an item the way a Bench finding does; `entityTab` names the entity panel's tab to open. */
  navigate: (section: FindingSection, id: string, entityTab?: EntityPanelTab) => void;
  /** The World Editor's shared search, which hides the open stat while it leaves the stat out. */
  search: ListSearch;
  tab: StatPanelTab;
  onTabChange: (tab: StatPanelTab) => void;
  focusField: FocusFieldHint | null;
};

/** Whether a stat selection opens a tabbed panel, which fills the pane and scrolls itself. */
export function statFills(
  id: string, { stats, entities, placeholders, placementLetters, placeholderOwners, statGroups }: Pick<World,
    'stats' | 'statGroups' | 'entities'> & {
    placeholders: ListSearchNames['placeholders']; placementLetters: ListSearchNames['letters']; placeholderOwners: ListSearchNames['owners'];
  }, search: ListSearch, advanced: boolean,
) {
  if (stats.some((s) => s.id === id)) {
    return !!shownStat(id, stats, { placeholders, letters: placementLetters, owners: placeholderOwners }, search);
  }
  const row = ownedStatTree({ stats, statGroups: statGroups ?? [] }, entities, { emptySystemNodes: advanced }).owned.get(id);
  if (!row) return false;
  if (row.linked) return row.linked.kind === 'stat' && !row.linked.unbound;
  return !!entities.find((e) => e.id === row.entityId)?.stats?.some((s) => s.id === row.id);
}

/** The world's one stat tree, with a node per entity that owns stats. */
function useStatTree() {
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const entities = useAuthoredWorld('entities');
  const { advanced } = useEditorMode();
  const world = useMemo(() => ({ stats, statGroups }), [stats, statGroups]);
  const tree = useMemo(() => ownedStatTree(world, entities, { emptySystemNodes: advanced }), [world, entities, advanced]);
  return { world, tree, advanced };
}

/** The + control and the folds, over a tree the caller built. */
function useStatsBar(
  { onSelect, collapse }: Pick<StatsListOptions, 'onSelect' | 'collapse'>,
  { advanced, parents, treeRows }: { advanced: boolean; parents: string[]; treeRows?: ReturnType<typeof ownedStatRows> },
): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const { addStat, addStatGroup } = useWorldActions();
  // The adds read the lists when they run, so the bar redraws for no list write.
  const authored = useAuthoredWorldStore();
  const rootCount = () => statRootCount(authored.get('statGroups'), authored.get('stats'));
  const hasBlueprints = useWorldSelect((s) => !!blueprintsGroup(s.statGroups));

  // New stats and groups append at the root; the author drags them into folders.
  const handleAdd = (typed: string) => {
    const id = randomUUID();
    addStat({ ...newStat(id, typed || undefined), groupId: null, order: rootCount() });
    onSelect(id);
  };
  const handleAddGroup = (typed: string) => {
    const id = randomUUID();
    addStatGroup(newStatGroup(id, rootCount(), typed || undefined));
    onSelect(id);
  };
  // The world holds at most one Blueprints group, so its add hides once it exists.
  const handleAddBlueprints = () => {
    const id = randomUUID();
    addStatGroup({ ...newStatGroup(id, rootCount(), i18n.t(($) => $.editor.useWorldStatsAdapter.blueprintsName)), system: 'blueprints' });
    onSelect(id);
  };
  return {
    collapse: { noun: 'stats', parents, rows: treeRows, state: collapse },
    add: advanced ? {
      label: t(($) => $.editor.useWorldStatsAdapter.addToStats),
      menu: (
        <>
          <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldStatsAdapter.addGroup)} onAdd={handleAddGroup} />
          <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldStatsAdapter.addStat)} onAdd={handleAdd} />
          {!hasBlueprints
            && <ListMenuRow icon={<BlueprintIcon className="h-4 w-4" />} label={t(($) => $.editor.useWorldStatsAdapter.addBlueprintsGroup)} onAdd={handleAddBlueprints} />}
        </>
      ),
    } : { label: t(($) => $.editor.useWorldStatsAdapter.addToStats), onAdd: handleAdd },
    placeholder: t(($) => $.editor.useWorldStatsAdapter.filterStats),
    // The tree draws its own empty hint.
    isEmpty: false,
  };
}

/** What the Stats toolbar draws. */
export function useWorldStatsToolbar(options: Pick<StatsListOptions, 'onSelect' | 'collapse'>): ListToolbarAdapter {
  const { advanced } = useEditorMode();
  const parents = useFolderIds((s) => [s.stats, s.statGroups, s.entities, advanced], (s) => treeParentIds(ownedStatRows(
    ownedStatTree({ stats: s.stats, statGroups: s.statGroups }, s.entities, { emptySystemNodes: advanced }),
    new Set(),
  )));
  return useStatsBar(options, { advanced, parents });
}

/** The Stats tab's list side: the tree and a flat search over world stats. `dialog` is the confirmation a linked
 *  Blueprint's delete opens. */
export function useWorldStatsList({ selectedId, onSelect, collapse }: StatsListOptions): { adapter: ListSideAdapter; dialog: ReactNode } {
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const { updateStatGroup, removeStat, removeStatGroup, setStats, setStatGroups } = useWorldActions();
  // Read when a delete asks, so a Currency write redraws no list.
  const authored = useAuthoredWorldStore();
  const open = useRef<(pending: PendingStatRemoval) => void>(null);
  const model = useStatTree();
  const { tree, advanced } = model;
  const treeRows = useMemo(() => ownedStatRows(tree, new Set()), [tree]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);
  const bar = useStatsBar({ onSelect, collapse }, { advanced, parents, treeRows });

  // The copy lands right after its original; a group brings its stats and subgroups.
  const handleDuplicate = (id: string) => {
    const next = duplicateStatNode(statGroups, stats, id);
    if (next.newId === id) return;
    setStatGroups(next.groups);
    setStats(next.stats);
    onSelect(next.newId);
  };
  // A linked Blueprint stat or group takes its links with it, and Blueprints itself detaches them, so each asks first.
  // A Currency the delete leaves without its stat becomes name only, so the confirm names it.
  const backingNames = (nextStats: Stat[], nextEntities: typeof entities) => backingStatNames(
    authored.get('currencies'), lostStatIds({ stats, entities }, { stats: nextStats, entities: nextEntities }), (text) => labelPlaceholders(text, placeholders),
  );
  const askRemoveStat = (id: string) => {
    const description = usedByText({
      kind: 'links', links: statLinksTo(entities, new Set([id])), nameOnly: backingNames(stats.filter((s: Stat) => s.id !== id), entities),
    });
    if (!description) { removeStat(id); return; }
    const name = stats.find((s: Stat) => s.id === id)?.name ?? '';
    open.current?.({ id, name, isGroup: false, description });
  };
  const askRemoveGroup = (id: string) => {
    const group = statGroups.find((g) => g.id === id);
    const removal = group?.system === 'blueprints' ? removeStatBlueprints({ stats, statGroups }, entities) : null;
    const description = removal
      ? [blueprintsLine(removal), usedByText({ kind: 'nameOnly', names: backingNames(removal.stats, removal.entities) })].filter(Boolean).join(' ')
      : usedByText({ kind: 'links', links: statLinksTo(entities, new Set([id])) });
    if (!description) { removeStatGroup(id); return; }
    open.current?.({ id, name: group?.name ?? '', isGroup: true, description });
  };

  const emptyHint = <EmptyListHint noun="stats" grouped={advanced} />;
  // The detail side draws the panels, so the tab and field this half takes are never read.
  const { detail: _detail, footer: _footer, fills: _fills, ...base } = statListAdapter({
    stats,
    groups: statGroups,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    selectedId,
    onSelect,
    onDuplicate: handleDuplicate,
    onRemoveStat: askRemoveStat,
    onRemoveGroup: askRemoveGroup,
    tree: {
      node: (
        <WorldStatTree
          tree={tree}
          selectedId={selectedId}
          onSelect={onSelect}
          world={{ onRemoveStat: askRemoveStat, onRemoveGroup: askRemoveGroup, onDuplicate: handleDuplicate }}
          collapse={collapse}
          emptyHint={emptyHint}
        />
      ),
    },
    onWriteGroup: updateStatGroup,
    add: bar.add,
    placeholder: bar.placeholder,
    emptyHint,
    tab: 'details',
    onTabChange: () => {},
  });

  const adapter: ListSideAdapter = {
    ...base,
    ...bar,
    holds: (id) => base.holds(id) || tree.entityNodes.has(id) || tree.owned.has(id),
  };
  const dialog = <RemoveStatDialog handle={open} onRemoved={(id) => { if (id === selectedId) onSelect(null); }} />;
  return { adapter, dialog };
}

/** The Stats tab's detail side: the stat, group, entity node or Link panel. */
/** The footer under a stat or group. It reads no panel tab or search, so neither redraws it. */
export function useWorldStatsFooter(onSelect: (id: string | null) => void): (id: string) => ReactNode {
  const footer = (id: string): ReactNode => <StatRowFooter selectedId={id} onSelect={onSelect} />;
  return footer;
}

function StatRowFooter({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string | null) => void }) {
  const { advanced } = useEditorMode();
  // Which footer the row takes, so a write that keeps the answer redraws nothing.
  const kind = useTreeSelect((s) => [s.stats, s.statGroups, s.entities, advanced, selectedId], (s) => {
    const world = { stats: s.stats, statGroups: s.statGroups };
    const row = ownedStatTree(world, s.entities, { emptySystemNodes: advanced }).owned.get(selectedId);
    // In Advanced, a Blueprint stat or group links onto entities from here.
    if (!row) return advanced && statOriginalOf(world, selectedId) ? 'blueprint' : '';
    return row.linked && s.entities.some((e) => e.id === row.entityId) ? 'link' : '';
  });
  if (kind === 'link') return <SelectedStatLinkFooter selectedId={selectedId} onSelect={onSelect} />;
  return kind ? <StatLinkToButton originalId={selectedId} /> : null;
}

function SelectedStatLinkFooter({ selectedId, onSelect }: { selectedId: string; onSelect: (id: string | null) => void }) {
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const { editEntity } = useWorldActions();
  const { world, tree } = useStatTree();
  const row = tree.owned.get(selectedId);
  const entity = entities.find((e) => e.id === row?.entityId);
  if (!row || !entity) return null;
  return <>{entityStatPanels({
    entity,
    world,
    edit: (change) => editEntity(entity.id, change),
    rows: entityStatRows(world, entity),
    resolved: resolvedEntityStats(world, entity),
    placeholders,
    tab: 'details',
    onTabChange: () => {},
  }).linkFooter(row.id, onSelect)}</>;
}

export function useWorldStatsDetail({ onSelect, navigate, search, tab, onTabChange, focusField }: StatsDetailOptions): DetailSideAdapter {
  const stats = useAuthoredWorld('stats');
  const statGroups = useAuthoredWorld('statGroups');
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const { updateStatGroup, editEntity } = useWorldActions();
  const { world, tree } = useStatTree();
  const footer = useWorldStatsFooter(onSelect);
  const base = statDetailSide({
    stats,
    groups: statGroups,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    onWriteGroup: updateStatGroup,
    search,
    tab,
    onTabChange,
    focusField,
  });

  // An entity's row edits that entity, as its own Stats tab does; ids inside it are the entity's own.
  const ownedRow = (id: string | null) => {
    const row = id ? tree.owned.get(id) : undefined;
    const entity = row && entities.find((e) => e.id === row.entityId);
    if (!row || !entity) return null;
    const panels = entityStatPanels({
      entity,
      world,
      edit: (change) => editEntity(entity.id, change),
      rows: entityStatRows(world, entity),
      resolved: resolvedEntityStats(world, entity),
      placeholders,
      tab,
      onTabChange,
    });
    return { row, entity, panels };
  };
  const ownedDetail = (id: string): ReactNode => {
    const owned = ownedRow(id);
    if (!owned) return null;
    const { row, entity, panels } = owned;
    if (row.linked) return panels.linkDetail(row.id, id);
    const group = entity.statGroups?.find((g) => g.id === row.id);
    if (group) return <StatGroupManager key={id} group={group} write={(next) => editEntity(entity.id, (e) => updateOwnedStatGroup(e, next))} />;
    const stat = entity.stats?.find((s) => s.id === row.id);
    return stat && (
      <StatManager
        key={id}
        stat={stat}
        tab={tab}
        onTabChange={onTabChange}
        focusField={focusFieldForItem(focusField, row.id)}
        store={panels.store}
      />
    );
  };
  return {
    detail: (id) => {
      const node = id ? tree.entityNodes.get(id) : undefined;
      if (node) return <EntityNodePanel key={node.id} entity={node} onOpenEntity={() => navigate('entities', node.id, 'stats')} />;
      return id && tree.owned.has(id) ? ownedDetail(id) : base.detail(id);
    },
    footer,
    // A linked stat or an entity's own stat opens the tabbed stat panel, which scrolls itself.
    fills: (id) => {
      const row = tree.owned.get(id);
      if (!row) return !!base.fills?.(id);
      if (row.linked) return row.linked.kind === 'stat' && !row.linked.unbound;
      return !!entities.find((e) => e.id === row.entityId)?.stats?.some((s) => s.id === row.id);
    },
    holds: (id) => base.holds(id) || tree.entityNodes.has(id) || tree.owned.has(id),
  };
}

/** The World Editor's Stats tab as one List Editor adapter. */
export function useWorldStatsAdapter(options: StatsListOptions & StatsDetailOptions): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const { adapter, dialog } = useWorldStatsList(options);
  const detail = useWorldStatsDetail(options);
  return { adapter: { ...adapter, ...detail }, dialog };
}
