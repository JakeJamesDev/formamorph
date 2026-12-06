import { describe, expect, it } from 'vitest';
import { accentText } from '../../electron/generatedLanguage.cjs';
import { i18n } from '@/i18n/instance';
import { TEST_LANGUAGE } from '@/test/testLanguage';
import { usedByText, type UsedBy } from './usedByText';

/** Every combination a caller can make, with its English before the move to whole sentences. */
const CASES: [string, UsedBy, string][] = [
  ['one link', { kind: 'links', links: 1 }, 'This also deletes its link.'],
  ['several links', { kind: 'links', links: 3 }, 'This also deletes its 3 links.'],
  ['a stat\'s link and backed Currency', { kind: 'links', links: 1, nameOnly: ['Gold'] }, 'This also deletes its link and makes Gold Name Only.'],
  ['a stat\'s links and backed Currencies', { kind: 'links', links: 2, nameOnly: ['Gold', 'Silver'] },
    'This also deletes its 2 links and makes Gold and Silver Name Only.'],
  ['a stat with no link that backs a Currency', { kind: 'links', links: 0, nameOnly: ['Gold'] }, 'This also makes Gold Name Only.'],
  ['backed Currencies', { kind: 'nameOnly', names: ['Gold', 'Silver'] }, 'This also makes Gold and Silver Name Only.'],
  ['an item row', { kind: 'itemRow', names: ['Crowns'] }, 'This also removes its item row from Crowns.'],
  ['one Body entry', { kind: 'slot', entries: 1, items: 0 }, 'This also deletes its Body entry.'],
  ['several Body entries', { kind: 'slot', entries: 2, items: 0 }, 'This also deletes its 2 Body entries.'],
  ['one item in the slot', { kind: 'slot', entries: 0, items: 1 }, 'This also clears the slot on 1 item.'],
  ['items in the slot', { kind: 'slot', entries: 0, items: 3 }, 'This also clears the slot on 3 items.'],
  ['a Body entry and an item', { kind: 'slot', entries: 1, items: 1 }, 'This also deletes its Body entry and clears the slot on 1 item.'],
  ['Body entries and items', { kind: 'slot', entries: 2, items: 3 }, 'This also deletes its 2 Body entries and clears the slot on 3 items.'],
  ['one pick', { kind: 'body', picks: 1, rows: 0 }, 'This also resets 1 pick to Default.'],
  ['picks', { kind: 'body', picks: 2, rows: 0 }, 'This also resets 2 picks to Default.'],
  ['one Body row', { kind: 'body', picks: 0, rows: 1 }, 'This also clears 1 Body row.'],
  ['Body rows', { kind: 'body', picks: 0, rows: 4 }, 'This also clears 4 Body rows.'],
  ['a pick and a Body row', { kind: 'body', picks: 1, rows: 1 }, 'This also resets 1 pick to Default and clears 1 Body row.'],
  ['picks and Body rows', { kind: 'body', picks: 2, rows: 3 }, 'This also resets 2 picks to Default and clears 3 Body rows.'],
  ['one priced item', { kind: 'currency', items: 1 }, 'This also clears the Currency on 1 item.'],
  ['priced items', { kind: 'currency', items: 2 }, 'This also clears the Currency on 2 items.'],
];

describe('usedByText', () => {
  it.each(CASES)('reads %s as before', (_name, used, english) => {
    expect(usedByText(used)).toBe(english);
  });

  it('names an unnamed Currency, and joins three names with the serial comma (the planned list format)', () => {
    expect(usedByText({ kind: 'nameOnly', names: ['Gold', '', 'Copper'] })).toBe('This also makes Gold, a Currency, and Copper Name Only.');
  });

  it('returns null at zero uses, so no confirm opens', () => {
    const none: UsedBy[] = [
      { kind: 'links', links: 0 }, { kind: 'links', links: 0, nameOnly: [] }, { kind: 'nameOnly', names: [] }, { kind: 'itemRow', names: [] },
      { kind: 'slot', entries: 0, items: 0 }, { kind: 'body', picks: 0, rows: 0 }, { kind: 'currency', items: 0 },
    ];
    for (const used of none) expect(usedByText(used)).toBeNull();
  });

  it.each(CASES)('reads %s as one whole sentence in the UI Language', async (_name, used, english) => {
    await i18n.changeLanguage(TEST_LANGUAGE);
    const shown = usedByText(used)!;
    // The generated language accents the catalog's letters; the name list is a value and stays as written.
    const names = 'names' in used ? used.names : 'nameOnly' in used ? used.nameOnly ?? [] : [];
    const words = english.replace(names.join(' and '), '').split(/[^A-Za-z]+/).filter(Boolean);
    for (const word of words) expect(shown).toContain(accentText(word));
  });
});
