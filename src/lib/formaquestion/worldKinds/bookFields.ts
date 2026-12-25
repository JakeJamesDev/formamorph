/** How a dictionary reads on its page. The code calls it a book; the player reads "Dictionary", the editor's word. */
import { DICTIONARY_BOOK_PANEL_TABS, type DictionaryBookPanelTab } from '@/views/dictionaryBookPanelTabs';
import type { Dictionary } from '@/types';
import { more, ownedPlaceholderLines } from '../ownedPlaceholders';
import { rows, text, word, type FieldTable } from './fieldTable';
import { bullets, entryName } from './pageText';
import { skip } from './skips';

/** The most entry names one dictionary's page lists. */
export const BOOK_ENTRY_CAP = 50;

const entryNames = ({ entries }: Dictionary): string => {
  const names = entries.slice(0, BOOK_ENTRY_CAP).map((entry) => `${entryName(entry)}${entry.enabled === false ? ' (off)' : ''}`);
  if (entries.length > names.length) names.push(more(entries.length - names.length, 'entry', 'entries'));
  const list = bullets(names);
  return list ? `**Entries:**\n${list}` : '**Entries:** None';
};

export const BOOK_FIELDS: FieldTable<Dictionary, DictionaryBookPanelTab> = {
  tabs: DICTIONARY_BOOK_PANEL_TABS,
  noFacts: {},
  fields: {
    id: skip('An id'),
    name: 'title',
    enabled: word('details', (book, page) => (page.shows('bookEnabled') && book.enabled === false ? 'Off' : undefined)),
    description: text('details', 'Description', (book) => book.description),
    entries: rows('details', entryNames),
    placeholders: rows('placeholders', (book, page) => ownedPlaceholderLines(book.placeholders, page)),
    tags: skip('Listing data: the World Editor has no field for it'),
    thumbnail: skip('Media'),
    sharedPlaceholders: skip('Carried outside a world only'),
    link: skip('A link marker'),
  },
};
