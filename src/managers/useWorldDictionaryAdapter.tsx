import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n/instance';
import type { TreeCollapse } from '@/components/treeCollapse';
import { dictionaryParentIds, dictionaryTreeRows } from '@/lib/dictionaryTree';
import { useEditorMode } from '@/lib/editorMode';
import { BookPlus } from 'lucide-react';
import type { ListEditorAdapter } from '@/components/listEditorHooks';
import { ListMenuRow } from '@/components/ListToolbar';
import { useDictionaryStore } from '@/contexts/DictionaryStoreContext';
import { useGameData } from '@/contexts/GameDataContext';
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

/**
 * The World Editor's Dictionary tab as a List Editor adapter: the book tree, a flat search over books and
 * entries, and the book or entry panel. The panels' tabs and the book's placeholder row are held by the host.
 * The tree's folds live here, so a search keeps them. `dialog` is the search rows' book delete confirmation;
 * the host renders it. `book` is the open book, or the book of the open entry.
 */
export function useWorldDictionaryAdapter({
  selectedId, onSelect, collapse: collapseState, bookTab, onBookTabChange, bookPlaceholderId, onBookPlaceholderIdChange,
  onOpenWorldPlaceholder, entryTab, onEntryTabChange, focusField, library, pendingLinks,
}: {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** The tree's collapsed books and zones, held by the World Editor for the visit. */
  collapse: TreeCollapse;
  bookTab: DictionaryBookPanelTab;
  onBookTabChange: (tab: DictionaryBookPanelTab) => void;
  bookPlaceholderId: string | null;
  onBookPlaceholderIdChange: (id: string | null) => void;
  onOpenWorldPlaceholder: (id: string) => void;
  entryTab: DictionaryPanelTab;
  onEntryTabChange: (tab: DictionaryPanelTab) => void;
  focusField: FocusFieldHint | null;
  /** The + menu's library and file routes; the host owns the picker and the import. */
  library: LibraryAddRoutes;
  /** Library ids linked this session and not yet saved, for the row markers. */
  pendingLinks: readonly string[];
}): { adapter: ListEditorAdapter; dialog: ReactNode; book: Dictionary | undefined } {
  const { t } = useTranslation('editor');
  const { placeholders, placementLetters, placeholderOwners } = useGameData();
  const { dictionaries, addDictionary } = useDictionaryStore();
  const collapse = useDictionaryCollapse(collapseState);
  const parents = useMemo(() => dictionaryParentIds(dictionaries), [dictionaries]);
  // Simple mode draws no zone headings, so entries sit right under their book.
  const { advanced } = useEditorMode();
  const treeRows = useMemo(() => dictionaryTreeRows(dictionaries, advanced), [dictionaries, advanced]);
  const actions = useDictionaryActions({ selectedId, onSelect, collapse });

  // A book's id opens its panel; an entry's opens the entry panel under its book.
  const lookup = (id: string | null) => {
    const book = dictionaries.find((b) => b.id === id);
    if (book) return { book };
    const entryBook = dictionaries.find((b) => b.entries.some((e) => e.id === id));
    return { entry: entryBook?.entries.find((e) => e.id === id), entryBook };
  };

  const detail = (id: string | null) => {
    const { book, entry, entryBook } = lookup(id);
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

  // The + adds a whole book; entries are added per book.
  const addBook = (typed: string) => {
    const id = randomUUID();
    addDictionary({ id, name: typed || i18n.t(($) => $.editor.useWorldDictionaryAdapter.newDictionaryName), enabled: true, entries: [] });
    onSelect(id);
  };

  const adapter: ListEditorAdapter = {
    tree: <DictionaryTree selectedId={selectedId} onSelect={onSelect} collapse={collapse} pendingLinks={pendingLinks} />,
    // eslint-disable-next-line i18next/no-literal-string -- view keys, never shown
    collapse: { noun: 'entries', parents, rows: treeRows, view: advanced ? 'zones' : 'books', state: collapseState },
    rows: () => dictionarySearchRows(dictionaries, actions, true),
    names: { placeholders, letters: placementLetters, owners: placeholderOwners },
    noun: 'dictionaries',
    detail,
    // Both panels keep their tab strip above a body that scrolls itself.
    fills: () => true,
    add: {
      label: t(($) => $.editor.useWorldDictionaryAdapter.addMenu),
      menu: (
        <>
          <ListMenuRow icon={<BookPlus className="h-4 w-4" />} label={t(($) => $.editor.useWorldDictionaryAdapter.addDictionary)} onAdd={addBook} />
          <LibraryAddRows noun="Dictionary" routes={library} />
        </>
      ),
    },
    placeholder: t(($) => $.editor.useWorldDictionaryAdapter.filter),
    holds: (id) => { const { book, entry } = lookup(id); return !!(book ?? entry); },
    // The tree draws its own empty hint.
    isEmpty: false,
    emptyHint: null,
  };
  const open = lookup(selectedId);
  return { adapter, dialog: actions.dialog, book: open.book ?? open.entryBook };
}
