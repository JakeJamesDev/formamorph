import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { FilePlus, FolderPlus } from 'lucide-react';
import { BlueprintIcon } from '@/lib/elementIcons';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { usePlaceholderLists, usePlaceholders } from '@/contexts/placeholderStoreHooks';
import { useEditorMode } from '@/lib/editorMode';
import { blueprintsPlaceholderGroup } from '@/lib/placeholderBlueprints';
import { placeholderOwnerRef, type PlaceholderHomesWorld, type PlaceholderOwnerRef } from '@/lib/placeholderHomes';
import { newPlaceholder } from '@/lib/placeholders';
import { ownerIdOfNode, placeholderTreeNodes } from '@/lib/placeholderScopes';
import type { TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { PlaceholderPanelTab } from '@/views/placeholderPanelTabs';
import PlaceholderList from './PlaceholderList';
import { usePlaceholderDetail } from './PlaceholderDetail';
import { placeholderSearchRows } from './placeholderSearchRows';
import { usePlaceholderRowActions } from './usePlaceholderRowActions';

type PlaceholdersSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type PlaceholdersListOptions = PlaceholdersSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type PlaceholdersDetailOptions = PlaceholdersSelection & {
  onOpenOwner: (owner: PlaceholderOwnerRef) => void;
  tab: PlaceholderPanelTab;
  onTabChange: (tab: PlaceholderPanelTab) => void;
};

/** What the detail router resolves: a drawn row or folder, an owner, or a bare placeholder id. */
export const holdsPlaceholderRow = (
  id: string, nodeIds: () => ReadonlySet<string>, placeholders: readonly { id: string }[], lists: PlaceholderHomesWorld | undefined,
): boolean => {
  if (placeholders.some((p) => p.id === id)) return true;
  const owner = ownerIdOfNode(id);
  if (owner && lists && placeholderOwnerRef(lists, owner)) return true;
  // Last, so the tree walk runs only for a row the cheaper checks miss.
  return nodeIds().has(id);
};

function usePlaceholderNodes() {
  const lists = usePlaceholderLists();
  const nodes = useMemo(() => (lists ? placeholderTreeNodes(lists) : []), [lists]);
  const parents = useMemo(() => [...new Set(nodes.flatMap((n) => (n.parentId === null ? [] : [n.parentId])))], [nodes]);
  return { nodes, parents };
}

function usePlaceholdersAdd(onSelect: (id: string | null) => void): ListSideAdapter['add'] {
  const { t } = useTranslation('editor');
  const placeholderGroups = useAuthoredWorld('placeholderGroups');
  const { addPlaceholder, addPlaceholderGroup } = useWorldActions();
  const { advanced } = useEditorMode();

  const handleAddPlaceholder = (typed: string) => {
    const p = newPlaceholder(typed || i18n.t(($) => $.editor.editorFindBar.newPlaceholderName));
    addPlaceholder(p);
    onSelect(p.id);
  };
  // New placeholder folders append at the root; the author drags shared placeholders into them.
  const rootCount = () => placeholderGroups.filter((g) => g.parentId === null).length;
  const handleAddGroup = (typed: string) => {
    const id = randomUUID();
    addPlaceholderGroup({ id, name: typed || i18n.t(($) => $.editor.useWorldPlaceholdersAdapter.newGroupName), parentId: null, order: rootCount() });
    onSelect(id);
  };
  // The world holds at most one placeholder Blueprints group, so its add hides once it exists.
  const handleAddBlueprints = () => {
    const id = randomUUID();
    addPlaceholderGroup({ id, name: i18n.t(($) => $.editor.useWorldPlaceholdersAdapter.blueprintsGroupName), parentId: null, order: rootCount(), system: 'blueprints' });
    onSelect(id);
  };

  return advanced ? {
    label: t(($) => $.editor.useWorldPlaceholdersAdapter.addToPlaceholders),
    menu: (
      <>
        <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldPlaceholdersAdapter.addGroup)} onAdd={handleAddGroup} />
        <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldPlaceholdersAdapter.addPlaceholder)} onAdd={handleAddPlaceholder} />
        {!blueprintsPlaceholderGroup(placeholderGroups) && (
          <ListMenuRow icon={<BlueprintIcon className="h-4 w-4" />} label={t(($) => $.editor.useWorldPlaceholdersAdapter.addBlueprintsGroup)} onAdd={handleAddBlueprints} />
        )}
      </>
    ),
  } : { label: t(($) => $.editor.useWorldPlaceholdersAdapter.addToPlaceholders), onAdd: handleAddPlaceholder };
}

/** What the Placeholders toolbar reads: it draws no row. */
export function useWorldPlaceholdersToolbar({ onSelect, collapse }: Pick<PlaceholdersListOptions, 'onSelect' | 'collapse'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const { parents } = usePlaceholderNodes();
  return {
    collapse: { noun: 'placeholders', parents, state: collapse },
    add: usePlaceholdersAdd(onSelect),
    placeholder: t(($) => $.editor.useWorldPlaceholdersAdapter.filterPlaceholders),
    isEmpty: false,
  };
}

/** The Placeholders tab's list: the world's placeholder tree and a flat search over each placeholder's own row. */
export function useWorldPlaceholdersList({ selectedId, onSelect, collapse }: PlaceholdersListOptions):
{ adapter: ListSideAdapter; dialog: ReactNode } {
  const { t } = useTranslation('editor');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placeholders = usePlaceholders();
  const lists = usePlaceholderLists();
  const { rowRules, dialog } = usePlaceholderRowActions({ selectedId, onSelect });
  const { nodes, parents } = usePlaceholderNodes();
  const nodeIds = useMemo(() => new Set(nodes.map((n) => n.id)), [nodes]);

  const adapter: ListSideAdapter = {
    tree: <PlaceholderList selectedId={selectedId} onSelect={onSelect} collapse={collapse} />,
    collapse: { noun: 'placeholders', parents, rows: nodes, state: collapse },
    rows: () => (lists ? placeholderSearchRows(nodes, lists, rowRules, { withOwner: true }) : []),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'placeholders',
    add: usePlaceholdersAdd(onSelect),
    placeholder: t(($) => $.editor.useWorldPlaceholdersAdapter.filterPlaceholders),
    holds: (id) => holdsPlaceholderRow(id, () => nodeIds, placeholders, lists),
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
  return { adapter, dialog };
}

/** The Placeholders tab's detail: the detail router's pane and the copy's footer. `ownerId` is whose placeholder is open, for the palette. */
export function useWorldPlaceholdersDetail({ selectedId, onSelect, onOpenOwner, tab, onTabChange }: PlaceholdersDetailOptions):
DetailSideAdapter & { ownerId?: string } {
  const placeholders = usePlaceholders();
  const lists = usePlaceholderLists();
  const { detail, footer, ownerId, fills } = usePlaceholderDetail({ selectedId, onSelect, onOpenOwner, tab, onTabChange });
  const { nodes } = usePlaceholderNodes();
  const nodeIds = useMemo(() => new Set(nodes.map((n) => n.id)), [nodes]);
  return {
    detail: (id) => id && detail,
    footer: () => footer,
    // The tabbed panel keeps its strip above a body that scrolls itself.
    fills: (id) => id === selectedId && fills,
    holds: (id) => holdsPlaceholderRow(id, () => nodeIds, placeholders, lists),
    ownerId,
  };
}

/** The Placeholders tab as one List Editor adapter. `dialog` is the delete confirmation the search rows open. */
export function useWorldPlaceholdersAdapter(options: PlaceholdersListOptions & PlaceholdersDetailOptions):
{ adapter: ListEditorAdapter; ownerId?: string; dialog: ReactNode } {
  const { adapter, dialog } = useWorldPlaceholdersList(options);
  const { ownerId, ...detail } = useWorldPlaceholdersDetail(options);
  return { adapter: { ...adapter, ...detail }, ownerId, dialog };
}
