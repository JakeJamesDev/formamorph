import { describe, expect, it } from 'vitest';
import { APP_VERSION, migrateSave, migrateWorld } from './version';
import { detectSaveFormat } from './saveFormat';
import { addedCharacters } from './ownedTraitsInPlay';
import { libraryBooksInPlay } from './dictionarySelection';
import { libraryPlaceholderSet } from './libraryPlaceholders';
import { resolvePlaceholders } from './placeholders';
import type { DiscoveredEntity, Entity, SaveObject } from '@/types';

type Fields = Record<string, unknown>;

/** A save around one snapshot holding `discovered`, with `books` as its picked books. */
const saveWith = (discovered: Fields[], books: Fields[] = [], version: string = APP_VERSION): SaveObject => ({
  version,
  currentState: { globalStats: [], globalTraits: [], visibleEntities: [], discoveredEntities: discovered },
  stateHistory: [{ globalStats: [], globalTraits: [], visibleEntities: [], discoveredEntities: discovered }],
  messageHistory: [],
  dictionaries: books,
}) as unknown as SaveObject;

const copyOf = (save: SaveObject, at = 0): Fields => save.currentState.discoveredEntities![at].entity as unknown as Fields;

/** A follower taken from a world entity, in the form the world load gives it today. */
const currentWorldFollower = (): Entity => migrateWorld({
  worldOverview: {},
  locations: [{ id: 'dock', name: 'Dock' }, { id: 'inn', name: 'Inn' }, { id: 'market', name: 'Market' }],
  entities: [{
    id: 'w-mara', name: 'Mara', pronouns: 'she/her',
    image: 'data:image/png;base64,AAAA',
    locations: ['dock', 'inn'], presence: 'fixed', movement: 'between',
    traits: [{ id: 't-oath', name: 'Oath', statChanges: [{ statId: 'grit', value: 2, type: 'max' }] }],
    stats: [{ id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, value: 1, code: 'return 1;', morphBindings: ['Belly'] }],
  }],
}).entities[0];

describe('the save form of a character copy', () => {
  it('keeps a current follower copy and its snapshot as the same objects', () => {
    const follower = currentWorldFollower();
    expect(follower.kind).toBe('unique');
    expect(follower.routines?.[0].starts.length).toBeGreaterThan(0);
    expect(follower.images?.some((image) => 'mediaId' in image)).toBe(true);
    const save = saveWith([{ entity: follower, locationId: 'inn', sourceTurnId: 't1', peeledFrom: 'w-mara' }]);
    const out = migrateSave(save);
    expect(out.currentState).toBe(save.currentState);
    expect(out.stateHistory[0]).toBe(save.stateHistory[0]);
    expect(copyOf(out)).toBe(follower);
  });

  it('keeps the locations of a follower copy with no kind and gives it no routine', () => {
    const save = saveWith([{
      entity: { id: 'f1', name: 'Wren', locations: ['dock', 'inn', 'market'], presence: 'fixed', movement: 'between' },
      locationId: 'inn', sourceTurnId: 't1', peeledFrom: 'w-wren',
    }]);
    const copy = copyOf(migrateSave(save));
    expect(copy.locations).toEqual(['dock', 'inn', 'market']);
    expect(copy).not.toHaveProperty('kind');
    expect(copy).not.toHaveProperty('routines');
  });

  it('takes the entity steps the Library entry runs', () => {
    const save = saveWith([{
      entity: {
        id: 'c1', name: 'Ione', startingLocationId: 'dock',
        stats: [{ id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, value: 1, morphBindings: ['Belly'] }],
        placeholders: [{ id: 'ph', name: 'mood', values: ['calm'] }],
      },
      sourceTurnId: 'initial',
    }]);
    const copy = copyOf(migrateSave(save));
    expect(copy).not.toHaveProperty('startingLocationId');
    expect((copy.stats as Fields[])[0].morphBindings).toEqual([{ name: 'Belly' }]);
    expect((copy.placeholders as Fields[])[0].values).toEqual([{ id: expect.any(String), text: 'calm' }]);
  });
});

/** A save as v2.15.2 wrote it after Enter World added a Library character and picked a Library book, each
 *  carrying a placeholder whose values are the retired list of strings. */
const v215Save = (): SaveObject => ({
  version: '2.15.2',
  currentState: {
    playerStats: [], playerTraits: [], visibleEntities: [],
    discoveredEntities: [{
      entity: { id: 'copy-mira', name: 'Mira', aiDescription: 'From {{ph:ph-town:world:p1}}.', placeholders: [{ id: 'ph-town', name: 'Town', values: ['Harrow'] }] },
      locationId: 'inn', sourceTurnId: 'initial',
    }],
  },
  stateHistory: [],
  dictionaries: [{
    id: 'copy-book', name: 'Lore', enabled: true,
    entries: [{ id: 'en1', name: 'Gate', key: ['gate'], value: 'The {{ph:ph-river:world:p2}} runs past it.' }],
    placeholders: [{ id: 'ph-river', name: 'River', values: ['Sable'] }],
  }],
}) as unknown as SaveObject;

describe('string-form carried placeholders in a 2.15 save', () => {
  const save = migrateSave(v215Save());
  const characters = addedCharacters(save.currentState.discoveredEntities ?? []);
  const books = libraryBooksInPlay(save.dictionaries ?? [], []);
  const set = libraryPlaceholderSet([], [...characters, ...books]);

  it('resolves in the added character copy', () => {
    expect(resolvePlaceholders(characters[0]?.aiDescription ?? '', { placeholders: set, rolls: {} })).toBe('From Harrow.');
  });

  it('resolves in the picked Library book', () => {
    expect(resolvePlaceholders(books[0]?.entries[0]?.value ?? '', { placeholders: set, rolls: {} })).toBe('The Sable runs past it.');
  });
});

describe('the books in a save', () => {
  it('keep their objects and their list when current', () => {
    const book = { id: 'b', name: 'Lore', enabled: true, entries: [{ id: 'e', name: 'Gate', key: ['gate'], value: 'Old.' }] };
    const save = saveWith([], [book]);
    const out = migrateSave(save);
    expect(out.dictionaries).toBe(save.dictionaries);
    expect(out.dictionaries![0]).toBe(book);
  });

  it('read a missing or null entry list as empty', () => {
    const out = migrateSave(saveWith([], [{ id: 'b', name: 'Lore', enabled: true }, { id: 'c', name: 'Maps', enabled: true, entries: null }]));
    expect(out.dictionaries!.map((book) => book.entries)).toEqual([[], []]);
  });
});

/** A save from 3.4 holding a follower copy in its 3.4 shape. */
const v34FollowerSave = (): SaveObject => saveWith([{
  entity: {
    id: 'f1', name: 'Wren', image: 'data:image/png;base64,AAAA',
    locations: ['dock', 'inn'], presence: 'fixed', movement: 'between',
    stats: [{ id: 'grit', name: 'Grit', type: 'number', min: 0, max: 10, value: 1, beforeCode: 'return 1;', morphBindings: ['Belly'] }],
  },
  locationId: 'inn', sourceTurnId: 't1', peeledFrom: 'w-wren',
} satisfies Omit<DiscoveredEntity, 'entity'> & { entity: Fields }], [], '3.4.0');

describe('the format an old save stamps on its next write', () => {
  it('rises from 7 to 12 for a 3.4 follower copy, through its stat binding objects', () => {
    expect(detectSaveFormat(v34FollowerSave())).toMatchInlineSnapshot(`7`);
    expect(detectSaveFormat(migrateSave(v34FollowerSave()))).toMatchInlineSnapshot(`12`);
  });
});
