import { DICTIONARY_PANEL_TABS } from '@/views/dictionaryPanelTabs';
import { ENTRY_FIELDS } from './dictionaryFields';
import { tabbedFacts } from './fieldTable';
import { entryName } from './pageText';
import type { FocusPlaces, WorldKind } from './worldKind';

/** One entry of a dictionary book. */
export const dictionaryKind: WorldKind<FocusPlaces> = {
  name: 'Dictionary Entry',
  tabs: DICTIONARY_PANEL_TABS,
  focus: { noun: 'dictionary entry', ledgers: ['worldEditorEntry', 'dictionaryEditorEntry'], tabs: {} },
  pages: (page) => page.world.dictionaries.flatMap((book) => book.entries.map((entry) =>
    page.page('dictionary', { id: entry.id, name: entryName(entry), trail: [book.name], kindLine: `Entry in ${book.name}`, body: tabbedFacts(ENTRY_FIELDS, entry, page) }))),
  open: (id, editor) => editor.select('dictionary', id),
};
