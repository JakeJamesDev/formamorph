import { describe, expect, it } from 'vitest';
import { applyFollowerState, currentBook, placeMoved, trackRuntimeIds } from './followerBook';
import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState } from './playthroughState';
import type { FollowerState } from './entityFollowing';
import type { DiscoveredEntity, Entity } from '@/types';

const discovered = (id: string, locationId: string): DiscoveredEntity =>
  ({ entity: { id, name: id } as Entity, locationId, sourceTurnId: 'turn-1' });
const storeOf = (over: Partial<PlaythroughState> = {}) => createPlaythroughStore({ ...emptyPlaythrough(), ...over });
const book = (positions: FollowerState['positions']): FollowerState => ({ positions, uniques: {}, generics: {}, hides: {} });

describe('the runtime character ids', () => {
  it('keep every id the store discovers, so a character the player deleted still counts as one', () => {
    const store = storeOf({ discoveredEntities: [discovered('oriel', 'pier')] });
    const stop = trackRuntimeIds(store);
    store.set('discoveredEntities', (prev) => [...prev, discovered('vesk', 'hall')]);
    store.set('discoveredEntities', []);
    expect(store.get('runtimeCharacterIds')).toEqual(['oriel', 'vesk']);
    // A book that still places the deleted character writes no world position for it.
    applyFollowerState(store, book({ oriel: 'hall', bram: 'hall' }));
    expect(store.get('entityPositions')).toEqual({ bram: 'hall' });
    stop();
    store.set('discoveredEntities', [discovered('wren', 'pier')]);
    expect(store.get('runtimeCharacterIds')).toEqual(['oriel', 'vesk']);
  });
});

describe('the follower book writers', () => {
  it('move a runtime character on its anchor and a world entity in the positions', () => {
    const store = storeOf({ discoveredEntities: [discovered('oriel', 'pier')], entityPositions: { bram: 'pier' } });
    placeMoved(store, { oriel: 'hall', bram: 'hall' });
    expect(store.get('discoveredEntities').map((d) => d.locationId)).toEqual(['hall']);
    expect(store.get('entityPositions')).toEqual({ bram: 'hall' });
    expect(currentBook(store).positions).toEqual({ oriel: 'hall', bram: 'hall' });
  });

  it('add the discovered characters a move brings, as runtime ids', () => {
    const store = storeOf();
    placeMoved(store, { vesk: 'hall' }, [discovered('vesk', 'pier')]);
    expect(store.get('discoveredEntities')).toEqual([discovered('vesk', 'hall')]);
    expect(store.get('runtimeCharacterIds')).toEqual(['vesk']);
    expect(store.get('entityPositions')).toEqual({});
  });

  it('drop a world entity the book no longer places, and keep a runtime character on its anchor', () => {
    const store = storeOf({ discoveredEntities: [discovered('oriel', 'pier')], entityPositions: { bram: 'pier', cass: 'hall' } });
    applyFollowerState(store, book({ bram: 'pier' }));
    expect(store.get('entityPositions')).toEqual({ bram: 'pier' });
    expect(currentBook(store).positions).toEqual({ oriel: 'pier', bram: 'pier' });
  });
});
