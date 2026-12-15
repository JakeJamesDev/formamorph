/** How a dictionary entry reads on its page. */
import { DICTIONARY_PANEL_TABS, type DictionaryPanelTab } from '@/views/dictionaryPanelTabs';
import type { DictionaryEntry } from '@/types';
import { block, fact, flag, text, word, type FieldTable } from './fieldTable';
import { field } from './pageText';
import { skip } from './skips';

const EXPORT_ONLY = skip('Kept for export only');

const switchWord = (on: boolean | undefined): string => (on ? 'on' : 'off');

/** A switch, stated both ways: "why does it not fire" needs to tell off from not listed. */
const onOff = (tab: DictionaryPanelTab, label: string, on: (entry: DictionaryEntry) => boolean | undefined) =>
  fact<DictionaryEntry, DictionaryPanelTab>(tab, label, (entry) => switchWord(on(entry)));

/** A switch that changes nothing with no secondary keywords, so it prints only with them. */
const secondarySwitch = (label: string, on: (entry: DictionaryEntry) => boolean | undefined) =>
  fact<DictionaryEntry, DictionaryPanelTab>('matching', label, (entry) => (entry.secondaryKeys?.length ? switchWord(on(entry)) : undefined));

export const ENTRY_FIELDS: FieldTable<DictionaryEntry, DictionaryPanelTab> = {
  tabs: DICTIONARY_PANEL_TABS,
  noFacts: {},
  fields: {
    id: skip('An id'),
    name: 'title',
    enabled: flag('details', 'Off', (entry) => entry.enabled === false),
    key: block('details', (entry) => field('Trigger Keywords', entry.key.join(', '))),
    value: text('details', 'Value', (entry) => entry.value),
    matchWholeWords: onOff('details', 'Whole Words', (entry) => entry.matchWholeWords),
    caseSensitive: onOff('details', 'Case-Sensitive', (entry) => entry.caseSensitive),
    constant: onOff('matching', 'Always Inject', (entry) => entry.constant),
    useRegex: onOff('matching', 'Regex', (entry) => entry.useRegex),
    recursive: onOff('matching', 'Recursive', (entry) => entry.recursive),
    scanDepth: fact('matching', 'Scan Depth', (entry) => entry.scanDepth ?? 'All history'),
    // The editor has no control for it: it is the zone the entry sits in, in the tree.
    position: fact('matching', 'Position', (entry) => (entry.position === 'before' ? 'Background' : 'Foreground')),
    secondaryKeys: block('matching', (entry) => field('Secondary Keywords', entry.secondaryKeys?.join(', '))),
    secondaryAll: secondarySwitch('Require All', (entry) => entry.secondaryAll),
    secondaryExclude: secondarySwitch('Exclude', (entry) => entry.secondaryExclude),
    priority: EXPORT_ONLY,
    tokenBudget: EXPORT_ONLY,
    extensions: EXPORT_ONLY,
  },
  also: [word('details', (entry, page) => (page.shows('bookEnabled') && page.world.dictionaries.find((book) => book.entries.includes(entry))?.enabled === false ? 'Book off' : undefined))],
};
