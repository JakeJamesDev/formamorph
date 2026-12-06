import { describe, it, expect } from 'vitest';
import { migrateLibraryDictionary, migrateWorld } from './version';
import { APP_VERSION } from './appVersion';
import { withTextValues } from '@/test/defValueText';

type Fields = Record<string, unknown>;

/** One Library book in the old shapes releases wrote: comma-joined keys and string def values. */
const oldBook = (): Fields => ({
  id: 'b-fen', name: 'Fen Lore', enabled: true,
  entries: [
    { id: 'e1', name: 'Fen', key: 'fen, marsh', secondaryKeys: 'rain', value: 'It rains {{ph:weather:world:p1}}.' },
    { id: 'e2', name: 'Dock', key: ['dock'], value: 'Boats.' },
  ],
  placeholders: [{ id: 'p1', name: 'weather', values: ['rain', 'fog'], weights: { fog: 2 } }],
  sharedPlaceholders: [{ id: 'sh', name: 'town', values: ['Sedge'] }],
});

/** A small world around `book`, stamped current so the version-gated tail stays out of the compare. */
const worldAround = (book: Fields): Fields => ({ version: APP_VERSION, worldOverview: {}, dictionaries: [book] });

describe('the Library dictionary migration', () => {
  it('matches the world migration of the same book', () => {
    const world = migrateWorld(worldAround(oldBook())) as unknown as Fields;
    const fromWorld = (world.dictionaries as Fields[])[0];
    const alone = migrateLibraryDictionary(oldBook());
    expect(alone).not.toEqual(oldBook());
    expect(withTextValues(alone)).toEqual(withTextValues(fromWorld));
  });

  it('returns a current book as the same object', () => {
    const current = migrateLibraryDictionary(oldBook());
    expect(migrateLibraryDictionary(current)).toBe(current);
  });

  it('converts the def lists to value records', () => {
    const book = migrateLibraryDictionary(oldBook()) as { placeholders: Array<{ values: unknown[] }> };
    expect(book.placeholders[0].values).toEqual([
      { id: expect.any(String), text: 'rain' }, { id: expect.any(String), text: 'fog' },
    ]);
  });
});
