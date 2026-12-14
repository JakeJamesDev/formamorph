import { DICTIONARY_BOOK_PANEL_TABS } from '@/views/dictionaryBookPanelTabs';
import { BOOK_FIELDS } from './bookFields';
import { tabbedFacts } from './fieldTable';
import type { FocusPlaces, WorldKind } from './worldKind';

const NAME = 'Dictionary';

/** One dictionary. */
export const bookKind: WorldKind<FocusPlaces> = {
  name: NAME,
  tabs: DICTIONARY_BOOK_PANEL_TABS,
  focus: { noun: 'dictionary', ledgers: ['worldEditorBook'], tabs: {} },
  pages: (page) => page.world.dictionaries.map((book) =>
    page.page('book', { id: book.id, name: book.name || NAME, kindLine: NAME, body: tabbedFacts(BOOK_FIELDS, book, page) })),
  open: (id, editor) => editor.select('dictionary', id),
};
