import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { arrayMove } from '@dnd-kit/sortable';
import { Copy, Link2, X } from 'lucide-react';
import type { ListEditorAdapter, ListEditorRow } from '@/components/listEditorHooks';
import { useGameData } from '@/contexts/GameDataContext';
import { newTrait, traitRootCount } from '@/lib/blankWorld';
import { ownsOrLinksTraits, originalOf } from '@/lib/owners';
import { useEditorMode } from '@/lib/editorMode';
import { addOwnedGroup, addOwnedTrait, findOwnedItem, removeOwnedItem, withOwnedTraits } from '@/lib/ownedTraits';
import { OWNER_NAME_SEPARATOR } from '@/lib/placementLetters';
import type { FindingSection } from '@/lib/testBench/rules';
import { removeLink } from '@/lib/traitLinks';
import { blueprintsGroup, duplicateTraitNode, isBlueprintItem, ownedTraitRows, ownedTraitTree } from '@/lib/traitTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { FocusFieldHint } from '@/types';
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

/**
 * The World Editor's Traits tab as a List Editor adapter: the world's one tree, a flat search over world traits,
 * owned traits and Links, and the trait, group, entity node or Link panel for a selection. `dialog` is the
 * remove confirmation the search rows open; the host renders it.
 */
export function useWorldTraitsAdapter({ selectedId, onSelect, collapse, navigate, tab, onTabChange, focusField, onOpenEffects, onOpenSkills }: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  /** Lands on an item the way a Bench finding does; `entityTab` names the entity panel's tab to open. */
  navigate: (section: FindingSection, id: string, entityTab?: EntityPanelTab) => void;
  tab: TraitPanelTab;
  onTabChange: (tab: TraitPanelTab) => void;
  focusField: FocusFieldHint | null;
  /** Opens the World Editor's Effects tab. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
}): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const {
    traits, traitGroups, entities, entityGroups, placeholders, placementLetters, placeholderOwners,
    addTrait, addTraitGroup, setTraits, setTraitGroups, editEntity,
  } = useGameData();
  const { t } = useTranslation(['editor', 'shared']);
  const { advanced } = useEditorMode();
  const { ask: askRemoveWorldTrait, dialog } = useRemoveWorldTrait();

  const tree = useMemo(
    () => ownedTraitTree({ traits, traitGroups }, entities, [], { links: true, emptySystemNodes: advanced }),
    [traits, traitGroups, entities, advanced],
  );
  const treeRows = useMemo(() => ownedTraitRows(tree, new Set()), [tree]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);

  // A trait or group may be the world's or an entity's own; an entity node or a Link row reads through.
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

  const handleAddTrait = (typed: string) => {
    const id = randomUUID();
    addTrait(newTrait(id, traitRootCount({ traits, traitGroups }), typed || undefined));
    onSelect(id);
  };
  const handleAddGroup = (typed: string) => {
    const id = randomUUID();
    addTraitGroup({
      id, name: typed || i18n.t(($) => $.editor.useWorldTraitsAdapter.newGroupName), playerDescription: '', aiDescription: '', parentId: null,
      order: traitRootCount({ traits, traitGroups }),
    });
    onSelect(id);
  };
  // The world holds at most one Blueprints group, so its add hides once it exists.
  const handleAddBlueprints = () => {
    const id = randomUUID();
    addTraitGroup({
      id, name: i18n.t(($) => $.editor.useWorldTraitsAdapter.blueprintsName), playerDescription: '', aiDescription: '', parentId: null,
      order: traitRootCount({ traits, traitGroups }), system: 'blueprints',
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

  // A link row's footer holds Edit Blueprint and Reset to Blueprint; a Blueprint item's, in Advanced, Link To….
  const footer = () => {
    if (linkRow && linkOwner && shownOriginalId) {
      return <LinkFooter owner={linkOwner} row={linkRow} onEditBlueprint={() => onSelect(shownOriginalId)} />;
    }
    return advanced && shownOriginalId && isBlueprintItem({ traits, traitGroups }, shownOriginalId)
      ? <LinkToOwnerButton originalId={shownOriginalId} /> : null;
  };

  const adapter: ListEditorAdapter = {
    tree: <TraitTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} />,
    collapse: { noun: 'traits', parents, rows: treeRows, state: collapse },
    rows,
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'traits',
    detail,
    footer,
    // Tabbed panels keep their strip above a body that scrolls itself.
    fills: () => (!group && !!trait) || (!!linkRow && !!linkOwner && !!linkedTrait),
    onReorder,
    add: advanced ? {
      label: t(($) => $.editor.useWorldTraitsAdapter.addToTraits),
      menu: (
        <TraitsAddMenu
          advanced={advanced}
          entities={entities}
          entityGroups={entityGroups}
          hasBlueprints={!!blueprintsGroup(traitGroups)}
          onAddGroup={handleAddGroup}
          onAddTrait={handleAddTrait}
          onAddToEntity={handleAddToEntity}
          onAddBlueprints={handleAddBlueprints}
        />
      ),
    } : { label: t(($) => $.editor.useWorldTraitsAdapter.addToTraits), onAdd: handleAddTrait },
    placeholder: t(($) => $.editor.useWorldTraitsAdapter.filterTraits),
    holds: (id) => traits.some((t) => t.id === id) || traitGroups.some((g) => g.id === id) || !!findOwnedItem(entities, id)
      || tree.entityNodes.has(id) || tree.linkRows.has(id),
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
  return { adapter, dialog };
}
