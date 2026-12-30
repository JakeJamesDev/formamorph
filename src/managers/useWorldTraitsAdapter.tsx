import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { arrayMove } from '@dnd-kit/sortable';
import { Copy, Link2, X } from 'lucide-react';
import type { DetailSideAdapter, ListEditorAdapter, ListEditorRow, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { useAuthoredWorld, useAuthoredWorldStore, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
import { useFolderIds, useTreeSelect } from './useTreeSelect';
import { newTrait, traitRootCount } from '@/lib/blankWorld';
import { ownsOrLinksTraits, originalOf } from '@/lib/owners';
import { useEditorMode } from '@/lib/editorMode';
import { addOwnedGroup, addOwnedTrait, findOwnedItem, removeOwnedItem, withOwnedTraits } from '@/lib/ownedTraits';
import { OWNER_NAME_SEPARATOR } from '@/lib/placementLetters';
import type { FindingSection } from '@/lib/testBench/rules';
import { removeLink } from '@/lib/traitLinks';
import { duplicateTraitNode, isBlueprintItem, ownedTraitRows, ownedTraitTree } from '@/lib/traitTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { Entity, FocusFieldHint, Trait, TraitGroup } from '@/types';
import type { EntityPanelTab } from '@/views/entityPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { TraitPanelTab } from '@/views/traitPanelTabs';
import { LinkToOwnerButton } from './OwnerPicker';
import { EntityNodePanel } from './EntityNodePanel';
import GroupManager from './GroupManager';
import { LinkedFromLine, LinkedTraitManager, LinkFooter, ThisLinkSection } from './TraitLinkPanel';
import TraitManager from './TraitManager';
import { TraitsAddMenu, type OwnedKind } from './TraitsAddMenu';
import TraitTree from './TraitTree';
import { useRemoveWorldTrait } from './useRemoveWorldTrait';

type TraitsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type TraitsListOptions = TraitsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type TraitsDetailOptions = TraitsSelection & {
  /** Lands on an item the way a Bench finding does; `entityTab` names the entity panel's tab to open. */
  navigate: (section: FindingSection, id: string, entityTab?: EntityPanelTab) => void;
  tab: TraitPanelTab;
  onTabChange: (tab: TraitPanelTab) => void;
  focusField: FocusFieldHint | null;
  /** Opens the World Editor's Effects tab. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
};

/** The world's one trait tree, with a node per entity that owns or links traits. */
function useTraitTreeModel() {
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const { advanced } = useEditorMode();
  const tree = useMemo(
    () => ownedTraitTree({ traits, traitGroups }, entities, [], { links: true, emptySystemNodes: advanced }),
    [traits, traitGroups, entities, advanced],
  );
  return { tree, advanced };
}

/** What a selection reads: a trait or group, the world's or an entity's own, an entity node, or a Link row. */
export function traitSelection(
  selectedId: string | null,
  { traits, traitGroups, entities }: { traits: Trait[]; traitGroups: TraitGroup[]; entities: Entity[] },
  tree: ReturnType<typeof ownedTraitTree>,
) {
  const owned = selectedId ? findOwnedItem(entities, selectedId) : null;
  const trait = traits.find((t) => t.id === selectedId) ?? owned?.trait;
  const group = traitGroups.find((g) => g.id === selectedId) ?? owned?.group;
  const nodeEntity = entities.find((e) => e.id === selectedId);
  const traitNode = nodeEntity && ownsOrLinksTraits(nodeEntity) ? nodeEntity : undefined;
  // A link's row, or a row of its linked group's subtree, edits the original it reads.
  const linkRow = selectedId ? tree.linkRows.get(selectedId) : undefined;
  const linkOwner = linkRow && entities.find((e) => e.id === linkRow.entityId);
  const linkedTrait = linkRow && traits.find((t) => t.id === linkRow.originalId);
  const linkedGroup = linkRow && traitGroups.find((g) => g.id === linkRow.originalId);
  // The trait or group shown, or the original a link row reads. `originalOf` drops owned ones.
  const shownOriginalId = linkRow ? (linkOwner ? linkRow.originalId : undefined) : (group ?? trait)?.id;
  return { owned, trait, group, traitNode, linkRow, linkOwner, linkedTrait, linkedGroup, shownOriginalId };
}

/** Whether a selection's panel is tabbed, which keeps its strip above a body that scrolls itself. */
export const traitSelectionFills = ({ group, trait, linkRow, linkOwner, linkedTrait }: ReturnType<typeof traitSelection>) =>
  (!group && !!trait) || (!!linkRow && !!linkOwner && !!linkedTrait);

/** `traitSelectionFills` for a layout, which has no tree. */
export function traitFills(
  id: string, world: { traits: Trait[]; traitGroups: TraitGroup[]; entities: Entity[] }, advanced: boolean,
) {
  const tree = ownedTraitTree(world, world.entities, [], { links: true, emptySystemNodes: advanced });
  return traitSelectionFills(traitSelection(id, world, tree));
}

const holdsIn = (
  id: string, { traits, traitGroups, entities }: { traits: Trait[]; traitGroups: TraitGroup[]; entities: Entity[] },
  tree: ReturnType<typeof ownedTraitTree>,
) => traits.some((t) => t.id === id) || traitGroups.some((g) => g.id === id) || !!findOwnedItem(entities, id)
  || tree.entityNodes.has(id) || tree.linkRows.has(id);

/** The + control and the folds, over a tree the caller built. */
function useTraitsBar(
  { onSelect, collapse }: Pick<TraitsListOptions, 'onSelect' | 'collapse'>,
  { advanced, parents, treeRows }: { advanced: boolean; parents: string[]; treeRows?: ReturnType<typeof ownedTraitRows> },
): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const { addTrait, addTraitGroup, editEntity } = useWorldActions();
  // The adds read the lists when they run, so the bar redraws for no list write.
  const authored = useAuthoredWorldStore();
  const rootCount = () => traitRootCount({ traits: authored.get('traits'), traitGroups: authored.get('traitGroups') });

  const handleAddTrait = (typed: string) => {
    const id = randomUUID();
    addTrait(newTrait(id, rootCount(), typed || undefined));
    onSelect(id);
  };
  const handleAddGroup = (typed: string) => {
    const id = randomUUID();
    addTraitGroup({
      id, name: typed || i18n.t(($) => $.editor.useWorldTraitsAdapter.newGroupName), playerDescription: '', aiDescription: '', parentId: null,
      order: rootCount(),
    });
    onSelect(id);
  };
  // The world holds at most one Blueprints group, so its add hides once it exists.
  const handleAddBlueprints = () => {
    const id = randomUUID();
    addTraitGroup({
      id, name: i18n.t(($) => $.editor.useWorldTraitsAdapter.blueprintsName), playerDescription: '', aiDescription: '', parentId: null,
      order: rootCount(), system: 'blueprints',
    });
    onSelect(id);
  };
  // The first add to an entity gives it a node in the tree, which reveals the selected row.
  const handleAddToEntity = (kind: OwnedKind, entityId: string, typed: string) => {
    const id = randomUUID();
    const name = typed || undefined;
    editEntity(entityId, (e) => (kind === 'trait' ? addOwnedTrait(e, id, name) : addOwnedGroup(e, id, name)));
    onSelect(id);
  };

  return {
    collapse: { noun: 'traits', parents, rows: treeRows, state: collapse },
    add: advanced ? {
      label: t(($) => $.editor.useWorldTraitsAdapter.addToTraits),
      menu: (
        <TraitsAddMenu
          advanced={advanced}
          onAddGroup={handleAddGroup}
          onAddTrait={handleAddTrait}
          onAddToEntity={handleAddToEntity}
          onAddBlueprints={handleAddBlueprints}
        />
      ),
    } : { label: t(($) => $.editor.useWorldTraitsAdapter.addToTraits), onAdd: handleAddTrait },
    placeholder: t(($) => $.editor.useWorldTraitsAdapter.filterTraits),
    // The tree draws its own empty hint.
    isEmpty: false,
  };
}

/** What the Traits toolbar draws. */
export function useWorldTraitsToolbar(options: Pick<TraitsListOptions, 'onSelect' | 'collapse'>): ListToolbarAdapter {
  const { advanced } = useEditorMode();
  const parents = useFolderIds((s) => [s.traits, s.traitGroups, s.entities, advanced], (s) => treeParentIds(ownedTraitRows(
    ownedTraitTree({ traits: s.traits, traitGroups: s.traitGroups }, s.entities, [], { links: true, emptySystemNodes: advanced }),
    new Set(),
  )));
  return useTraitsBar(options, { advanced, parents });
}

/** The Traits tab's list side: the tree and a flat search over world traits, owned traits and Links. `dialog` is
 *  the remove confirmation the search rows open. */
export function useWorldTraitsList({ selectedId, onSelect, collapse }: TraitsListOptions): { adapter: ListSideAdapter; dialog: ReactNode } {
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const placementLetters = useDerivedWorld('placementLetters');
  const { setTraits, setTraitGroups, editEntity } = useWorldActions();
  const { t } = useTranslation(['editor', 'shared']);
  const { ask: askRemoveWorldTrait, dialog } = useRemoveWorldTrait();
  const model = useTraitTreeModel();
  const { tree } = model;
  const treeRows = useMemo(() => ownedTraitRows(tree, new Set()), [tree]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);
  const bar = useTraitsBar({ onSelect, collapse }, { advanced: model.advanced, parents, treeRows });

  const duplicateWorldTrait = (id: string) => {
    const res = duplicateTraitNode(traitGroups, traits, id);
    setTraitGroups(res.groups);
    setTraits(res.traits);
    onSelect(res.newId);
  };
  const duplicateOwnedTrait = (ownerId: string, id: string) => {
    const owner = entities.find((e) => e.id === ownerId);
    if (!owner) return;
    const res = duplicateTraitNode(owner.traitGroups ?? [], owner.traits ?? [], id);
    editEntity(owner.id, (e) => withOwnedTraits(e, res.traits, res.groups));
    onSelect(res.newId);
  };

  // World traits read bare; an entity's traits and Links read `Owner › Name`, so two owners' rows differ.
  const rows = (): ListEditorRow[] => {
    const under = (ownerName: string, name: string) => `${ownerName}${OWNER_NAME_SEPARATOR}${name}`;
    const linkRows = [...tree.linkRows.values()].filter((row) => row.root);
    return [
      ...traits.map((item): ListEditorRow => ({
        id: item.id,
        name: item.name,
        sortable: true,
        actions: [
          { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicateWorldTrait(item.id) },
          { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => { askRemoveWorldTrait(item.id, false); onSelect(null); } },
        ],
      })),
      ...entities.flatMap((entity) => [
        ...(entity.traits ?? []).map((item): ListEditorRow => ({
          id: item.id,
          name: under(entity.name, item.name),
          actions: [
            { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicateOwnedTrait(entity.id, item.id) },
            { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => editEntity(entity.id, (e) => removeOwnedItem(e, item.id)) },
          ],
        })),
        ...linkRows.filter((row) => row.entityId === entity.id).map((row): ListEditorRow => ({
          id: row.link.id,
          name: under(entity.name, originalOf({ traits, traitGroups }, row.originalId)?.item.name ?? row.link.originalName),
          icon: <Link2 className="h-4 w-4 shrink-0" aria-label={t(($) => $.editor.useWorldTraitsAdapter.link)} />,
          actions: [{
            icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.editor.useWorldTraitsAdapter.removeLink),
            onClick: () => editEntity(entity.id, (e) => removeLink(e, row.link.id)),
          }],
        })),
      ]),
    ];
  };

  // Moves a world trait by its place in the world's array, not its place in the tree (drift log #3).
  const onReorder = (activeId: string, overId: string) => {
    const oldIndex = traits.findIndex((t) => t.id === activeId);
    const newIndex = traits.findIndex((t) => t.id === overId);
    if (oldIndex === -1 || newIndex === -1) return;
    setTraits(arrayMove(traits, oldIndex, newIndex));
  };

  const adapter: ListSideAdapter = {
    tree: <TraitTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} />,
    ...bar,
    rows,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'traits',
    onReorder,
    holds: (id) => holdsIn(id, { traits, traitGroups, entities }, tree),
    emptyHint: null,
  };
  return { adapter, dialog };
}

/** The footer under a trait. It reads no panel tab, so a tab change leaves it alone. */
export function useWorldTraitsFooter(selectedId: string | null, onSelect: (id: string | null) => void): () => ReactNode {
  const { advanced } = useEditorMode();
  // Which footer the selection takes: true for a Link row, a Blueprint item's id for Link To…, else null.
  const kind = useTreeSelect((s) => [s.traits, s.traitGroups, s.entities, advanced, selectedId], (slices) => {
    const tree = ownedTraitTree(slices, slices.entities, [], { links: true, emptySystemNodes: advanced });
    const { linkRow, linkOwner, shownOriginalId } = traitSelection(selectedId, slices, tree);
    if (linkRow && linkOwner && shownOriginalId) return true;
    return advanced && shownOriginalId && isBlueprintItem(slices, shownOriginalId) ? shownOriginalId : null;
  });
  // A link row's footer holds Edit Blueprint and Reset to Blueprint; a Blueprint item's, in Advanced, Link To….
  const footer = (): ReactNode => {
    if (kind === true) return <SelectedLinkFooter selectedId={selectedId} onSelect={onSelect} />;
    return kind ? <LinkToOwnerButton originalId={kind} /> : null;
  };
  return footer;
}

function SelectedLinkFooter({ selectedId, onSelect }: { selectedId: string | null; onSelect: (id: string | null) => void }) {
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const { tree } = useTraitTreeModel();
  const { linkRow, linkOwner, shownOriginalId } = traitSelection(selectedId, { traits, traitGroups, entities }, tree);
  return linkRow && linkOwner && shownOriginalId
    ? <LinkFooter owner={linkOwner} row={linkRow} onEditBlueprint={() => onSelect(shownOriginalId)} /> : null;
}

/** The Traits tab's detail side: the trait, group, entity node or Link panel. */
export function useWorldTraitsDetail({
  selectedId, onSelect, navigate, tab, onTabChange, focusField, onOpenEffects, onOpenSkills,
}: TraitsDetailOptions): DetailSideAdapter {
  const traits = useAuthoredWorld('traits');
  const traitGroups = useAuthoredWorld('traitGroups');
  const entities = useAuthoredWorld('entities');
  const { tree } = useTraitTreeModel();
  const footer = useWorldTraitsFooter(selectedId, onSelect);
  const selection = traitSelection(selectedId, { traits, traitGroups, entities }, tree);
  const { owned, trait, group, traitNode, linkRow, linkOwner, linkedTrait, linkedGroup } = selection;

  const detail = (id: string | null) => id && (
    <>
      {group && <GroupManager key={group.id} group={group} ownerId={owned?.entity.id} />}
      {traitNode && (
        <EntityNodePanel
          key={traitNode.id}
          entity={traitNode}
          onOpenEntity={() => navigate('entities', traitNode.id, 'traits')}
        />
      )}
      {!group && trait && (
        <TraitManager
          key={trait.id}
          trait={trait}
          owner={owned?.entity}
          // A conflict note names a rival trait; clicking the name lands on it like a Bench finding does.
          onOpenTrait={(traitId) => navigate('traits', traitId)}
          onOpenEntity={(entityId) => navigate('entities', entityId)}
          tab={tab}
          onTabChange={onTabChange}
          focusField={focusFieldForItem(focusField, trait.id)}
          onOpenEffects={onOpenEffects}
          onOpenSkills={onOpenSkills}
        />
      )}
      {linkRow && linkOwner && linkedTrait && (
        <LinkedTraitManager
          key={id}
          owner={linkOwner}
          link={linkRow.link}
          original={linkedTrait}
          onOpenTrait={(traitId) => navigate('traits', traitId)}
          onOpenEntity={(entityId) => navigate('entities', entityId)}
          tab={tab}
          onTabChange={onTabChange}
          focusField={focusFieldForItem(focusField, linkedTrait.id)}
          onOpenEffects={onOpenEffects}
          onOpenSkills={onOpenSkills}
        />
      )}
      {linkRow && linkOwner && linkedGroup && (
        <GroupManager
          key={id}
          group={linkedGroup}
          readOnly
          detailsHeader={<LinkedFromLine originalId={linkedGroup.id} />}
          detailsFooter={<ThisLinkSection entity={linkOwner} link={linkRow.link} originalId={linkedGroup.id} />}
        />
      )}
    </>
  );

  return {
    detail,
    footer,
    // Tabbed panels keep their strip above a body that scrolls itself.
    fills: () => traitSelectionFills(selection),
    holds: (id) => holdsIn(id, { traits, traitGroups, entities }, tree),
  };
}

/** The World Editor's Traits tab as one List Editor adapter. */
export function useWorldTraitsAdapter(options: TraitsListOptions & TraitsDetailOptions): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const { adapter, dialog } = useWorldTraitsList(options);
  const detail = useWorldTraitsDetail(options);
  return { adapter: { ...adapter, ...detail }, dialog };
}
