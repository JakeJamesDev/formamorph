import { useMemo, useState, type ReactNode } from 'react';
import { EQUIPMENT_SOURCE_ID } from '@/lib/formaquestion/sharedPages';
import { Coins, Copy, FilePlus, FolderPlus, Shield, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Hint } from '@/components/ui/typography';
import { currencyItemUses } from '@/lib/currencyDeletes';
import { labelPlaceholders } from '@/lib/placementLetters';
import { usedByText } from '@/lib/usedByText';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { useGameData } from '@/contexts/GameDataContext';
import { arrayMove } from '@dnd-kit/sortable';
import { defaultCurrencyPatch } from '@/lib/currency/rows';
import { blankItem } from '@/lib/items';
import { duplicateItemNode, flattenItemTree, itemRootCount } from '@/lib/itemGroupTree';
import { useEditorMode } from '@/lib/editorMode';
import { randomUUID } from '@/lib/uuid';
import type { ItemPanelTab } from '@/views/itemPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import type { FocusFieldHint } from '@/types';
import ItemManager from './ItemManager';
import ItemGroupManager from './ItemGroupManager';
import ItemTree from './ItemTree';
import CurrenciesEditor from './CurrenciesEditor';
import EquipmentEditor from './EquipmentEditor';

/** The selection id of the pinned Equipment Settings entry; item ids are UUIDs, so it never meets one. */
export const EQUIPMENT_ID = EQUIPMENT_SOURCE_ID;
/** The selection id of the pinned Currencies entry. */
// eslint-disable-next-line no-restricted-syntax -- selection id, not text
export const CURRENCIES_ID = 'currencies';

/**
 * The World Editor's Items tab as a List Editor adapter: the folder tree, a flat sortable search over items,
 * and the group or item panel. The panel's tab and open placeholder are held by the host, so they survive a
 * switch between items.
 */
export function useWorldItemsAdapter({
  selectedId, onSelect, collapse, tab, onTabChange, placeholderId, onPlaceholderIdChange, onOpenWorldPlaceholder, onOpenEffects, onOpenSkills, focusField,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  tab: ItemPanelTab;
  onTabChange: (tab: ItemPanelTab) => void;
  placeholderId: string | null;
  onPlaceholderIdChange: (id: string | null) => void;
  onOpenWorldPlaceholder: (id: string) => void;
  /** Opens the Effects tab, from an item's After Use Effects hint. */
  onOpenEffects?: () => void;
  /** Opens the World Editor's Skills tab, for the Add menu's line with no Skills. */
  onOpenSkills?: () => void;
  /** The search target the find bar just navigated to. */
  focusField?: FocusFieldHint | null;
}): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const { t } = useTranslation(['editor', 'shared']);
  const {
    items, itemGroups, setItems, setItemGroups, addItemGroup, removeItemGroup, removeItem, currencies, placeholders, placementLetters, placeholderOwners,
  } = useGameData();
  const { advanced } = useEditorMode();
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const groupById = useMemo(() => new Map(itemGroups.map((group) => [group.id, group])), [itemGroups]);
  const treeRows = useMemo(() => flattenItemTree(itemGroups, items), [itemGroups, items]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);
  const [pending, setPending] = useState<{ id: string; name: string; text: string } | null>(null);

  // New items and groups append at the root; the author drags them into folders.
  const add = (typed: string) => {
    const id = randomUUID();
    const order = itemRootCount(itemGroups, items);
    setItems([...items, { ...blankItem(id, typed || undefined), ...defaultCurrencyPatch(currencies), order }]);
    onSelect(id);
  };
  const addGroup = (typed: string) => {
    const id = randomUUID();
    addItemGroup({ id, name: typed || i18n.t(($) => $.editor.useWorldItemsAdapter.newGroupName), parentId: null, order: itemRootCount(itemGroups, items) });
    onSelect(id);
  };
  const duplicate = (id: string) => {
    const next = duplicateItemNode(itemGroups, items, id);
    if (next.groups !== itemGroups) setItemGroups(next.groups);
    setItems(next.items);
    onSelect(next.newId);
  };
  const deleteTitle = (name: string) => (name
    ? t(($) => $.editor.useWorldItemsAdapter.deleteTitle, { name })
    : t(($) => $.editor.useWorldItemsAdapter.deleteTitleUnnamed));
  const remove = (id: string) => {
    removeItem(id);
    if (selectedId === id) onSelect(null);
  };
  // An item that is a Currency Item asks first, naming the Currency; any other item goes at once.
  const askRemove = (id: string) => {
    const item = byId.get(id);
    const text = usedByText(currencyItemUses(currencies, id, (name) => labelPlaceholders(name, placeholders)));
    if (item && text) setPending({ id, name: item.name, text });
    else remove(id);
  };

  const detail = (id: string | null) => {
    if (id === EQUIPMENT_ID) return <EquipmentEditor />;
    if (id === CURRENCIES_ID) return <CurrenciesEditor />;
    const group = id ? groupById.get(id) : undefined;
    if (group) {
      return (
        <ItemGroupManager
          key={group.id}
          group={group}
          onDelete={() => removeItemGroup(group.id)}
          onDuplicate={() => duplicate(group.id)}
        />
      );
    }
    const item = id ? byId.get(id) : undefined;
    if (item) {
      return (
        <ItemManager
          key={item.id}
          item={item}
          tab={tab}
          onTabChange={onTabChange}
          placeholderId={placeholderId}
          onPlaceholderIdChange={onPlaceholderIdChange}
          onOpenWorldPlaceholder={onOpenWorldPlaceholder}
          onOpenEffects={onOpenEffects}
          onOpenSkills={onOpenSkills}
          focusField={focusFieldForItem(focusField ?? null, item.id)}
        />
      );
    }
    return (
      <div className="space-y-2">
        <span className="font-medium">{t(($) => $.editor.useWorldItemsAdapter.items)}</span>
        <Hint>{t(($) => $.editor.useWorldItemsAdapter.selectHint)}</Hint>
      </div>
    );
  };

  const adapter: ListEditorAdapter = {
    pinned: [
      { id: EQUIPMENT_ID, name: t(($) => $.editor.useWorldItemsAdapter.equipmentSettings), icon: <Shield className="h-4 w-4" aria-hidden /> },
      { id: CURRENCIES_ID, name: t(($) => $.editor.useWorldItemsAdapter.currencies), icon: <Coins className="h-4 w-4" aria-hidden /> },
    ],
    tree: <ItemTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} onDuplicate={duplicate} onRemoveItem={askRemove} />,
    collapse: { noun: 'items', parents, rows: treeRows, state: collapse },
    rows: () => items.map((item) => ({
      id: item.id,
      name: item.name,
      sortable: true,
      actions: [
        { icon: <Copy className="h-4 w-4" />, title: t(($) => $.shared.buttons.duplicate), onClick: () => duplicate(item.id) },
        { icon: <X className="h-4 w-4" />, destructive: true, title: t(($) => $.shared.buttons.delete), onClick: () => askRemove(item.id) },
      ],
    })),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'items',
    detail,
    // The tabbed item panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    onReorder: (activeId, overId) => {
      const from = items.findIndex((i) => i.id === activeId);
      const to = items.findIndex((i) => i.id === overId);
      if (from !== -1 && to !== -1 && from !== to) setItems(arrayMove(items, from, to));
    },
    // Simple mode has no groups, so its + adds an item directly.
    add: advanced
      ? {
        label: t(($) => $.editor.useWorldItemsAdapter.addMenu),
        menu: (
          <>
            <ListMenuRow icon={<FolderPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldItemsAdapter.addGroup)} onAdd={addGroup} />
            <ListMenuRow icon={<FilePlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldItemsAdapter.addItem)} onAdd={add} />
          </>
        ),
      }
      : { label: t(($) => $.editor.useWorldItemsAdapter.addItem), onAdd: add },
    placeholder: t(($) => $.editor.useWorldItemsAdapter.filter),
    holds: (id) => id === EQUIPMENT_ID || id === CURRENCIES_ID || byId.has(id) || groupById.has(id),
    isEmpty: items.length === 0 && itemGroups.length === 0,
    emptyHint: <Hint className="p-3">{t(($) => $.editor.useWorldItemsAdapter.emptyHint)}</Hint>,
  };
  const dialog = (
    <ConfirmDialog
      open={!!pending}
      onOpenChange={(open) => { if (!open) setPending(null); }}
      title={deleteTitle(labelPlaceholders(pending?.name ?? '', placeholders))}
      description={pending?.text ?? ''}
      confirmLabel={t(($) => $.shared.buttons.delete)}
      destructive
      onConfirm={() => {
        if (pending) remove(pending.id);
        setPending(null);
      }}
    />
  );
  return { adapter, dialog };
}
