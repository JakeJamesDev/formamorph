import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { TreeCollapse } from '@/components/treeCollapse';
import { dictionaryParentIds, dictionaryTreeRows } from '@/lib/dictionaryTree';
import { useEditorMode } from '@/lib/editorMode';
import { BookPlus } from 'lucide-react';
import type { DetailSideAdapter, ListEditorAdapter, ListSideAdapter, ListToolbarAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { useDerivedWorld } from '@/contexts/authoredWorldStore';
import { randomUUID } from '@/lib/uuid';
import type { Dictionary, FocusFieldHint } from '@/types';
import type { DictionaryBookPanelTab } from '@/views/dictionaryBookPanelTabs';
import type { DictionaryPanelTab } from '@/views/dictionaryPanelTabs';
import { focusFieldForItem } from '@/views/findFocus';
import DictionaryBookManager from './DictionaryBookManager';
import DictionaryManager from './DictionaryManager';
import DictionaryTree from './DictionaryTree';
import { LibraryAddRows, type LibraryAddRoutes } from './LibraryAddRows';
import { dictionarySearchRows, useDictionaryActions, useDictionaryCollapse } from './useDictionaryActions';

type DictionarySelection = { selectedId: string | null; onSelect: (id: string | null) => void };

export type DictionaryListOptions = DictionarySelection & {
  /** The tree's collapsed books and zones, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  /** The + menu's library and file routes; the caller owns the picker and the import. */
  library: LibraryAddRoutes;
  /** Library ids linked this session and not yet saved, for the row markers. */
  pendingLinks: readonly string[];
};

export type DictionaryDetailOptions = {
  bookTab: DictionaryBookPanelTab;
  onBookTabChange: (tab: DictionaryBookPanelTab) => void;
  bookPlaceholderId: string | null;
  onBookPlaceholderIdChange: (id: string | null) => void;
  onOpenWorldPlaceholder: (id: string) => void;
  entryTab: DictionaryPanelTab;
  onEntryTabChange: (tab: DictionaryPanelTab) => void;
  focusField: FocusFieldHint | null;
};

/** A book's id names the book; an entry's names the entry under its book. */
export const lookupDictionaryItem = (dictionaries: readonly Dictionary[], id: string | null) => {
  const book = dictionaries.find((b) => b.id === id);
  if (book) return { book };
  const entryBook = dictionaries.find((b) => b.entries.some((e) => e.id === id));
  return { entry: entryBook?.entries.find((e) => e.id === id), entryBook };
};

export const holdsDictionaryItem = (dictionaries: readonly Dictionary[], id: string) => {
  const { book, entry } = lookupDictionaryItem(dictionaries, id);
  return !!(book ?? entry);
};

// The + adds a whole book; entries are added per book.
function useDictionaryAdd(onSelect: (id: string | null) => void, library: LibraryAddRoutes): ListSideAdapter['add'] {
  const { t } = useTranslation('editor');
  const { addDictionary } = useDictionaryStore();
  const addBook = (typed: string) => {
    const id = randomUUID();
    addDictionary({ id, name: typed || i18n.t(($) => $.editor.useWorldDictionaryAdapter.newDictionaryName), enabled: true, entries: [] });
    onSelect(id);
  };
  return {
    label: t(($) => $.editor.useWorldDictionaryAdapter.addMenu),
    menu: (
      <>
        <ListMenuRow icon={<BookPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldDictionaryAdapter.addDictionary)} onAdd={addBook} />
        <LibraryAddRows noun="Dictionary" routes={library} />
      </>
    ),
  };
}

// Zones and plain books fold apart, so each mode keeps its own fit.
const bookCollapse = (advanced: boolean, parents: string[], state: TreeCollapse) =>
  // eslint-disable-next-line i18next/no-literal-string -- view keys, never shown
  ({ noun: 'entries' as const, parents, view: advanced ? 'zones' : 'books', state });

/** What the Dictionary toolbar reads: it draws no row. */
export function useWorldDictionaryToolbar({ onSelect, collapse, library }: Omit<DictionaryListOptions, 'selectedId' | 'pendingLinks'>): ListToolbarAdapter {
  const { t } = useTranslation('editor');
  const { dictionaries } = useDictionaryStore();
  const { advanced } = useEditorMode();
  const parents = useMemo(() => dictionaryParentIds(dictionaries), [dictionaries]);
  return {
    collapse: bookCollapse(advanced, parents, collapse),
    add: useDictionaryAdd(onSelect, library),
    placeholder: t(($) => $.editor.useWorldDictionaryAdapter.filter),
    isEmpty: false,
  };
}

/** The Dictionary tab's list: the book tree and a flat search over books and entries. `dialog` confirms a book delete. */
export function useWorldDictionaryList({ selectedId, onSelect, collapse: collapseState, library, pendingLinks }: DictionaryListOptions):
{ adapter: ListSideAdapter; dialog: ReactNode } {
  const { t } = useTranslation('editor');
  const placeholders = useDerivedWorld('allPlaceholders');
  const placementLetters = useDerivedWorld('placementLetters');
  const placeholderOwners = useDerivedWorld('placeholderOwners');
  const { dictionaries } = useDictionaryStore();
  const collapse = useDictionaryCollapse(collapseState);
  const parents = useMemo(() => dictionaryParentIds(dictionaries), [dictionaries]);
  // Simple mode draws no zone headings, so entries sit right under their book.
  const { advanced } = useEditorMode();
  const treeRows = useMemo(() => dictionaryTreeRows(dictionaries, advanced), [dictionaries, advanced]);
  const actions = useDictionaryActions({ selectedId, onSelect, collapse });

  const adapter: ListSideAdapter = {
    tree: <DictionaryTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} pendingLinks={pendingLinks} />,
    collapse: { ...bookCollapse(advanced, parents, collapseState), rows: treeRows },
    rows: () => dictionarySearchRows(dictionaries, actions, true),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'dictionaries',
    add: useDictionaryAdd(onSelect, library),
    placeholder: t(($) => $.editor.useWorldDictionaryAdapter.filter),
    holds: (id) => holdsDictionaryItem(dictionaries, id),
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
  return { adapter, dialog: actions.dialog };
}

/** The Dictionary tab's detail: the book or entry panel. The panels' tabs and the book's placeholder row are held by the caller. */
export function useWorldDictionaryDetail({
  bookTab, onBookTabChange, bookPlaceholderId, onBookPlaceholderIdChange, onOpenWorldPlaceholder, entryTab, onEntryTabChange, focusField,
}: DictionaryDetailOptions): DetailSideAdapter {
  const placeholders = useDerivedWorld('allPlaceholders');
  const { dictionaries } = useDictionaryStore();

  const detail = (id: string | null) => {
    const { book, entry, entryBook } = lookupDictionaryItem(dictionaries, id);
    if (book) {
      return (
        <DictionaryBookManager
          key={book.id}
          book={book}
          tab={bookTab}
          onTabChange={onBookTabChange}
          placeholderId={bookPlaceholderId}
          onPlaceholderIdChange={onBookPlaceholderIdChange}
          onOpenWorldPlaceholder={onOpenWorldPlaceholder}
          focusField={focusFieldForItem(focusField, book.id)}
        />
      );
    }
    return entry && (
      <DictionaryManager
        surfaceTabs="worldEditorEntry"
        key={entry.id}
        entry={entry}
        placeholders={placeholders}
        ownerId={entryBook?.id}
        tab={entryTab}
        onTabChange={onEntryTabChange}
        focusField={focusFieldForItem(focusField, entry.id)}
      />
    );
  };

  return {
    detail,
    // Both panels keep their tab strip above a body that scrolls itself.
    fills: () => true,
    holds: (id) => holdsDictionaryItem(dictionaries, id),
  };
}

/**
 * The Dictionary tab as one List Editor adapter. `dialog` is the search rows' book delete confirmation;
 * the caller renders it. `book` is the open book, or the book of the open entry.
 */
export function useWorldDictionaryAdapter(options: DictionaryListOptions & DictionaryDetailOptions):
{ adapter: ListEditorAdapter; dialog: ReactNode; book: Dictionary | undefined } {
  const { dictionaries } = useDictionaryStore();
  const { adapter, dialog } = useWorldDictionaryList(options);
  const detail = useWorldDictionaryDetail(options);
  const open = lookupDictionaryItem(dictionaries, options.selectedId);
  return { adapter: { ...adapter, ...detail }, dialog, book: open.book ?? open.entryBook };
}
