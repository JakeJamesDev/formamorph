// @vitest-environment jsdom
// The three foreign formats and the NovelAI PNG, through the dictionary import parser. Fixtures are
// hand-written from the fields SillyTavern's converters read.
import { describe, it, expect } from 'vitest';
import { parseDictionaryImport, readDictionaryImportRaw } from './dictionaryFile';
import { textPng } from '@/test/textPng';
import type { DictionaryEntry } from '@/types';

const byName = (entries: DictionaryEntry[], name: string) => entries.find((e) => e.name === name)!;

const agnai = {
  kind: 'memory',
  name: 'Harbor Memory',
  description: 'What the docks know.',
  entries: [
    { name: 'Tide', keywords: ['tide', 'ebb'], entry: 'The tide is low.', priority: 1, weight: 20, enabled: true },
    { name: 'Bell', keywords: ['bell'], entry: 'The bell is cracked.', priority: 2, weight: 10, enabled: false },
  ],
};

// `lorebookVersion` plus `entries`: the generic path would also take this book, and read no text.
const novel = {
  lorebookVersion: 5,
  entries: [
    { displayName: 'Café', keys: ['café'], text: 'The café opens at dusk — “late”.', enabled: true, contextConfig: { budgetPriority: 400 } },
    { displayName: '', keys: ['well'], text: 'The well is dry.', enabled: false, contextConfig: { budgetPriority: 100 } },
  ],
};

const risu = {
  type: 'risu',
  ver: 1,
  data: [
    { key: 'gate, door', secondkey: 'night, dark', comment: 'Gate', content: 'The gate sticks.', alwaysActive: false, selective: true, insertorder: 2, activationPercent: 40 },
    { key: '', secondkey: '', comment: 'Town', content: 'The town sleeps early.', alwaysActive: true, selective: false, insertorder: 1, activationPercent: 100 },
  ],
};

const noLoss = { droppedFields: [], unappliedSettings: [], outletEntries: [] };

describe('Agnai memory book', () => {
  it('keeps each entry name, keywords, content and disabled state, ordered by weight, not priority', () => {
    const { book, report } = parseDictionaryImport(structuredClone(agnai), 'file');

    expect(book).toMatchObject({ name: 'Harbor Memory', description: 'What the docks know.' });
    expect(book.entries.map((e) => [e.name, e.priority])).toEqual([['Bell', 10], ['Tide', 20]]);
    expect(byName(book.entries, 'Tide')).toMatchObject({ key: ['tide', 'ebb'], value: 'The tide is low.', position: 'before' });
    expect(byName(book.entries, 'Tide').enabled).toBeUndefined();
    expect(byName(book.entries, 'Bell').enabled).toBe(false);
    expect(report).toEqual(noLoss);
  });
});

describe('NovelAI lorebook', () => {
  it('keeps the entry text and disabled state, ordered by budget priority', () => {
    const { book, report } = parseDictionaryImport(structuredClone(novel), 'Street Lore');

    expect(book.name).toBe('Street Lore');
    expect(book.entries.map((e) => [e.name, e.value, e.priority])).toEqual([
      ['well', 'The well is dry.', 100],
      ['Café', 'The café opens at dusk — “late”.', 400],
    ]);
    expect(byName(book.entries, 'well').enabled).toBe(false);
    expect(byName(book.entries, 'Café').enabled).toBeUndefined();
    expect(report).toEqual(noLoss);
  });

  it('orders an entry with no context config first', () => {
    const { book } = parseDictionaryImport({ lorebookVersion: 5, entries: [{ keys: ['a'], text: 'x', enabled: true }] });
    expect(book.entries[0].priority).toBe(0);
  });
});

describe('RisuAI lorebook', () => {
  it('keeps always-active and secondary keywords, and reports a chance below 100', () => {
    const { book, report } = parseDictionaryImport(structuredClone(risu), 'Risu Lore');

    expect(book.name).toBe('Risu Lore');
    expect(book.entries.map((e) => e.name)).toEqual(['Town', 'Gate']);
    expect(byName(book.entries, 'Gate')).toMatchObject({ key: ['gate', 'door'], secondaryKeys: ['night', 'dark'], value: 'The gate sticks.' });
    expect(byName(book.entries, 'Gate').constant).toBeUndefined();
    expect(byName(book.entries, 'Town')).toMatchObject({ constant: true, value: 'The town sleeps early.' });
    expect(report).toEqual({ ...noLoss, unappliedSettings: ['probability'] });
  });

  it.each([[0, ['probability']], [100, []], [150, []], [undefined, []]])(
    'an activationPercent of %s reports %j', (activationPercent, unappliedSettings) => {
      const { report } = parseDictionaryImport({ type: 'risu', data: [{ key: 'a', content: 'x', activationPercent }] });
      expect(report.unappliedSettings).toEqual(unappliedSettings);
    },
  );
});

describe('detection order', () => {
  it.each([
    ['NovelAI before Agnai', { lorebookVersion: 5, kind: 'memory', entries: [{ keys: ['a'], text: 'novel', entry: 'agnai', enabled: true }] }, 'novel'],
    ['Agnai before RisuAI', { kind: 'memory', type: 'risu', entries: [{ keywords: ['a'], entry: 'agnai', enabled: true }], data: [{ key: 'a', content: 'risu' }] }, 'agnai'],
  ])('checks %s', (_label, raw, value) => {
    expect(parseDictionaryImport(raw).book.entries[0].value).toBe(value);
  });

  it('refuses a foreign book with no entries rather than reading it another way', () => {
    expect(() => parseDictionaryImport({ lorebookVersion: 5, entries: {} })).toThrow(/not a dictionary/);
  });
});

const base64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const pngFile = (keyword: string, text: string) => new File([textPng(keyword, text)], 'Street Lore.png', { type: 'image/png' });

// Ids are random per import, so the comparison drops them.
const withoutIds = ({ book, report }: ReturnType<typeof parseDictionaryImport>) => (
  { report, book: { ...book, id: '', entries: book.entries.map((e) => ({ ...e, id: '' })) } }
);

describe('NovelAI PNG', () => {
  it('imports the same book as its JSON form, non-ASCII text included', async () => {
    const raw = await readDictionaryImportRaw(pngFile('naidata', base64(JSON.stringify(novel))));

    expect(withoutIds(parseDictionaryImport(raw, 'Street Lore')))
      .toEqual(withoutIds(parseDictionaryImport(structuredClone(novel), 'Street Lore')));
  });

  it.each([
    ['no naidata chunk', pngFile('chara', base64(JSON.stringify(novel)))],
    ['damaged naidata', pngFile('naidata', 'not base64!')],
    ['a .PNG name over other bytes', new File(['{}'], 'Lore.PNG')],
  ])('refuses a PNG with %s, with a written cause', async (_label, file) => {
    await expect(readDictionaryImportRaw(file)).rejects.toThrow('This PNG has no readable NovelAI lorebook.');
  });
});
