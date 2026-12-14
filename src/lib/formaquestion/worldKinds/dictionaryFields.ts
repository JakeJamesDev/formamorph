/** How a dictionary entry reads on its page. */
import { DICTIONARY_PANEL_TABS, type DictionaryPanelTab } from '@/views/dictionaryPanelTabs';
import type { DictionaryEntry } from '@/types';
import { block, flag, text, word, type FieldTable } from './fieldTable';
import { field } from './pageText';
import { skip, temporarySkip } from './skips';

const MATCHING = temporarySkip('08', 'The matching settings');
const EXPORT_ONLY = skip('Kept for export only');

export const ENTRY_FIELDS: FieldTable<DictionaryEntry, DictionaryPanelTab> = {
  tabs: DICTIONARY_PANEL_TABS,
  noFacts: {},
  fields: {
    id: skip('An id'),
    name: 'title',
    enabled: flag('details', 'Off', (entry) => entry.enabled === false),
    key: block('details', (entry) => field('Trigger Keywords', entry.key.join(', '))),
    value: text('details', 'Value', (entry) => entry.value),
    constant: flag('matching', 'Always Inject', (entry) => entry.constant),
    secondaryKeys: block('matching', (entry) => field('Secondary Keywords', entry.secondaryKeys?.join(', '))),
    secondaryAll: MATCHING,
    secondaryExclude: MATCHING,
    useRegex: MATCHING,
    matchWholeWords: MATCHING,
    caseSensitive: MATCHING,
    recursive: MATCHING,
    position: MATCHING,
    scanDepth: MATCHING,
    priority: EXPORT_ONLY,
    tokenBudget: EXPORT_ONLY,
    extensions: EXPORT_ONLY,
  },
  also: [word('details', (entry, { world }) => (world.dictionaries.find((book) => book.entries.includes(entry))?.enabled === false ? 'Book off' : undefined))],
};
