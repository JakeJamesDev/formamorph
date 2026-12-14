import { describe, expect, it } from 'vitest';
import type { FollowerState } from '@/lib/entityFollowing';
import type { DiscoveredEntity } from '@/types';
import { scriptBookDifference, snapshotBook, withScriptBook } from './scriptBook';

const BASE: FollowerState = {
  positions: { asha: 'hut', bram: 'village' },
  uniques: { asha: { startId: 's1', lastRun: 10, idleEnd: 40, stop: 1 }, bram: { startId: 's2', lastRun: 10, follow: { mode: 'following' } } },
  generics: { gull: { one: { position: 'well', lastRun: 10 }, two: { position: 'hut', lastRun: 10 } } }, hides: {},
};

describe('a script book as its difference from a snapshot', () => {
  it('holds nothing when only the engine clocks differ', () => {
    const later: FollowerState = {
      ...BASE,
      uniques: { asha: { startId: 's1', lastRun: 99, idleEnd: 120, stop: 2 }, bram: { follow: { mode: 'following' }, startId: 's2', lastRun: 99 } },
      generics: { gull: { one: { position: 'well', lastRun: 99, idleEnd: 100 }, two: { position: 'hut', lastRun: 99 } } },
    };
    expect(scriptBookDifference(later, BASE)).toBeUndefined();
  });

  it('holds each changed, added and missing entry, and a save puts the book back', () => {
    const book: FollowerState = {
      positions: { bram: 'well', cora: 'hut' },
      uniques: { bram: { startId: 's2', lastRun: 10 }, cora: { startId: 's3', lastRun: 10 } },
      generics: { gull: { one: { position: 'well', lastRun: 10 }, two: { lastRun: 10 } }, crow: { one: { position: 'hut', lastRun: 10 } } }, hides: {},
    };
    const difference = scriptBookDifference(book, BASE);
    expect(difference?.positions).toEqual({ asha: null, bram: 'well', cora: 'hut' });
    expect(difference?.uniques).toMatchObject({ asha: null, cora: { startId: 's3' } });
    const saved = JSON.parse(JSON.stringify(difference)) as typeof difference;
    expect(withScriptBook(BASE, saved)).toEqual(book);
  });

  it('holds a hide made and a hide ended since the snapshot, and reads the snapshot with its own', () => {
    const base = { ...BASE, hides: { asha: 'hut', gull: 'well' } };
    const book = { ...BASE, hides: { gull: 'well', bram: 'village' } };
    const difference = scriptBookDifference(book, base);
    expect(difference).toEqual({ hides: { asha: null, bram: 'village' } });
    expect(withScriptBook(base, difference).hides).toEqual(book.hides);
    expect(snapshotBook({ entityHides: base.hides }).hides).toEqual(base.hides);
  });

  it('tells a hold and a wait apart from none', () => {
    const held = { ...BASE, uniques: { ...BASE.uniques, asha: { ...BASE.uniques.asha, hold: { until: 60 } } } };
    expect(scriptBookDifference(held, BASE)).toEqual({ uniques: { asha: held.uniques.asha } });
  });

  it('reads a snapshot without the characters the turn itself discovered', () => {
    const found = (id: string, sourceTurnId: string) => ({ entity: { id, name: id }, locationId: 'well', sourceTurnId }) as DiscoveredEntity;
    const state = { entityPositions: { asha: 'hut' }, discoveredEntities: [found('old', 'turn-1'), found('new', 'turn-2')] };
    expect(snapshotBook(state, 'turn-2').positions).toEqual({ asha: 'hut', old: 'well' });
    expect(snapshotBook(state).positions).toEqual({ asha: 'hut', old: 'well', new: 'well' });
  });
});
