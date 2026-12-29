import { useMemo, type ReactNode } from 'react';
import { arrayMove } from '@dnd-kit/sortable';
import { Copy, FilePlus, FolderPlus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ContentLinkIcon } from '@/components/ContentLinkStatus';
import type { DetailSideAdapter, ListEditorAdapter, ListEditorRow, ListSideAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { useGameData } from '@/contexts/GameDataContext';
import { entityRootCount, newEntity } from '@/lib/blankWorld';
import { useEditorMode } from '@/lib/editorMode';
import { buildEntityTree, duplicateEntityNode, flattenEntityTree } from '@/lib/entityGroupTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { FocusFieldHint } from '@/types';
import type { EntityPanelTab } from '@/views/entityPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import { holdsEntity } from '@/views/worldEditor/tabs/entities/rules';
import EntityGroupManager from './EntityGroupManager';
import EntityManager from './EntityManager';
import EntityTree from './EntityTree';
import { LibraryAddRows, type LibraryAddRoutes } from './LibraryAddRows';
import { useRemoveEntity } from './useRemoveEntity';

type EntitiesSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type EntitiesListOptions = EntitiesSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  /** The + menu's library and file routes; the host owns the picker and the import. */
  library: LibraryAddRoutes;
  /** Library ids linked this session and not yet saved, for the row markers. */
  pendingLinks: readonly string[];
};

export type EntitiesDetailOptions = {
  onSelect: (id: string | null) => void;
  tab: EntityPanelTab;
  onTabChange: (tab: EntityPanelTab) => void;
  traitId: string | null;
  onTraitIdChange: (id: string | null) => void;
  statId: string | null;
  onStatIdChange: (id: string | null) => void;
  placeholderId: string | null;
  onPlaceholderIdChange: (id: string | null) => void;
  onOpenWorldPlaceholder: (id: string) => void;
  /** Opens the World Editor's Effects tab. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab. */
  onOpenSkills?: () => void;
  focusField: FocusFieldHint | null;
};

/** A copy needs fresh ids for what it owns, which the node duplicate gives it. */
function useDuplicateEntity(onSelect: (id: string | null) => void) {
  const { entities, entityGroups, setEntities, setEntityGroups } = useGameData();
  return (id: string) => {
    const res = duplicateEntityNode(entityGroups, entities, id);
    if (res.groups !== entityGroups) setEntityGroups(res.groups);
    setEntities(res.entities);
    onSelect(res.newId);
  };
}

/** The Entities tab's list side: the folder tree and a flat sortable search over entities. `dialog` is the delete confirmation. */
export function useWorldEntitiesList({
  selectedId, onSelect, collapse, library, pendingLinks,
}: EntitiesListOptions): { adapter: ListSideAdapter; dialog: ReactNode } {
  const { t } = useTranslation(['editor', 'shared']);
  const {
    entities, entityGroups, placeholders, placementLetters, placeholderOwners, addEntity, addEntityGroup, setEntities,
  } = useGameData();
  const { advanced } = useEditorMode();
  const { ask: askRemoveEntity, dialog } = useRemoveEntity();
  const treeRows = useMemo(() => flattenEntityTree(buildEntityTree(entityGroups, entities)), [entityGroups, entities]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);
  const duplicate = useDuplicateEntity(onSelect);

  // New entities and groups append at the root; the author drags them into folders.
  const rootCount = () => entityRootCount({ entities, entityGroups });
  const handleAddEntity = (typed: string) => {
    const id = randomUUID();
    addEntity(newEntity(id, rootCount(), typed || undefined));
    onSelect(id);
  };
  const handleAddGroup = (typed: string) => {
    const id = randomUUID();
    addEntityGroup({ id, name: typed || i18n.t(($) => $.editor.useWorldEntitiesAdapter.newGroupName), parentId: null, order: rootCount() });
    onSelect(id);
  };
  const rows = (): ListEditorRow[] => entities.map((e) => ({
    id: e.id,
    name: e.name,
    icon: <ContentLinkIcon link={e.link} pending={pendingLinks} />,
    sortable: true,
    actions: [
      { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicate(e.id) },
      { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => { askRemoveEntity(e.id); onSelect(null); } },
    ],
  }));

  // Moves an entity by its place in the world's array, not its place in the tree (drift log #3).
  const onReorder = (activeId: string, overId: string) => {
    const oldIndex = entities.findIndex((e) => e.id === activeId);
    const newIndex = entities.findIndex((e) => e.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;
    setEntities(arrayMove(entities, oldIndex, newIndex));
  };

  const adapter: ListSideAdapter = {
    tree: <EntityTree selectedId={selectedId} onSelect={onSelect} onDuplicate={duplicate} pendingLinks={pendingLinks} collapse={collapse} />,
    collapse: { noun: 'entities', parents, rows: treeRows, state: collapse },
    rows,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'entities',
    onReorder,
    add: {
      label: t(($) => $.editor.useWorldEntitiesAdapter.addMenu),
      menu: (
        <>
          {advanced && <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldEntitiesAdapter.addGroup)} onAdd={handleAddGroup} />}
          <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldEntitiesAdapter.addEntity)} onAdd={handleAddEntity} />
          <LibraryAddRows noun="Entity" routes={library} />
        </>
      ),
    },
    placeholder: t(($) => $.editor.useWorldEntitiesAdapter.filter),
    holds: (id) => holdsEntity(id, { entities, entityGroups }),
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
  return { adapter, dialog };
}

/** The Entities tab's detail side: the group or entity panel. */
export function useWorldEntitiesDetail({
  onSelect, tab, onTabChange, traitId, onTraitIdChange, statId, onStatIdChange, placeholderId, onPlaceholderIdChange,
  onOpenWorldPlaceholder, onOpenEffects, onOpenSkills, focusField,
}: EntitiesDetailOptions): DetailSideAdapter {
  const { entities, entityGroups, removeEntityGroup } = useGameData();
  const duplicate = useDuplicateEntity(onSelect);

  // A folder's id opens its panel; an entity's opens the tabbed one.
  const shown = (id: string | null) => {
    const group = entityGroups.find((g) => g.id === id);
    return group ? { group } : { entity: entities.find((e) => e.id === id) };
  };

  const detail = (id: string | null) => {
    const { group, entity } = shown(id);
    if (group) {
      return (
        <EntityGroupManager
          key={group.id}
          group={group}
          onDelete={() => removeEntityGroup(group.id)}
          onDuplicate={() => duplicate(group.id)}
        />
      );
    }
    return entity && (
      <EntityManager
        key={entity.id}
        entity={entity}
        tab={tab}
        onTabChange={onTabChange}
        traitId={traitId}
        onTraitIdChange={onTraitIdChange}
        statId={statId}
        onStatIdChange={onStatIdChange}
        placeholderId={placeholderId}
        onPlaceholderIdChange={onPlaceholderIdChange}
        onOpenWorldPlaceholder={onOpenWorldPlaceholder}
        onOpenEffects={onOpenEffects}
        onOpenSkills={onOpenSkills}
        focusField={focusFieldForItem(focusField, entity.id)}
      />
    );
  };

  return {
    detail,
    // The tabbed entity panel keeps its strip above a body that scrolls itself.
    fills: (id) => !!shown(id).entity,
    holds: (id) => holdsEntity(id, { entities, entityGroups }),
  };
}

/**
 * The World Editor's Entities tab as one List Editor adapter. The entity panel's tab and its trait and
 * placeholder rows are held by the host, so they survive a switch between entities.
 */
export function useWorldEntitiesAdapter(options: EntitiesListOptions & EntitiesDetailOptions): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const { adapter, dialog } = useWorldEntitiesList(options);
  const detail = useWorldEntitiesDetail(options);
  return { adapter: { ...adapter, ...detail }, dialog };
}
