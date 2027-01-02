import { useMemo, useRef, type ReactNode } from 'react';
import { Coins, Copy, FilePlus, FolderPlus, Shield, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import { Hint } from '@/components/ui/typography';
import { currencyItemUses } from '@/lib/currencyDeletes';
import { labelPlaceholders } from '@/lib/placementLetters';
import { usedByText } from '@/lib/usedByText';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { treeParentIds, type TreeCollapse } from '@/components/treeCollapse';
import { useAuthoredWorld, useDerivedWorld, useWorldActions } from '@/contexts/authoredWorldStore';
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
import { RemoveItemDialog, type PendingItemRemoval } from './RemoveItemDialog';
import { CURRENCIES_ID, EQUIPMENT_ID, holdsItem } from '@/views/worldEditor/tabs/items/rules';

export { CURRENCIES_ID, EQUIPMENT_ID };

type ItemsSelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type ItemsListOptions = ItemsSelection & {
  /** The tree's collapsed groups, held by the World Editor for the visit. */
  collapse: TreeCollapse;
};

export type ItemsDetailOptions = {
  onSelect: (id: string | null) => void;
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
};

function useDuplicateItem(onSelect: (id: string | null) => void) {
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const { setItems, setItemGroups } = useWorldActions();
  return (id: string) => {
    const next = duplicateItemNode(itemGroups, items, id);
    if (next.groups !== itemGroups) setItemGroups(next.groups);
    setItems(next.items);
    onSelect(next.newId);
  };
}

/** What the Items toolbar draws: the + control and the folds. */
export function useWorldItemsToolbar({ onSelect, collapse }: Pick<ItemsListOptions, 'onSelect' | 'collapse'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const currencies = useAuthoredWorld('currencies');
  const { setItems, addItemGroup } = useWorldActions();
  const { advanced } = useEditorMode();
  const treeRows = useMemo(() => flattenItemTree(itemGroups, items), [itemGroups, items]);
  const parents = useMemo(() => treeParentIds(treeRows), [treeRows]);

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
  return {
    collapse: { noun: 'items', parents, rows: treeRows, state: collapse },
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
    isEmpty: items.length === 0 && itemGroups.length === 0,
  };
}

/** The Items tab's list side: the folder tree and a flat sortable search over items. `dialog` is the delete confirmation. */
export function useWorldItemsList({ selectedId, onSelect, collapse }: ItemsListOptions): { adapter: ListSideAdapter; dialog: ReactNode } {
  const { t } = useTranslation(['editor', 'shared']);
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const currencies = useAuthoredWorld('currencies');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { setItems, removeItem } = useWorldActions();
  const bar = useWorldItemsToolbar({ onSelect, collapse });
  const open = useRef<(pending: PendingItemRemoval) => void>(null);
  const duplicate = useDuplicateItem(onSelect);

  const remove = (id: string) => {
    removeItem(id);
    if (selectedId === id) onSelect(null);
  };
  // An item that is a Currency Item asks first, naming the Currency; any other item goes at once.
  const askRemove = (id: string) => {
    const item = items.find((i) => i.id === id);
    const text = usedByText(currencyItemUses(currencies, id, (name) => labelPlaceholders(name, placeholders)));
    if (item && text) open.current?.({ id, name: item.name, text });
    else remove(id);
  };

  const adapter: ListSideAdapter = {
    pinned: [
      { id: EQUIPMENT_ID, name: t(($) => $.editor.useWorldItemsAdapter.equipmentSettings), icon: <Shield className="h-4 w-4" aria-hidden /> },
      { id: CURRENCIES_ID, name: t(($) => $.editor.useWorldItemsAdapter.currencies), icon: <Coins className="h-4 w-4" aria-hidden /> },
    ],
    tree: <ItemTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} onDuplicate={duplicate} onRemoveItem={askRemove} />,
    ...bar,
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
    onReorder: (activeId, overId) => {
      const from = items.findIndex((i) => i.id === activeId);
      const to = items.findIndex((i) => i.id === overId);
      if (from !== -1 && to !== -1 && from !== to) setItems(arrayMove(items, from, to));
    },
    holds: (id) => holdsItem(id, { items, itemGroups }),
    emptyHint: <Hint className="p-3">{t(($) => $.editor.useWorldItemsAdapter.emptyHint)}</Hint>,
  };
  return { adapter, dialog: <RemoveItemDialog handle={open} onRemove={remove} /> };
}

/** The Items tab's detail side: the pinned entries' editors, and the group or item panel. */
export function useWorldItemsDetail({
  onSelect, tab, onTabChange, placeholderId, onPlaceholderIdChange, onOpenWorldPlaceholder, onOpenEffects, onOpenSkills, focusField,
}: ItemsDetailOptions): DetailSideAdapter {
  const { t } = useTranslation('editor');
  const items = useAuthoredWorld('items');
  const itemGroups = useAuthoredWorld('itemGroups');
  const { removeItemGroup } = useWorldActions();
  const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const groupById = useMemo(() => new Map(itemGroups.map((group) => [group.id, group])), [itemGroups]);
  const duplicate = useDuplicateItem(onSelect);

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

  return {
    detail,
    // The tabbed item panel keeps its strip above a body that scrolls itself.
    fills: (id) => byId.has(id),
    holds: (id) => holdsItem(id, { items, itemGroups }),
  };
}

/**
 * The World Editor's Items tab as one List Editor adapter. The panel's tab and open placeholder are held by
 * the host, so they survive a switch between items.
 */
export function useWorldItemsAdapter(options: ItemsListOptions & ItemsDetailOptions): { adapter: ListEditorAdapter; dialog: ReactNode } {
  const { adapter, dialog } = useWorldItemsList(options);
  const detail = useWorldItemsDetail(options);
  return { adapter: { ...adapter, ...detail }, dialog };
}
