import { describe, it, expect } from 'vitest';
import { readTavernCard, readTavernJson } from './tavernCard';
import { openingWeight } from './openings';
import { CHARACTER_NAME, PLAYER_NAME } from './builtinPlaceholders';
import { parseDictionaryImport } from './dictionaryFile';
import type { Dictionary } from '@/types';

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const enc = new TextEncoder();

function chunk(type: string, data: Uint8Array): number[] {
  const len = data.length;
  return [
    (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff,
    ...enc.encode(type),
    ...data,
    0, 0, 0, 0, // CRC (parser ignores it)
  ];
}

/** Base64 of a UTF-8 string (matches how card tools embed the JSON). */
function b64(s: string): string {
  let bin = '';
  for (const byte of enc.encode(s)) bin += String.fromCharCode(byte);
  return btoa(bin);
}

/** A PNG carrying one text chunk (keyword\0text). */
function png(keyword: string, text: string): Uint8Array {
  return new Uint8Array([
    ...PNG_SIG,
    ...chunk('tEXt', enc.encode(`${keyword}\0${text}`)),
    ...chunk('IEND', new Uint8Array()),
  ]);
}

const v2Card = {
  spec: 'chara_card_v2',
  spec_version: '2.0',
  data: {
    name: 'Aria',
    description: '{{char}} greets {{user}} warmly by the fire.',
    personality: 'kind, curious',
    scenario: 'a riverside tavern',
    first_mes: 'Hello, traveler!', // an opening, never description text
    character_book: { entries: [{ keys: ['sword'], content: 'a keen blade' }] },
  },
};

describe('readTavernCard', () => {
  it('carries PNG attribution and tags separately from world content', () => {
    const result = readTavernCard(png('chara', b64(JSON.stringify({
      ...v2Card, data: { ...v2Card.data, creator: 'Rowan', tags: ['Guide'], avatar: 'https://example.com/other.png' },
    }))));
    expect(result?.libraryDetails).toEqual({ author: 'Rowan', tags: ['Guide'] });
    expect(result?.entity).not.toHaveProperty('author');
    expect(result?.entity).not.toHaveProperty('tags');
    expect(result?.entity).not.toHaveProperty('images');
  });
  it('maps name + description/personality/scenario and substitutes macros', () => {
    const result = readTavernCard(png('chara', b64(JSON.stringify(v2Card))));
    expect(result).not.toBeNull();
    const { entity } = result!;
    expect(entity.name).toBe('Aria');
    expect(entity.aiDescription).toContain(`${CHARACTER_NAME.token} greets ${PLAYER_NAME.token} warmly by the fire.`);
    expect(entity.aiDescription).toContain('Personality: kind, curious');
    expect(entity.aiDescription).toContain('Scenario: a riverside tavern');
    expect(entity.aiDescription).not.toContain('Hello, traveler!');
    expect(entity.id).toBeTruthy();
  });

  it('extracts the embedded character_book as a dictionary', () => {
    const { book } = readTavernCard(png('chara', b64(JSON.stringify(v2Card))))!;
    expect(book).not.toBeNull();
    expect(book!.entries).toHaveLength(1);
    expect(book!.name).toBe('Aria'); // falls back to the character name
  });

  it('prefers the ccv3 chunk over chara', () => {
    const chara = { data: { name: 'OldName', description: 'v2' } };
    const ccv3 = { data: { name: 'NewName', description: 'v3' } };
    const bytes = new Uint8Array([
      ...PNG_SIG,
      ...chunk('tEXt', enc.encode(`chara\0${b64(JSON.stringify(chara))}`)),
      ...chunk('tEXt', enc.encode(`ccv3\0${b64(JSON.stringify(ccv3))}`)),
      ...chunk('IEND', new Uint8Array()),
    ]);
    expect(readTavernCard(bytes)!.entity.name).toBe('NewName');
  });

  it('reads a flat V1 card (no data wrapper) and reports no book when absent', () => {
    const result = readTavernCard(png('chara', b64(JSON.stringify({ name: 'Bram', description: 'a one-armed smith' }))))!;
    expect(result.entity.name).toBe('Bram');
    expect(result.entity.aiDescription).toBe('a one-armed smith');
    expect(result.book).toBeNull();
  });

  it('returns null for a PNG with no character chunk', () => {
    expect(readTavernCard(png('parameters', 'just an SD prompt'))).toBeNull();
  });
});

describe('readTavernCard greetings', () => {
  const read = (card: object, keyword = 'chara') => readTavernCard(png(keyword, b64(JSON.stringify(card))))!.entity;
  const texts = (card: object, keyword?: string) => (read(card, keyword).openings ?? []).map((o) => o.text);

  it('turns a V2 first message and its alternate greetings into Narration rows at weight 1, in card order', () => {
    const entity = read({ spec: 'chara_card_v2', data: { name: 'Aria', first_mes: 'One.', alternate_greetings: ['Two.', 'Three.'] } });
    expect(entity.openings?.map((o) => [o.text, o.kind])).toEqual([['One.', 'narration'], ['Two.', 'narration'], ['Three.', 'narration']]);
    for (const o of entity.openings!) expect(openingWeight(entity.openingWeights, o.id)).toBe(1);
    expect(new Set(entity.openings!.map((o) => o.id)).size).toBe(3);
  });

  it('imports every greeting as an Others Narration opening, with no Self flag', () => {
    const entity = read({ spec: 'chara_card_v2', data: { name: 'Aria', first_mes: 'One.', alternate_greetings: ['Two.'] } });
    expect(entity.openings).toHaveLength(2);
    for (const o of entity.openings!) expect(o).toStrictEqual({ id: o.id, text: o.text, kind: 'narration' });
  });

  it('reads a V3 card from its ccv3 chunk', () => {
    expect(texts({ spec: 'chara_card_v3', data: { name: 'Aria', first_mes: 'V3 hello.', alternate_greetings: ['V3 again.'] } }, 'ccv3'))
      .toEqual(['V3 hello.', 'V3 again.']);
  });

  it('reads a flat V1 first message', () => {
    expect(texts({ name: 'Bram', first_mes: 'The forge hisses.' })).toEqual(['The forge hisses.']);
  });

  it('skips blank and non-string greetings and keeps the rest in order', () => {
    expect(texts({ data: { name: 'Aria', first_mes: '   ', alternate_greetings: ['A.', '', 7, '\n\t', 'B.'] } })).toEqual(['A.', 'B.']);
  });

  it('stores every spelling of both macros in openings as their chips', () => {
    const [first, second] = texts({ data: {
      name: 'Aria', first_mes: '{{char}} smiles at {{user}}. {{ Char }} waves to {{User}} and {{ USER }}.',
      alternate_greetings: ['{{CHAR}} returns.'],
    } });
    expect(first).toBe(
      `${CHARACTER_NAME.token} smiles at ${PLAYER_NAME.token}. ${CHARACTER_NAME.token} waves to ${PLAYER_NAME.token} and ${PLAYER_NAME.token}.`,
    );
    expect(second).toBe(`${CHARACTER_NAME.token} returns.`);
  });

  it('stores every spelling of both macros in a description as their chips', () => {
    const entity = read({ data: {
      name: 'Aria', description: '{{char}} likes {{ User }}.', personality: '{{ Char }} is fond of {{USER}}', scenario: '{{CHAR}} with {{user}}',
    } });
    expect(entity.aiDescription).toBe(`${CHARACTER_NAME.token} likes ${PLAYER_NAME.token}.

Personality: ${CHARACTER_NAME.token} is fond of ${PLAYER_NAME.token}

Scenario: ${CHARACTER_NAME.token} with ${PLAYER_NAME.token}`);
  });

  it('names the character as plain text in the embedded lorebook and keeps the Persona Name chip', () => {
    const result = readTavernCard(png('chara', b64(JSON.stringify({
      data: { name: 'Aria', character_book: { entries: [{ keys: ['oath'], content: '{{ Char }} swore to {{ User }}. {{CHAR}} kept it.' }] } },
    }))));
    expect(result?.book?.entries[0].value).toBe(`Aria swore to ${PLAYER_NAME.token}. Aria kept it.`);
  });

  it('imports a card with no greetings with no openings', () => {
    const entity = read({ data: { name: 'Bram', description: 'a smith', alternate_greetings: [] } });
    expect(entity).not.toHaveProperty('openings');
    expect(entity).not.toHaveProperty('openingWeights');
  });
});

describe('a card lorebook imports as the same lorebook would as a bare file', () => {
  const CARD_NAME = 'Wren';
  const lorebooks: [string, Record<string, unknown>][] = [
    ['a named spec book with book-level defaults', {
      name: 'Gate Lore', description: 'What the watch knows.', scan_depth: 3, recursive_scanning: true,
      entries: [
        { keys: ['gate'], content: '{{char}} keeps the gate shut.', insertion_order: 2, position: 'after_char' },
        { keys: ['oath', 'vow'], content: 'Sworn to {{user}}.', secondary_keys: ['night'], selective: true, selectiveLogic: 2, insertion_order: 1, position: 'before_char', scan_depth: 1 },
        { keys: [], content: 'The town sleeps early.', constant: true, enabled: false, case_sensitive: true, extensions: { note: 'kept' } },
      ],
    }],
    ['an unnamed book, named by the fallback', { entries: [{ keys: ['well'], content: 'The well is dry.' }] }],
    ['a World Info export with legacy names', {
      entries: {
        0: { uid: 0, key: ['lamp', 'lantern'], keysecondary: ['oil'], selectiveLogic: 3, content: '<p>{{char}} trims the lamp.</p>', comment: 'Lamp', disable: false, order: 10, position: 0, matchWholeWords: true },
        1: { uid: 1, key: 'bell, chime', content: 'The bell rings at dusk.', disable: true, order: 5, position: 1, excludeRecursion: true },
      },
    }],
    ['a SillyTavern export with settings that do not apply', {
      name: 'Dock Lore',
      entries: [
        { id: 0, keys: ['/ships?/i'], secondary_keys: ['storm'], content: 'Ships wait out the storm.', insertion_order: 1, enabled: true, position: 'after_char', use_regex: true,
          extensions: { position: 4, depth: 2, role: 1, selectiveLogic: 2, probability: 40, useProbability: true, group: 'harbor', match_whole_words: true } },
        { id: 1, keys: ['tide'], content: 'The tide is low.', insertion_order: 2, enabled: true, position: 'after_char', use_regex: true,
          extensions: { position: 7, outlet_name: 'tides', exclude_recursion: false } },
      ],
    }],
  ];

  // Ids are random per import, so the comparison drops them.
  const withoutIds = (book: Dictionary | null) => book && { ...book, id: '', entries: book.entries.map((e) => ({ ...e, id: '' })) };
  const asCharacter = (book: Dictionary) => JSON.parse(JSON.stringify(withoutIds(book)).split(CHARACTER_NAME.token).join(CARD_NAME));
  const card = (character_book: unknown) => ({ spec: 'chara_card_v2', data: { name: CARD_NAME, character_book } });

  it.each(lorebooks)('%s', (_label, lorebook) => {
    const bare = parseDictionaryImport(structuredClone(lorebook), CARD_NAME);
    const fromJson = readTavernJson(JSON.stringify(card(lorebook)))!;
    const fromPng = readTavernCard(png('chara', b64(JSON.stringify(card(lorebook)))))!;
    for (const fromCard of [fromJson, fromPng]) {
      expect(withoutIds(fromCard.book)).toEqual(asCharacter(bare.book));
      expect(fromCard.bookReport).toEqual(bare.report);
    }
  });

  it('reports the same lost settings and outlet entries for both', () => {
    const [, lorebook] = lorebooks.find(([label]) => label.includes('settings that do not apply'))!;
    expect(readTavernJson(JSON.stringify(card(lorebook)))!.bookReport).toEqual({
      droppedFields: [],
      unappliedSettings: ['probability', 'group', 'depth', 'role', 'outlet_name'],
      outletEntries: ['tide'],
    });
  });

  it('writes the char macro as the card name, where the bare file keeps the chip', () => {
    const [, lorebook] = lorebooks[0];
    const { book: bare } = parseDictionaryImport(structuredClone(lorebook), CARD_NAME);
    const fromCard = readTavernJson(JSON.stringify(card(lorebook)))!.book!;
    expect(bare.entries.find((e) => e.key.includes('gate'))!.value).toBe(`${CHARACTER_NAME.token} keeps the gate shut.`);
    expect(fromCard.entries.find((e) => e.key.includes('gate'))!.value).toBe(`${CARD_NAME} keeps the gate shut.`);
  });
});
