import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ListEditor } from '@/components/ListEditor';
import { PlaceholderScopeProvider } from '@/contexts/PlaceholderStoreContext';
import { useHasPlaceholderLists, usePlaceholderLists, usePlaceholderStoreOwners, usePlaceholders } from '@/contexts/placeholderStoreHooks';
import { useEditorMode } from '@/lib/editorMode';
import { OWNER_NAME_SEPARATOR, labelPlaceholders } from '@/lib/placementLetters';
import { useDerivedWorldOptional } from '@/contexts/authoredWorldStore';
import { placeholderList, placeholderOwnerRef, type PlaceholderHome, type PlaceholderOwnerKind } from '@/lib/placeholderHomes';
import { ownerPlaceholderNodes } from '@/lib/placeholderScopes';
import PlaceholderList from './PlaceholderList';
import { usePlaceholderDetail } from './PlaceholderDetail';
import { usePlaceholderListAdapter } from './usePlaceholderListAdapter';
import { usePlaceholderRowActions } from './usePlaceholderRowActions';
import { Hint } from '@/components/ui/typography';

interface ScopedSelection {
  /** The open row, held by the host so a tab switch keeps it; the editor clears one the owner doesn't hold. */
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Opens a world placeholder where the world's list is edited: a copy's Edit Blueprint. */
  onOpenWorldPlaceholder: (id: string) => void;
}

/** One owner's placeholders on the List Editor, stacked: its tree, a flat search over its rows, and the
 *  detail router's pane over the list. Reads the scoped store. */
const ScopedPlaceholdersEditor = ({ home, selectedId, onSelect, onOpenWorldPlaceholder }: ScopedSelection & { home: PlaceholderHome & { ownerId: string } }) => {
  const { t } = useTranslation('editor');
  const placeholders = usePlaceholders();
  const lists = usePlaceholderLists();
  const owners = usePlaceholderStoreOwners();
  const letters = useDerivedWorldOptional('placementLetters');
  const { detail, footer, fills } = usePlaceholderDetail({ selectedId, onSelect: onOpenWorldPlaceholder });
  // A duplicate lands in its source's list, so a shared row's duplicate opens on the top-level tab (Q39).
  const openDuplicate = (rowId: string, sourceId: string) => {
    if (lists && placeholderList(lists, home).some((p) => p.id === sourceId)) onSelect(rowId);
    else onOpenWorldPlaceholder(rowId);
  };
  const { rowRules, dialog } = usePlaceholderRowActions({ selectedId, onSelect, openDuplicate });
  const nodes = useMemo(() => (lists ? ownerPlaceholderNodes(lists, home) : []), [lists, home]);
  const ownerName = lists ? labelPlaceholders(placeholderOwnerRef(lists, home.ownerId)?.name ?? '', placeholders) : '';
  const adapter = usePlaceholderListAdapter({
    nodes,
    lists: lists ?? {},
    rowRules,
    names: { placeholders, letters, owners },
    tree: <PlaceholderList selectedId={selectedId} onSelect={onSelect} openDuplicate={openDuplicate} />,
    detail,
    footer,
    fills,
    addLabel: t(($) => $.editor.scopedPlaceholdersSection.addToOwner, { name: ownerName }),
    onSelect,
    placeholder: t(($) => $.editor.scopedPlaceholdersSection.filterPlaceholders),
  });
  if (!lists) return null;
  return (
    <>
      <ListEditor adapter={adapter} layout="stacked" selectedId={selectedId} onSelect={onSelect} backLabel={t(($) => $.editor.scopedPlaceholdersSection.backLabel)} />
      {dialog}
    </>
  );
};

/**
 * The Placeholders tab of an entity, item or dictionary panel: the same editor as the top-level tab, bound to this
 * one owner's list. A placeholder made here belongs to the owner and reads `Owner › Name` everywhere else in
 * the world. Advanced mode only, like the tab itself. It binds only to a store that carries the world's
 * lists, so a library modal's own store renders nothing here.
 */
const ScopedPlaceholdersSection = ({ kind, ownerId, ...selection }: ScopedSelection & {
  kind: PlaceholderOwnerKind;
  ownerId: string;
}) => {
  const { t } = useTranslation('editor');
  const { advanced } = useEditorMode();
  const hasLists = useHasPlaceholderLists();
  const home = useMemo(() => ({ kind, ownerId }), [kind, ownerId]);
  if (!advanced || !hasLists) return null;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <Hint>
        {t(($) => $.editor.scopedPlaceholdersSection.readsAs, { separator: OWNER_NAME_SEPARATOR })}
      </Hint>
      <PlaceholderScopeProvider scope={home}>
        <ScopedPlaceholdersEditor home={home} {...selection} />
      </PlaceholderScopeProvider>
    </div>
  );
};

export default ScopedPlaceholdersSection;
