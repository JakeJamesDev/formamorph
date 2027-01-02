import { useEffect, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { type DragEndEvent } from '@dnd-kit/core';
import { verticalListSortingStrategy } from '@dnd-kit/sortable';
import { EditorDndContext, StableSortableContext } from '@/components/dnd/EditorDndContext';
import { EditorRow, EditorRowList, type EditorRowAction } from '@/components/EditorRow';
import { SortableEditorRow } from '@/components/SortableList';
import { ListSearchToolbar, type ListAddSlot } from '@/components/ListToolbar';
import { useListSearch, type ListSearch } from '@/components/listToolbarHooks';
import PlaceholderText from '@/components/prompt/PlaceholderText';
import { matchesListSearch, type ListSearchNames } from '@/lib/listSearch';
import type { TargetAttribute } from '@/lib/surface/surfaceTargets';
import { labelPlaceholders } from '@/lib/placementLetters';
import { Hint } from '@/components/ui/typography';
import { TreeCollapseAllButton } from '@/components/CollapseAllButton';
import type { ListCollapse } from '@/components/treeCollapse';
import { TreeFit } from '@/components/TreeFit';

/** What a List Editor lists. */
export type ListNoun =
  | 'dictionaries' | 'effects' | 'entities' | 'entries' | 'items' | 'locations'
  | 'options' | 'placeholders' | 'scripts' | 'skills' | 'stats' | 'tools' | 'traits';

/** The note a search with no match shows. */
function noMatchText(t: TFunction<'game'>, noun: ListNoun, search: string): string {
  switch (noun) {
    case 'dictionaries': return t(($) => $.game.listEditor.noMatch.dictionaries, { search });
    case 'effects': return t(($) => $.game.listEditor.noMatch.effects, { search });
    case 'entities': return t(($) => $.game.listEditor.noMatch.entities, { search });
    case 'entries': return t(($) => $.game.listEditor.noMatch.entries, { search });
    case 'items': return t(($) => $.game.listEditor.noMatch.items, { search });
    case 'locations': return t(($) => $.game.listEditor.noMatch.locations, { search });
    case 'options': return t(($) => $.game.listEditor.noMatch.options, { search });
    case 'placeholders': return t(($) => $.game.listEditor.noMatch.placeholders, { search });
    case 'scripts': return t(($) => $.game.listEditor.noMatch.scripts, { search });
    case 'skills': return t(($) => $.game.listEditor.noMatch.skills, { search });
    case 'stats': return t(($) => $.game.listEditor.noMatch.stats, { search });
    case 'tools': return t(($) => $.game.listEditor.noMatch.tools, { search });
    case 'traits': return t(($) => $.game.listEditor.noMatch.traits, { search });
  }
}

/** One row of the flat search list. `name` is the label its row shows, and what the search matches. */
export type ListEditorRow = {
  id: string;
  name: string;
  icon?: ReactNode;
  labelClass?: string;
  /** A short note right of the label, such as an Effect's duration. */
  meta?: ReactNode;
  actions: EditorRowAction[];
  /** Draws a grip that drags the row, when the adapter takes `onReorder`. */
  sortable?: boolean;
};

/** What one list plugs into the List Editor. */
export type ListEditorAdapter = {
  /** The list drawn while no search is typed. A flat list omits it, and the shell draws every row. */
  tree?: ReactNode;
  /** Every row a search can find, read while a search is typed; a flat list draws them all without one. */
  rows: () => ListEditorRow[];
  /** Rows above the list under any search and when the list is empty; they never drag and never filter. */
  pinned?: Pick<ListEditorRow, 'id' | 'name' | 'icon'>[];
  /** The placeholders a row's chips resolve through, for matching and for its label. */
  names: ListSearchNames;
  /** What the no-match note names: `traits` reads "No traits match". */
  noun: ListNoun;
  /** The detail for the held selection, or for no selection. */
  detail: (id: string | null) => ReactNode;
  /** Frozen below the detail's scroll, for a held selection. */
  footer?: (id: string) => ReactNode;
  /** Whether the detail for a held selection fills the pane and scrolls inside itself. */
  fills?: (id: string) => boolean;
  /** Drops a sortable search row on another: the ids of the row dragged and the row under it. */
  onReorder?: (activeId: string, overId: string) => void;
  add: ListAddSlot;
  /** The search box's placeholder text. */
  placeholder: string;
  /** Whether the list holds `id`. A selection it doesn't hold is cleared. */
  holds: (id: string) => boolean;
  /** Shown in place of the tree while the list has nothing in it. */
  isEmpty: boolean;
  emptyHint: ReactNode;
  /** Runs after a selection the list doesn't hold is cleared. */
  onDropStale?: () => void;
  /** `tree` fills the slot and owns its clicks: no scroll, no click-to-deselect, and no search list in its place. */
  ownsSlot?: boolean;
  /** The tree's Collapse All button, right of the search. */
  collapse?: ListCollapse;
};

/** The List Editor's pieces, for a host that lays them out itself. */
export type ListEditorParts = {
  search: ListSearch;
  /** The search box and + control, with the host's classes on its row, its extras after the +, and `after` last. */
  toolbar: (className?: string, extras?: { children?: ReactNode; after?: ReactNode; target?: TargetAttribute }) => ReactNode;
  list: ReactNode;
  detail: ReactNode;
  footer: ReactNode;
  /** The tab's own actions, in the list card's footer. */
  listActions?: ReactNode;
  /** The held selection's detail fills the pane; the host gives it a flex column instead of a scroll. */
  fills: boolean;
  ownsSlot: boolean;
  showDetail: boolean;
  onBack: () => void;
};

/** The adapter's list side: what the toolbar and the list draw. */
export type ListSideAdapter = Omit<ListEditorAdapter, 'detail' | 'footer' | 'fills' | 'onDropStale'>;

/** What the list alone draws from, without what only its toolbar reads. */
export type ListRowsAdapter = Omit<ListSideAdapter, 'add' | 'placeholder'>;

/** The adapter's detail side: what the selected item's panel draws. */
export type DetailSideAdapter = Pick<ListEditorAdapter, 'detail' | 'footer' | 'fills' | 'holds'>;

type Selection = { selectedId: string | null; onSelect: (id: string | null) => void };

const heldSelection = (holds: (id: string) => boolean, selectedId: string | null) =>
  (selectedId && holds(selectedId) ? selectedId : null);

/** What a list's toolbar reads of its adapter. */
export type ListToolbarAdapter = Pick<ListEditorAdapter, 'add' | 'placeholder' | 'collapse' | 'isEmpty' | 'ownsSlot'>;

/** The search box, the + control and Collapse All. It reads no row and no tree, so a tab's toolbar runs no list. */
export function listEditorToolbar(
  { add, placeholder, collapse, isEmpty, ownsSlot }: ListToolbarAdapter,
  { search }: { search: ListSearch },
): ListEditorParts['toolbar'] {
  // A typed search draws the flat list, except over a list that owns its slot.
  const searching = !!search.typed && !ownsSlot;
  const collapseAll = collapse && <TreeCollapseAllButton collapse={collapse} shown={!searching && !isEmpty} />;
  const toolbar: ListEditorParts['toolbar'] = (className, extras) => (
    <ListSearchToolbar
      className={className}
      search={search}
      placeholder={placeholder}
      add={add}
      after={collapseAll ? <>{collapseAll}{extras?.after}</> : extras?.after}
      target={extras?.target}
    >
      {extras?.children}
    </ListSearchToolbar>
  );
  return toolbar;
}

/** The toolbar and the list. */
export function useListEditorList(
  adapter: ListSideAdapter, options: Selection & { search: ListSearch },
): Pick<ListEditorParts, 'toolbar' | 'list' | 'ownsSlot'> {
  return { toolbar: listEditorToolbar(adapter, options), ...useListEditorRows(adapter, options) };
}

/** The list alone: the switch between the tree and the flat search list. */
export function useListEditorRows(
  adapter: ListRowsAdapter,
  { selectedId, onSelect, search }: Selection & { search: ListSearch },
): Pick<ListEditorParts, 'list' | 'ownsSlot'> {
  const { t } = useTranslation('game');
  const { names } = adapter;
  const heldId = heldSelection(adapter.holds, selectedId);
  const ownsSlot = !!adapter.ownsSlot;
  const matches = search.typed && !ownsSlot ? adapter.rows().filter((row) => matchesListSearch(row.name, search.term, names)) : null;

  const { onReorder } = adapter;
  const rowProps = (row: Pick<ListEditorRow, 'id' | 'name' | 'icon' | 'labelClass' | 'meta'> & { actions?: ListEditorRow['actions'] }) => ({
    selected: selectedId === row.id,
    onSelect: () => onSelect(row.id),
    selectionLabel: t(($) => $.game.listEditor.selectRow, { name: labelPlaceholders(row.name, names.placeholders) }),
    icon: row.icon,
    label: <PlaceholderText text={row.name} placeholders={names.placeholders} />,
    labelClass: row.labelClass,
    meta: row.meta,
    actions: row.actions ?? [],
  });
  const searchList = (rows: ListEditorRow[]) => {
    if (!rows.length) return <Hint className="p-2">{noMatchText(t, adapter.noun, search.typed)}</Hint>;
    const drawn = rows.map((row) => {
      const props = rowProps(row);
      return onReorder && row.sortable
        ? <SortableEditorRow key={row.id} id={row.id} {...props} />
        : <EditorRow key={row.id} grip={false} {...props} />;
    });
    if (!onReorder) return <EditorRowList>{drawn}</EditorRowList>;
    const onDragEnd = ({ active, over }: DragEndEvent) => {
      if (over && active.id !== over.id) onReorder(String(active.id), String(over.id));
    };
    return (
      <EditorDndContext onDragEnd={onDragEnd}>
        <StableSortableContext items={rows.filter((row) => row.sortable)} strategy={verticalListSortingStrategy}>
          <EditorRowList>{drawn}</EditorRowList>
        </StableSortableContext>
      </EditorDndContext>
    );
  };

  const withPinned = (list: ReactNode) => (adapter.pinned?.length ? (
    <>
      <EditorRowList className="mb-1 border-b pb-1">
        {adapter.pinned.map((row) => <EditorRow key={row.id} grip={false} {...rowProps(row)} />)}
      </EditorRowList>
      {list}
    </>
  ) : list);

  const { collapse } = adapter;
  const tree = collapse?.rows && adapter.tree ? <TreeFit collapse={collapse} selectedId={heldId}>{adapter.tree}</TreeFit> : adapter.tree;

  return {
    list: ownsSlot ? adapter.tree : withPinned(matches ? searchList(matches) : adapter.isEmpty ? adapter.emptyHint : tree ?? searchList(adapter.rows())),
    ownsSlot,
  };
}

/** The selected item's panel and footer. */
export function listEditorDetail(
  adapter: DetailSideAdapter, selectedId: string | null,
): Pick<ListEditorParts, 'detail' | 'footer' | 'fills' | 'showDetail'> {
  const heldId = heldSelection(adapter.holds, selectedId);
  return {
    detail: adapter.detail(heldId),
    footer: heldId !== null ? adapter.footer?.(heldId) : undefined,
    fills: heldId !== null && !!adapter.fills?.(heldId),
    showDetail: heldId !== null,
  };
}

/**
 * The List Editor's state and parts. The caller holds the selection; this clears one the list doesn't hold, on
 * mount included, for a host that keys the editor. A host that shares one search box passes its own `search`.
 */
export function useListEditor(
  adapter: ListEditorAdapter,
  { selectedId, onSelect, search: hostSearch, clearsStale = true }: Selection & {
    search?: ListSearch;
    clearsStale?: boolean;
  },
): ListEditorParts {
  const ownSearch = useListSearch();
  const search = hostSearch ?? ownSearch;
  const { onDropStale } = adapter;

  const stale = clearsStale && !!selectedId && !adapter.holds(selectedId);
  useEffect(() => {
    if (!stale) return;
    onSelect(null);
    onDropStale?.();
  }, [stale, onSelect, onDropStale]);

  return {
    search,
    ...useListEditorList(adapter, { selectedId, onSelect, search }),
    ...listEditorDetail(adapter, selectedId),
    onBack: () => onSelect(null),
  };
}
