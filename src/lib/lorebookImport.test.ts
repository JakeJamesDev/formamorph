import { describe, it, expect } from 'vitest';
import { importLorebook, type LorebookOptions } from './lorebookImport';
import { CHARACTER_NAME, PLAYER_NAME } from './builtinPlaceholders';
import type { DictionaryEntry } from '@/types';

const bookOf = (raw: unknown, options?: LorebookOptions) => importLorebook(raw, options)?.book ?? null;

// Grab a converted entry by its joined keywords, since ids are randomized.
const byKey = (entries: DictionaryEntry[], key: string) => entries.find((e) => e.key.join(', ') === key)!;

describe('importLorebook — Character Card V3 lorebook (array entries)', () => {
  it('maps core fields; a true `enabled`/false `constant` stay unset (defaults)', () => {
    const book = {
      name: 'Lore',
      entries: [{ keys: ['dragon', 'wyrm'], content: 'A big lizard.', enabled: true, insertion_order: 10, case_sensitive: true, constant: false, name: 'Dragon' }],
    };
    const d = bookOf(book);
    expect(d?.name).toBe('Lore');
    const e = d!.entries[0];
    expect(e).toMatchObject({ name: 'Dragon', key: ['dragon', 'wyrm'], value: 'A big lizard.', caseSensitive: true, priority: 10 });
    expect(e.enabled).toBeUndefined();
    expect(e.constant).toBeUndefined();
  });

  it('turns regex on only when every primary key is written as /pattern/flags, whatever use_regex says', () => {
    const all = bookOf({ entries: [{ keys: ['/drag.n/i', '/wyrm/i'], content: 'x', use_regex: false }] })!.entries[0];
    const mixed = bookOf({ entries: [{ keys: ['/drag.n/i', 'wyrm'], content: 'x', use_regex: true }] })!.entries[0];
    expect(all).toMatchObject({ useRegex: true, key: ['drag.n', 'wyrm'] });
    expect(all.caseSensitive).toBeUndefined();
    expect(mixed.useRegex).toBeUndefined();
    expect(mixed.key).toEqual(['/drag.n/i', 'wyrm']);
  });

  it('keeps secondary keys under regex: /pattern/ ones as patterns, plain ones escaped', () => {
    const e = bookOf({ entries: [{ keys: ['/a\\/b/i'], content: 'x', secondary_keys: ['/re+d/i', 'a.b'] }] })!.entries[0];
    expect(e).toMatchObject({ useRegex: true, key: ['a/b'], secondaryKeys: ['re+d', 'a\\.b'] });
  });

  it('takes case from the regex flags: insensitive only when every regex key has i', () => {
    const mixed = bookOf({ entries: [{ keys: ['/a/i', '/b/'], content: 'x', case_sensitive: false }] })!.entries[0];
    const allI = bookOf({ entries: [{ keys: ['/a/i'], content: 'x', extensions: { case_sensitive: true } }] })!.entries[0];
    expect(mixed.caseSensitive).toBe(true);
    expect(allI.caseSensitive).toBeUndefined();
  });

  it('reports regex flags other than i once, and none for i, g or y', () => {
    const report = (keys: string[]) => importLorebook({ entries: [{ keys, content: 'x' }] })!.report.unappliedSettings;
    expect(report(['/a/gim', '/b/s'])).toEqual(['regex flags']);
    expect(report(['/a/giy'])).toEqual([]);
  });

  it('keeps a /pattern/ secondary key as written when the primaries are plain', () => {
    const e = bookOf({ entries: [{ keys: ['a'], content: 'x', secondary_keys: ['/b/i'] }] })!.entries[0];
    expect(e.useRegex).toBeUndefined();
    expect(e.secondaryKeys).toEqual(['/b/i']);
  });

  it('keeps secondary keys only when `selective` is not false', () => {
    const on = bookOf({ entries: [{ keys: ['a'], content: 'x', secondary_keys: ['b'], selective: true }] });
    const off = bookOf({ entries: [{ keys: ['a'], content: 'x', secondary_keys: ['b'], selective: false }] });
    const omitted = bookOf({ entries: [{ keys: ['a'], content: 'x', secondary_keys: ['b'] }] });
    expect(on!.entries[0].secondaryKeys).toEqual(['b']);
    expect(off!.entries[0].secondaryKeys).toBeUndefined();
    expect(omitted!.entries[0].secondaryKeys).toEqual(['b']);
  });

  it('derives recursive from book `recursive_scanning`, honoring ST excludeRecursion', () => {
    const on = bookOf({ recursive_scanning: true, entries: [{ keys: ['a'], content: 'x' }] });
    const off = bookOf({ entries: [{ keys: ['a'], content: 'x' }] });
    const excluded = bookOf({ recursive_scanning: true, entries: [{ keys: ['a'], content: 'x', excludeRecursion: true }] });
    expect(on!.entries[0].recursive).toBe(true);
    expect(off!.entries[0].recursive).toBeUndefined();
    expect(excluded!.entries[0].recursive).toBeUndefined();
  });

  it('takes entry scan_depth over the book default', () => {
    const d = bookOf({ scan_depth: 5, entries: [{ keys: ['a'], content: 'x' }, { keys: ['b'], content: 'y', scan_depth: 2 }] });
    expect(byKey(d!.entries, 'a').scanDepth).toBe(5);
    expect(byKey(d!.entries, 'b').scanDepth).toBe(2);
  });

  it('maps before_char/after_char to before/after', () => {
    const d = bookOf({ entries: [{ keys: ['a'], content: 'x', position: 'before_char' }, { keys: ['b'], content: 'y', position: 'after_char' }] });
    expect(byKey(d!.entries, 'a').position).toBe('before');
    expect(byKey(d!.entries, 'b').position).toBe('after');
  });

  it('sorts entries by insertion_order', () => {
    const d = bookOf({ entries: [{ keys: ['a'], content: 'x', insertion_order: 20 }, { keys: ['b'], content: 'y', insertion_order: 5 }] });
    expect(d!.entries.map((e) => e.key)).toEqual([['b'], ['a']]);
  });

  it('stores every user macro spelling in lore as the Persona Name chip', () => {
    const d = bookOf({ entries: [{ keys: ['oath'], content: 'Sworn to {{ User }} and {{USER}}.' }] });
    expect(d!.entries[0].value).toBe(`Sworn to ${PLAYER_NAME.token} and ${PLAYER_NAME.token}.`);
  });

  it('stores every char macro spelling in a standalone book as its one canonical form', () => {
    const d = bookOf({ entries: [{ keys: ['oath'], content: '{{ Char }} and {{CHAR}} swore.' }] });
    expect(d!.entries[0].value).toBe(`${CHARACTER_NAME.token} and ${CHARACTER_NAME.token} swore.`);
  });

  it('writes the named character in place of every char macro spelling, taken literally', () => {
    const d = bookOf(
      { entries: [{ keys: ['oath'], content: '{{ Char }} swore to {{user}}. {{CHAR}} kept it.' }] }, { character: 'Cash $& Co' },
    );
    expect(d!.entries[0].value).toBe(`Cash $& Co swore to ${PLAYER_NAME.token}. Cash $& Co kept it.`);
  });

  it('strips leading @@ decorator lines from content', () => {
    const d = bookOf({ entries: [{ keys: ['a'], content: '@@position after_char\n@@depth 4\nReal content.' }] });
    expect(d!.entries[0].value).toBe('Real content.');
  });

  it('maps ST matchWholeWords', () => {
    const d = bookOf({ entries: [{ keys: ['a'], content: 'x', matchWholeWords: true }] });
    expect(d!.entries[0].matchWholeWords).toBe(true);
  });

  it('maps ST selectiveLogic to our secondary exclude/all flags', () => {
    const mk = (logic: number) =>
      bookOf({ entries: [{ keys: ['a'], content: 'x', secondary_keys: ['b'], selective: true, selectiveLogic: logic }] })!.entries[0];
    expect(mk(0).secondaryExclude).toBeUndefined(); // AND_ANY (default)
    expect(mk(0).secondaryAll).toBeUndefined();
    expect(mk(1)).toMatchObject({ secondaryExclude: true, secondaryAll: true }); // NOT_ALL
    expect(mk(2)).toMatchObject({ secondaryExclude: true }); // NOT_ANY
    expect(mk(2).secondaryAll).toBeUndefined();
    expect(mk(3)).toMatchObject({ secondaryAll: true }); // AND_ALL
    expect(mk(3).secondaryExclude).toBeUndefined();
  });

  it('maps a book description', () => {
    expect(bookOf({ name: 'L', description: 'notes', entries: [{ keys: ['a'], content: 'x' }] })?.description).toBe('notes');
  });
});

describe('importLorebook — SillyTavern World Info (object-map entries)', () => {
  it('reads legacy field names and inverts `disable`', () => {
    const d = bookOf({
      entries: {
        '0': { key: ['ghost'], keysecondary: ['pale'], comment: 'Ghost', content: 'A specter.', disable: true, order: 3, position: 0, selective: true },
      },
    });
    const e = d!.entries[0];
    expect(e).toMatchObject({ name: 'Ghost', key: ['ghost'], secondaryKeys: ['pale'], value: 'A specter.', enabled: false, position: 'before', priority: 3 });
  });
});

/** One entry shaped as SillyTavern's `convertWorldInfoToCharacterBook` writes it, with `extensions` overrides. */
const stExport = (extensions: Record<string, unknown> = {}, top: Record<string, unknown> = {}) => ({
  id: 0, keys: ['harbor'], secondary_keys: ['storm'], comment: 'Harbor', content: 'Boats stay in.', constant: false,
  selective: true, insertion_order: 100, enabled: true, position: 'before_char', use_regex: true,
  extensions: {
    position: 0, exclude_recursion: false, display_index: 0, probability: null, useProbability: false, depth: 4,
    selectiveLogic: 0, outlet_name: '', group: '', group_override: false, group_weight: null, prevent_recursion: false,
    delay_until_recursion: false, scan_depth: null, match_whole_words: null, use_group_scoring: false,
    case_sensitive: null, automation_id: '', role: 0, vectorized: false, sticky: null, cooldown: null, delay: null,
    match_persona_description: false, match_character_description: false, match_character_personality: false,
    match_character_depth_prompt: false, match_scenario: false, match_creator_notes: false, triggers: [],
    ignore_budget: false, ...extensions,
  },
  ...top,
});
const cardBook = (...entries: unknown[]) => ({ spec: 'chara_card_v2', data: { name: 'Wren', character_book: { entries } } });
const reportOf = (...entries: unknown[]) => importLorebook(cardBook(...entries))!.report;

describe('importLorebook — a card book exported by SillyTavern', () => {
  it('keeps secondary keys and NOT_ANY logic from extensions, with use_regex true on plain keys', () => {
    const e = bookOf(cardBook(stExport({ selectiveLogic: 2 })))!.entries[0];
    expect(e).toMatchObject({ key: ['harbor'], secondaryKeys: ['storm'], secondaryExclude: true });
    expect(e.useRegex).toBeUndefined();
    expect(e.secondaryAll).toBeUndefined();
  });

  it('applies match_whole_words, case_sensitive, scan_depth and exclude_recursion from extensions', () => {
    const book = { recursive_scanning: true, entries: [
      stExport({ match_whole_words: true, case_sensitive: true, scan_depth: 3 }),
      stExport({ exclude_recursion: true }),
    ] };
    const [kept, excluded] = bookOf(book)!.entries;
    expect(kept).toMatchObject({ matchWholeWords: true, caseSensitive: true, scanDepth: 3, recursive: true });
    expect(excluded.recursive).toBeUndefined();
  });

  it('places numeric positions: 0, 5, 6 in Background, 1 to 4 in Foreground, 7 turned off', () => {
    const at = (position: number) => bookOf(cardBook(stExport({ position })))!.entries[0];
    for (const p of [0, 5, 6]) expect(at(p).position).toBe('before');
    for (const p of [1, 2, 3, 4]) expect(at(p).position).toBe('after');
    expect(at(7)).toMatchObject({ position: 'after', enabled: false, value: 'Boats stay in.' });
    expect(at(1).enabled).toBeUndefined();
  });

  it('lists outlet entries by name', () => {
    expect(reportOf(stExport({ position: 7 }), stExport({ position: 1 }, { comment: 'Pier' })).outletEntries).toEqual(['Harbor']);
  });

  it('reports nothing for an ordinary SillyTavern export', () => {
    expect(reportOf(stExport(), stExport({ position: 1 }))).toEqual({ droppedFields: [], unappliedSettings: [], outletEntries: [] });
  });

  it.each([
    ['group', { group: 'docks' }],
    ['outlet_name', { outlet_name: 'tides' }],
    ['automation_id', { automation_id: 'a1' }],
    ['group_override', { group_override: true }],
    ['prevent_recursion', { prevent_recursion: true }],
    ['delay_until_recursion', { delay_until_recursion: true }],
    ['delay_until_recursion', { delay_until_recursion: 2 }],
    ['ignore_budget', { ignore_budget: true }],
    ['vectorized', { vectorized: true }],
    ['group_weight', { group_weight: 50 }],
    ['use_group_scoring', { use_group_scoring: true }],
    ['sticky', { sticky: 2 }],
    ['cooldown', { cooldown: 3 }],
    ['delay', { delay: 1 }],
    ['triggers', { triggers: ['continue'] }],
    ['match_persona_description', { match_persona_description: true }],
    ['match_character_description', { match_character_description: true }],
    ['match_character_personality', { match_character_personality: true }],
    ['match_character_depth_prompt', { match_character_depth_prompt: true }],
    ['match_scenario', { match_scenario: true }],
    ['match_creator_notes', { match_creator_notes: true }],
    ['probability', { probability: 50, useProbability: true }],
    ['depth', { position: 4 }],
  ])('reports %s when it differs from its default', (setting, extensions) => {
    expect(reportOf(stExport(extensions)).unappliedSettings).toEqual([setting]);
  });

  it.each([
    ['group_weight at 100', { group_weight: 100 }],
    ['delay_until_recursion at 0', { delay_until_recursion: 0 }],
    ['probability at 100', { probability: 100, useProbability: true }],
    ['probability while useProbability is false', { probability: 30, useProbability: false }],
    ['role on an entry not at depth', { role: 1, position: 1 }],
  ])('does not report %s', (_label, extensions) => {
    expect(reportOf(stExport(extensions)).unappliedSettings).toEqual([]);
  });

  it('counts an absent useProbability as true', () => {
    const { useProbability: _, ...extensions } = stExport({ probability: 30 }).extensions;
    expect(reportOf({ ...stExport(), extensions }).unappliedSettings).toEqual(['probability']);
  });

  it('reports role only on an at-depth entry', () => {
    expect(reportOf(stExport({ position: 4, role: 2 })).unappliedSettings).toEqual(['depth', 'role']);
  });

  it('names a setting once however many entries use it', () => {
    expect(reportOf(stExport({ group: 'a' }), stExport({ group: 'b' }), stExport({ group: 'c' })).unappliedSettings).toEqual(['group']);
  });

  it('reads a World Info export\'s top-level spelling and reports it by the card-book name', () => {
    const report = importLorebook({ entries: { 0: { key: ['a'], content: 'x', position: 4, preventRecursion: true, useProbability: true, probability: 10 } } })!.report;
    expect(report.unappliedSettings).toEqual(['probability', 'prevent_recursion', 'depth']);
  });
});

describe('importLorebook — wrappers & naming', () => {
  it('extracts a card lorebook and names it from the card when the book is unnamed', () => {
    const d = bookOf({ spec: 'chara_card_v3', data: { name: 'Char', character_book: { entries: [{ keys: ['a'], content: 'x' }] } } });
    expect(d?.name).toBe('Char');
    expect(d?.entries).toHaveLength(1);
  });

  it('extracts a standalone {spec:lorebook_v3, data} book', () => {
    const d = bookOf({ spec: 'lorebook_v3', data: { name: 'Standalone', entries: [{ keys: ['a'], content: 'x' }] } });
    expect(d?.name).toBe('Standalone');
  });

  it('uses fallbackName when nothing names the book', () => {
    expect(bookOf({ entries: [{ keys: ['a'], content: 'x' }] }, { fallbackName: 'My File' })?.name).toBe('My File');
  });
});

describe('importLorebook — rejects non-lorebooks', () => {
  it('returns null for worlds, saves, random objects, and non-objects', () => {
    expect(bookOf({ worldOverview: {}, stats: [] })).toBeNull();
    expect(bookOf({ currentState: {}, stateHistory: [] })).toBeNull();
    expect(bookOf({ foo: 'bar' })).toBeNull();
    expect(bookOf(null)).toBeNull();
    expect(bookOf('nope')).toBeNull();
  });

  it('returns null when there are no usable entries', () => {
    expect(bookOf({ entries: [] })).toBeNull();
    expect(bookOf({ entries: [{}] })).toBeNull(); // no keys, no content, not constant
  });
});
