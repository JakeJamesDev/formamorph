import { describe, it, expect } from 'vitest';
import type { Placeholder } from '@/types';
import { chipFieldWorld } from '@/test/chipFieldWorld';
import { phValues } from '@/test/placeholderValues';
import { encodePlaceholderToken, decodePlaceholderToken, type PlaceholderMode } from './placeholders';
import {
  placementLetter, placementLetters, worldPlacementLetters, entityPlacementLetters, dictionaryPlacementLetters, chipPathName, chipPlaceholderNames,
  placementDisplayName, labelPlaceholders, sameLetters, EMPTY_LETTERS,
} from './placementLetters';

// Through the real codec, never a hand-written token: a test that spells the wire format itself keeps
// passing after that format moves.
const chip = (id: string, placementId: string, mode: PlaceholderMode = 'unique', label?: string) =>
  encodePlaceholderToken({ id, mode, placementId, ...(label ? { label } : {}) });

const P = (id: string, name: string, values: string[] = []): Placeholder => ({ id, name, values: phValues(values) });

const TOWN = P('town', 'Town Name', ['Sedge Landing', 'Harrow', 'Bellmoor']);
const EYE = P('eye', 'Eye', ['blue', 'green']);

describe('placementLetter', () => {
  it('runs A to Z, then AA', () => {
    expect(placementLetter(0)).toBe('A');
    expect(placementLetter(25)).toBe('Z');
    expect(placementLetter(26)).toBe('AA');
    expect(placementLetter(27)).toBe('AB');
    expect(placementLetter(52)).toBe('BA');
  });
});

describe('placementLetters', () => {
  it('letters Unique placements in text order, one sequence per placeholder', () => {
    const letters = placementLetters([
      `${chip('town', 't1')} and ${chip('eye', 'e1')}`,
      chip('town', 't2'),
    ]);
    expect(letters.get('t1')).toBe('A');
    expect(letters.get('t2')).toBe('B');
    expect(letters.get('e1')).toBe('A');
  });

  it('gives a World chip no letter and skips it in the count', () => {
    const letters = placementLetters([chip('town', 'w1', 'world'), chip('town', 't1')]);
    expect(letters.has('w1')).toBe(false);
    expect(letters.get('t1')).toBe('A');
  });

  it('closes the gap when a placement goes', () => {
    const before = placementLetters([chip('town', 't1'), chip('town', 't2')]);
    expect(before.get('t2')).toBe('B');
    const after = placementLetters([chip('town', 't2')]);
    expect(after.get('t2')).toBe('A');
  });

  it('keeps one letter for a placement that appears twice', () => {
    const letters = placementLetters([chip('town', 't1'), chip('town', 't1'), chip('town', 't2')]);
    expect(letters.get('t1')).toBe('A');
    expect(letters.get('t2')).toBe('B');
  });

  it('reaches AA on the twenty-seventh placement', () => {
    const texts = Array.from({ length: 27 }, (_, i) => chip('town', `t${i}`));
    expect(placementLetters(texts).get('t26')).toBe('AA');
  });
});

describe('sameLetters', () => {
  it('is true for equal maps and false for any difference', () => {
    const a = placementLetters([chip('town', 't1'), chip('town', 't2')]);
    const b = placementLetters([chip('town', 't1'), chip('town', 't2')]);
    expect(sameLetters(a, b)).toBe(true);
    expect(sameLetters(a, placementLetters([chip('town', 't2')]))).toBe(false);
    expect(sameLetters(a, placementLetters([chip('town', 't2'), chip('town', 't1')]))).toBe(false);
    expect(sameLetters(EMPTY_LETTERS, placementLetters([]))).toBe(true);
  });
});

describe('the letters of a world', () => {
  const shared = chipFieldWorld('unique');
  const letters = worldPlacementLetters(shared.world);
  /** Field names in the order the walk lettered them. */
  const order = [...letters.keys()].map((id) => id.replace('at ph ', ''));

  it('letters every Unique chip in a Chip Field and a value, and no snapshot or Pin text', () => {
    const at = (field: string) => `at ph ${field}`;
    // A regex entry's keyword boxes take no chips from the editor, but a chip already there still rolls.
    for (const { field } of [...shared.texts, ...shared.values]) expect(letters.has(at(field)), field).toBe(true);
    for (const { field } of [...shared.snapshots, ...shared.pinTexts]) expect(letters.has(at(field)), field).toBe(false);
  });

  it.each([
    ['an entity’s own fields, then its traits, trait groups, stats, stat links and stat groups',
      ['entity.openings', 'own trait.name', 'own trait group.name', 'own stat.name', 'stat link.description', 'own stat group.name', 'item.name']],
    ['an unidentified item’s fields in table order', ['item.name', 'item.unidentifiedName', 'item.playerDescription', 'item.unidentifiedDescription']],
    ['Locked Text before Openings', ['location.description', 'location.lockedText', 'location.imageTags', 'location.openings']],
    ['the collections, with stat groups after stats and Travel Hints after locations',
      ['location.openings', 'connection.aToB', 'connection.bToA', 'trait.name', 'trait group.name', 'stat.name', 'stat.descriptors',
        'stat group.name', 'entry.name', 'overview.systemPrompt', 'overview.narrationPrompt', 'copy.reworded']],
  ])('runs %s', (_, fields) => {
    expect(order.filter((field) => fields.includes(field))).toEqual(fields);
  });

  it('walks entities, locations and traits as their trees list them, not as their arrays are stored', () => {
    const walked = worldPlacementLetters({
      entityGroups: [{ id: 'g', name: 'Kin', parentId: null, order: 1 }],
      entities: [
        { id: 'later', name: chip('town', 'e-later'), groupId: 'g', order: 0 },
        { id: 'first', name: chip('town', 'e-first'), groupId: null, order: 0 },
      ],
      traitGroups: [{ id: 'tg', name: chip('town', 'group'), parentId: null, order: 1 }],
      traits: [
        { id: 't-later', name: chip('town', 't-later'), groupId: 'tg', modifiers: [], order: 0 },
        { id: 't-first', name: chip('town', 't-first'), groupId: null, modifiers: [], order: 0 },
      ],
    });
    expect([...walked.keys()]).toEqual(['e-first', 'e-later', 't-first', 't-later', 'group']);
  });

  it('letters a character’s own traits and stats as its panel lists them, a stat Link in its row', () => {
    const entity = {
      id: 'e', name: 'n',
      traits: [
        { id: 't2', name: chip('town', 'trait-2'), modifiers: [], order: 1 },
        { id: 't1', name: chip('town', 'trait-1'), modifiers: [], order: 0 },
      ],
      stats: [
        { id: 's3', name: chip('town', 'stat-3'), type: 'number' as const, description: '', min: 0, max: 1, regen: 0, descriptors: [], order: 2 },
        { id: 's1', name: chip('town', 'stat-1'), type: 'number' as const, description: '', min: 0, max: 1, regen: 0, descriptors: [], order: 0 },
      ],
      statLinks: [{
        id: 'link', originalId: 'o', kind: 'stat' as const, originalName: 'O', groupId: null, order: 1,
        overrides: { o: { description: { value: chip('town', 'stat-2'), blueprint: '' } } },
      }],
    };
    const listed = ['trait-1', 'trait-2', 'stat-1', 'stat-2', 'stat-3'];
    expect([...worldPlacementLetters({ entities: [entity] }).keys()]).toEqual(listed);
    expect([...entityPlacementLetters(entity).keys()]).toEqual(listed);
  });

  it('letters stat bands by threshold, the order the player meets them in', () => {
    const walked = worldPlacementLetters({
      stats: [{
        id: 's', name: 'stat', type: 'number', description: '', min: 0, max: 1, regen: 0,
        descriptors: [{ id: 'hi', threshold: 1, description: chip('town', 'hi') }, { id: 'lo', threshold: 0, description: chip('town', 'lo') }],
      }],
    });
    expect([...walked.keys()]).toEqual(['lo', 'hi']);
  });

  it('reads a world whose collections are absent without throwing', () => {
    expect([...worldPlacementLetters({})]).toEqual([]);
  });

  it('reads an edited record again and no other', () => {
    let reads = 0;
    const untouched = { id: 'l', get name() { reads += 1; return chip('town', 'p-loc'); } };
    const world = { entities: [{ id: 'e', name: chip('town', 'p-ent') }], locations: [untouched] };
    expect(worldPlacementLetters(world).get('p-loc')).toBe('B');
    const first = reads;
    expect(first).toBeGreaterThan(0);

    const edited = { ...world, entities: [{ id: 'e', name: `${chip('town', 'p-ent')} ${chip('town', 'p-new')}` }] };
    const after = worldPlacementLetters(edited);
    expect(after.get('p-new')).toBe('B');
    expect(after.get('p-loc')).toBe('C');
    expect(reads).toBe(first);
  });
});

describe('the letters of a library item', () => {
  const a = chip('town', 'own');
  const shared = [P('s', 'Shared', [chip('town', 'shared')])];

  it('letters what a character or a book carries after its own fields, so no letter in its name moves', () => {
    const entity = { id: 'e', name: a, placeholders: [P('p', 'ph', [chip('town', 'scoped')])], sharedPlaceholders: shared };
    expect([...entityPlacementLetters(entity).keys()]).toEqual(['own', 'scoped', 'shared']);
    const book = { id: 'd', name: 'b', entries: [{ id: 'en', name: a, key: [], value: '' }], sharedPlaceholders: shared };
    expect([...dictionaryPlacementLetters(book).keys()]).toEqual(['own', 'shared']);
    expect(entityPlacementLetters(entity).get('own')).toBe(entityPlacementLetters({ id: 'e', name: a }).get('own'));
  });

  it('letters a carried Copy’s reworded values after its plain ones, and a character’s own records', () => {
    const copy: Placeholder = {
      ...P('c', 'Copy', [chip('town', 'plain')]), blueprintId: 'bp',
      valueOverrides: { v: { text: { value: chip('town', 'reworded'), blueprint: '' } } },
    };
    const entity = {
      id: 'e', name: 'n', placeholders: [copy],
      traits: [{ id: 't', name: chip('town', 'own-trait'), modifiers: [] }],
    };
    expect([...entityPlacementLetters(entity).keys()]).toEqual(['own-trait', 'plain', 'reworded']);
  });
});

describe('chipPathName and chipPlaceholderNames', () => {
  const molly = P('molly', 'Molly', [chip('hair', 'inner', 'world')]);
  const hair = P('hair', 'Hair', ['chestnut']);
  const drilled = encodePlaceholderToken({ id: 'molly', mode: 'world', placementId: 'p', path: [{ kind: 'val', ref: 'hair' }] });

  it('joins the qualified root and each step, marking a gone step', () => {
    expect(chipPathName(decodePlaceholderToken(drilled)!, [molly, hair])).toBe('Molly › Hair');
    expect(chipPathName(decodePlaceholderToken(drilled)!, [molly], { missing: '(missing)' })).toBe('Molly › (missing)');
    expect(chipPathName(decodePlaceholderToken(chip('gone', 'g'))!, [molly])).toBeNull();
  });

  it('lists the placeholder names behind a text’s chips, so a labeled chip still answers to its placeholder', () => {
    const labeled = chip('town', 't1', 'unique', 'Hometown');
    expect(chipPlaceholderNames(`${labeled} by ${drilled}`, [TOWN, molly, hair])).toEqual(['Town Name', 'Molly › Hair']);
    expect(chipPlaceholderNames(chip('gone', 'g'), [TOWN])).toEqual([]);
    expect(chipPlaceholderNames('plain', [TOWN])).toEqual([]);
  });
});

describe('placementDisplayName', () => {
  const letters = placementLetters([chip('town', 't1'), chip('town', 't2')]);
  const token = (t: string) => decodePlaceholderToken(t)!;

  it('reads Name (A) for a lettered Unique chip and Name for a World chip', () => {
    expect(placementDisplayName(token(chip('town', 't2')), 'Town Name', letters)).toBe('Town Name (B)');
    expect(placementDisplayName(token(chip('town', 'w1', 'world')), 'Town Name', letters)).toBe('Town Name');
  });

  it('prefers the author label over the default', () => {
    expect(placementDisplayName(token(chip('town', 't1', 'unique', 'Hometown')), 'Town Name', letters)).toBe('Hometown');
  });

  it('falls back to Name (Unique) where no index covers the placement', () => {
    expect(placementDisplayName(token(chip('town', 'elsewhere')), 'Town Name', letters)).toBe('Town Name (Unique)');
    expect(placementDisplayName(token(chip('town', 't1')), 'Town Name')).toBe('Town Name (Unique)');
  });
});

describe('labelPlaceholders', () => {
  const placeholders = [TOWN, EYE];
  const letters = placementLetters([chip('town', 't1'), chip('town', 't2'), chip('eye', 'e1', 'unique', 'Left')]);

  it('reads a lone chip bare and an embedded one braced', () => {
    expect(labelPlaceholders(chip('town', 't2'), placeholders, { letters })).toBe('Town Name (B)');
    expect(labelPlaceholders(`The ${chip('town', 't1')} Inn`, placeholders, { letters })).toBe('The {Town Name (A)} Inn');
  });

  it('reads the Persona Name chip by its label, bare when lone and braced when embedded', () => {
    expect(labelPlaceholders('{{user}}', placeholders, { letters })).toBe('Persona Name');
    expect(labelPlaceholders('Friend of {{user}}', placeholders, { letters })).toBe('Friend of {Persona Name}');
  });

  it('shows a World chip by name, with no letter', () => {
    expect(labelPlaceholders(chip('town', 'w1', 'world'), placeholders, { letters })).toBe('Town Name');
  });

  it('shows the author label where one is set', () => {
    expect(labelPlaceholders(chip('eye', 'e1', 'unique', 'Left'), placeholders, { letters })).toBe('Left');
  });

  it('marks a chip whose placeholder is gone with ?, carrying its label', () => {
    expect(labelPlaceholders(chip('gone', 'g1'), placeholders, { letters })).toBe('?');
    expect(labelPlaceholders(chip('gone', 'g1', 'unique', 'Rival'), placeholders, { letters })).toBe('? Rival');
  });

  it('reads a drilled chip as its whole path', () => {
    const molly = P('molly', 'Molly', [chip('hair', 'inner', 'world')]);
    const hair = P('hair', 'Hair', ['chestnut']);
    const drilled = encodePlaceholderToken({ id: 'molly', mode: 'world', placementId: 'p', path: [{ kind: 'val', ref: 'hair' }] });
    expect(labelPlaceholders(drilled, [molly, hair])).toBe('Molly › Hair');
  });

  it('leaves text with no chips alone', () => {
    expect(labelPlaceholders('plain', placeholders, { letters })).toBe('plain');
    expect(labelPlaceholders('', placeholders, { letters })).toBe('');
  });
});

describe('the walk over placeholders an entity or a book carries', () => {
  // A Unique chip inside a scoped placeholder's value counts like any other: after the world's own values,
  // entities before books, so its letter sits where the combined list puts the row.
  it('letters scoped values after the world list, entities first, then books', () => {
    const letters = worldPlacementLetters({
      placeholders: [P('own', 'Own', [chip('eye', 'w1')])],
      dictionaries: [{ id: 'b', name: 'B', entries: [], placeholders: [P('lore', 'Lore', [chip('eye', 'b1')])] }],
      entities: [{ id: 'e', name: 'Molly', placeholders: [P('eyes', 'Eyes', [chip('eye', 'e1')])] }],
    });
    expect(letters.get('w1')).toBe('A');
    expect(letters.get('e1')).toBe('B');
    expect(letters.get('b1')).toBe('C');
  });
});

describe('owner-qualified names', () => {
  // Eyes and Iris belong to Molly, Mane to Tam; Town is shared. Molly's own name is a chip.
  const owners = new Map([
    ['eye', { kind: 'entity' as const, id: 'molly', name: `Molly of ${chip('town', 'm1', 'world')}` }],
    ['iris', { kind: 'entity' as const, id: 'molly', name: 'Molly' }],
    ['mane', { kind: 'entity' as const, id: 'tam', name: 'Tam' }],
  ]);
  const placeholders = [TOWN, EYE, P('iris', 'Iris', ['dark']), P('mane', 'Mane', ['red'])];
  const eye = decodePlaceholderToken(chip('eye', 'e1', 'world'))!;

  it('prefixes a scoped placeholder with its owner away from the owner, and reads its owner’s own chips by name', () => {
    expect(chipPathName(eye, placeholders, { owners })).toBe('Molly of {Town Name} › Eye');
    expect(chipPathName(decodePlaceholderToken(chip('town', 't', 'world'))!, placeholders, { owners })).toBe('Town Name');
  });

  it('reads bare inside the owner’s own fields, and inside a placeholder of the same owner', () => {
    expect(chipPathName(eye, placeholders, { owners, relativeTo: 'molly' })).toBe('Eye');
    expect(chipPathName(eye, placeholders, { owners, relativeTo: 'iris' })).toBe('Eye');
    expect(chipPathName(eye, placeholders, { owners, relativeTo: 'tam' })).toBe('Molly of {Town Name} › Eye');
  });

  it('carries the prefix through the plain-text label and the search names', () => {
    const letters = placementLetters([chip('eye', 'e1')]);
    expect(labelPlaceholders(`${chip('eye', 'e1')} and ${chip('mane', 'x', 'world')}`, placeholders, { letters, owners }))
      .toBe('{Molly of {Town Name} › Eye (A)} and {Tam › Mane}');
    expect(chipPlaceholderNames(chip('mane', 'x', 'world'), placeholders, { owners })).toEqual(['Tam › Mane']);
    // Without an owner index, nothing is prefixed.
    expect(labelPlaceholders(chip('mane', 'x', 'world'), placeholders)).toBe('Mane');
  });
});
