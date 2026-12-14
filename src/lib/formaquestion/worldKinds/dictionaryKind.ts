import { DICTIONARY_PANEL_TABS } from '@/views/dictionaryPanelTabs';
import type { Dictionary, DictionaryEntry } from '@/types';
import { entryName, facts, field, lines } from './pageText';
import type { FocusPlaces, WorldKind } from './worldKind';

const entryBody = (entry: DictionaryEntry, book: Dictionary): string => lines(
  facts(`Entry in ${book.name}`, entry.enabled === false && 'Off', book.enabled === false && 'Book off', entry.constant && 'Always Inject'),
  entry.key.length > 0 && field('Trigger Keywords', entry.key.join(', ')),
  entry.secondaryKeys?.length ? field('Secondary Keywords', entry.secondaryKeys.join(', ')) : undefined,
  field('Value', entry.value),
);

/** One entry of a dictionary book. */
export const dictionaryKind: WorldKind<FocusPlaces> = {
  name: 'Dictionary Entry',
  tabs: DICTIONARY_PANEL_TABS,
  focus: { noun: 'dictionary entry', ledgers: ['worldEditorEntry'], tabs: {} },
  pages: (page) => page.world.dictionaries.flatMap((book) => book.entries.map((entry) =>
    page.page('dictionary', { id: entry.id, name: entryName(entry), trail: [book.name], body: entryBody(entry, book) }))),
  open: (id, editor) => editor.select('dictionary', id),
};
