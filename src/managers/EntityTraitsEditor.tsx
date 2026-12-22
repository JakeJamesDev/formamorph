import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Copy, FilePlus, FolderPlus, Link2, X } from 'lucide-react';
import { ListEditor, type ListEditorLayout } from '@/components/ListEditor';
import type { ListEditorAdapter, ListEditorRow } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { ListDetailFirstRow } from '@/components/ui/list-detail';
import { TraitStoreContext, type EntityRoot, type TraitStore } from '@/contexts/TraitStoreContext';
import { addOwnedGroup, addOwnedTrait } from '@/lib/ownedTraits';
import { labelPlaceholders } from '@/lib/placementLetters';
import { SELF_ENTITY } from '@/lib/portableTraits';
import { removeLink } from '@/lib/traitLinks';
import { duplicateTraitNode, entityRootTraitTree, linkRowRemovable, ownedTraitRows, type LinkRow } from '@/lib/traitTree';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { randomUUID } from '@/lib/uuid';
import type { TraitRequirement } from '@/types';
import type { TraitPanelTab } from '@/views/traitPanelTabs';
import GroupManager from './GroupManager';
import { LinkedFromLine, LinkedTraitManager, LinkFooter, LinkNotice, ThisLinkSection } from './TraitLinkPanel';
import TraitManager from './TraitManager';
import TraitTree from './TraitTree';
import { Hint } from '@/components/ui/typography';

/** A trait store whose root is one entity: what this editor edits. */
export type EntityTraitStore = TraitStore & { entityRoot: EntityRoot };

/**
 * One entity's traits on the List Editor: the Traits tab's tree over the entity's own items, and the trait,
 * group or Link panel beside or over the list. The caller holds the selection. While a search is typed the
 * list is flat: matching traits and Links, never groups.
 */
const EntityTraitsEditor = ({ store, layout, selectedId, onSelect, onOpenEntity, ownerLine = true, emptyHint, detailHeader, placeholder, collapse, onOpenEffects, onOpenSkills }: {
  store: EntityTraitStore;
  layout: ListEditorLayout;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenEntity?: (id: string) => void;
  /** Off, a trait's Details drop their "Owned by" line: for a host whose heading already names the entity. */
  ownerLine?: boolean;
  /** What the list shows while the entity has no traits, groups or Links. */
  emptyHint: ReactNode;
  /** Tops the detail pane: a host's placeholder palette. */
  detailHeader?: ReactNode;
  /** The list box's text: a host under the World Editor's header search reads "Filter …". */
  placeholder?: string;
  /** The host's collapsed groups, which outlive the list. Absent = no Collapse All button. */
  collapse?: TreeCollapse;
  /** Opens the World Editor's Effects tab; absent where the host has none. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
}) => {
  const { t } = useTranslation(['editor', 'shared']);
  const { owner, world } = store.entityRoot;
  const { placeholders, traits, traitGroups } = store;
  const [tab, setTab] = useState<TraitPanelTab>('details');
  const resetTab = useCallback(() => setTab('details'), []);

  const tree = useMemo(() => entityRootTraitTree(owner, world), [owner, world]);
  const treeRows = useMemo(() => ownedTraitRows(tree, new Set()), [tree]);
  const trait = traits.find((t) => t.id === selectedId);
  const group = traitGroups.find((g) => g.id === selectedId);
  const linkRow = selectedId ? tree.linkRows.get(selectedId) : undefined;
  const linkedTrait = linkRow && world?.traits.find((t) => t.id === linkRow.originalId);
  const linkedGroup = linkRow && world?.traitGroups.find((g) => g.id === linkRow.originalId);
  const entityName = labelPlaceholders(owner.name, placeholders);

  // The row that shows a trait or group id here: its own row, or the row of the Link that reads it. Null when
  // the entity doesn't hold it, so a target outside the entity has nowhere to open.
  const ownsItem = (id: string) => traits.some((t) => t.id === id) || traitGroups.some((g) => g.id === id);
  const rowOf = (id: string): string | null => {
    if (ownsItem(id)) return id;
    const link = [...tree.linkRows.values()].find((row) => row.root && row.originalId === id);
    return link ? link.link.id : null;
  };
  const openHeld = (id: string) => {
    const row = rowOf(id);
    if (row) onSelect(row);
  };
  // "Playing as" the entity itself opens the entity where a host can; every other persona is outside.
  const requirementOpens = (r: TraitRequirement) => (r.kind === 'playingAs'
    ? !!onOpenEntity && (r.id === owner.id || r.id === SELF_ENTITY)
    : r.kind !== 'time' && r.kind !== 'weather' && r.kind !== 'opening' && rowOf(r.id) !== null);
  const nameChips = <PlaceholderText text={owner.name} placeholders={placeholders} />;

  const add = (typed: string, addItem: typeof addOwnedTrait) => {
    const id = randomUUID();
    const next = addItem(owner, id, typed || undefined);
    store.setTraits(next.traits ?? []);
    store.setTraitGroups(next.traitGroups ?? []);
    onSelect(id);
  };
  const duplicate = (id: string) => {
    const res = duplicateTraitNode(traitGroups, traits, id);
    store.setTraitGroups(res.groups);
    store.setTraits(res.traits);
    onSelect(res.newId);
  };
  const remove = (id: string) => {
    store.removeTrait(id);
    if (id === selectedId) onSelect(null);
  };
  const removeLinkRow = (row: LinkRow) => {
    store.editEntity(row.entityId, (e) => removeLink(e, row.link.id));
    if (row.link.id === selectedId) onSelect(null);
  };

  const rows = (): ListEditorRow[] => {
    // A Link's row carries the name the tree shows for it: the Original's, or the stored one with no Original.
    const rowName = (id: string) => tree.traits.find((t) => t.id === id)?.name ?? tree.groups.find((g) => g.id === id)?.name ?? '';
    return [
      ...traits.map((trait): ListEditorRow => ({
        id: trait.id,
        name: trait.name,
        actions: [
          { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicate(trait.id) },
          { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => remove(trait.id) },
        ],
      })),
      ...[...tree.linkRows.values()].filter((row) => row.root).map((row): ListEditorRow => ({
        id: row.link.id,
        name: rowName(row.link.id),
        icon: <Link2 className="h-4 w-4 shrink-0" aria-label={t(($) => $.editor.entityTraitsEditor.link)} />,
        labelClass: row.unbound ? 'text-muted-foreground' : undefined,
        actions: linkRowRemovable(row, world) ? [{ icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.editor.entityTraitsEditor.removeLink), onClick: () => removeLinkRow(row) }] : [],
      })),
    ];
  };

  const detail = (id: string | null) => (
    <div className="p-4">
      {linkRow ? (
        linkRow.unbound ? (
          <ListDetailFirstRow align="center">
            <LinkNotice>
              {world
                ? <Trans t={t} i18nKey={($) => $.editor.entityTraitsEditor.linkedToMissing} components={{ name: <strong><PlaceholderText text={linkRow.link.originalName} placeholders={placeholders} /></strong> }} />
                : <Trans t={t} i18nKey={($) => $.editor.entityTraitsEditor.linkedToStandalone} components={{ name: <strong><PlaceholderText text={linkRow.link.originalName} placeholders={placeholders} /></strong> }} />}
            </LinkNotice>
          </ListDetailFirstRow>
        ) : (
          <div key={id}>
            {linkedTrait ? (
              <LinkedTraitManager
                owner={owner}
                link={linkRow.link}
                original={linkedTrait}
                onOpenTrait={openHeld}
                onOpenEntity={onOpenEntity}
                requirementOpens={requirementOpens}
                tab={tab}
                onTabChange={setTab}
                onOpenEffects={onOpenEffects}
                onOpenSkills={onOpenSkills}
              />
            ) : linkedGroup && (
              <GroupManager
                group={linkedGroup}
                readOnly
                detailsHeader={<LinkedFromLine originalId={linkRow.originalId} />}
                detailsFooter={<ThisLinkSection entity={owner} link={linkRow.link} originalId={linkRow.originalId} />}
              />
            )}
          </div>
        )
      ) : group ? (
        <GroupManager key={group.id} group={group} ownerId={owner.id} />
      ) : trait ? (
        <TraitManager
          key={trait.id}
          trait={trait}
          owner={owner}
          ownerLine={ownerLine}
          onOpenTrait={openHeld}
          onOpenEntity={onOpenEntity}
          requirementOpens={requirementOpens}
          tab={tab}
          onTabChange={setTab}
          onOpenEffects={onOpenEffects}
          onOpenSkills={onOpenSkills}
        />
      ) : (
        <Hint>{t(($) => $.editor.entityTraitsEditor.selectTrait)}</Hint>
      )}
    </div>
  );

  const adapter: ListEditorAdapter = {
    tree: <TraitTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} />,
    collapse: collapse && { noun: 'traits', parents: treeParentIds(treeRows), rows: treeRows, state: collapse },
    rows,
    names: { placeholders },
    noun: 'traits',
    detail,
    footer: () => (linkRow && !linkRow.unbound ? <LinkFooter owner={owner} row={linkRow} /> : undefined),
    add: {
      label: t(($) => $.editor.entityTraitsEditor.addTo, { name: entityName }),
      menu: (
        <>
          <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={<Trans t={t} i18nKey={($) => $.editor.entityTraitsEditor.addGroupTo} components={{ name: nameChips }} />} onAdd={(typed) => add(typed, addOwnedGroup)} />
          <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={<Trans t={t} i18nKey={($) => $.editor.entityTraitsEditor.addTraitTo} components={{ name: nameChips }} />} onAdd={(typed) => add(typed, addOwnedTrait)} />
        </>
      ),
    },
    placeholder: placeholder ?? t(($) => $.editor.entityTraitsEditor.searchPlaceholder),
    holds: (id) => ownsItem(id) || tree.linkRows.has(id),
    isEmpty: !(traits.length || traitGroups.length || owner.traitLinks?.length),
    emptyHint,
    onDropStale: resetTab,
  };

  return (
    <TraitStoreContext.Provider value={store}>
      <ListEditor adapter={adapter} layout={layout} selectedId={selectedId} onSelect={onSelect} backLabel={t(($) => $.editor.entityTraitsEditor.traits)} detailHeader={detailHeader} />
    </TraitStoreContext.Provider>
  );
};

export default EntityTraitsEditor;
