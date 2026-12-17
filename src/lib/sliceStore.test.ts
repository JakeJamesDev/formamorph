import { describe, expect, it, vi } from 'vitest';
import { createSliceStore } from './sliceStore';
import { createPlaythroughStore } from './playthroughState';

interface State { count: number; names: string[]; place: string | undefined }

const start = (): State => ({ count: 1, names: ['ada'], place: undefined });

/** A store with a listener that counts notifications. */
function watched(initial = start()) {
  const store = createSliceStore(initial);
  const listener = vi.fn();
  store.subscribe(listener);
  return { store, listener };
}

describe('slice reads and writes', () => {
  it('applies a value at once and notifies once', () => {
    const { store, listener } = watched();
    store.set('count', 5);
    expect(store.get('count')).toBe(5);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('applies updaters in call order, each over the one before', () => {
    const { store, listener } = watched();
    store.set('count', (n) => n + 1);
    store.set('count', (n) => n * 10);
    expect(store.get('count')).toBe(20);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('skips a write that leaves the value the same', () => {
    const { store, listener } = watched();
    const names = store.get('names');
    store.set('names', (prev) => prev);
    store.set('count', 1);
    expect(store.get('names')).toBe(names);
    expect(listener).not.toHaveBeenCalled();
  });

  it('writes through the per-slice setters, a slice that starts undefined included', () => {
    const { store } = watched();
    const { place } = store.setters;
    place('yard');
    expect(store.get('place')).toBe('yard');
    expect(store.setters.place).toBe(place);
  });

  it('stops notifying a listener once it unsubscribes', () => {
    const store = createSliceStore(start());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.set('count', 2);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('snapshot and replace', () => {
  it('gives a frozen snapshot that keeps its identity until a change', () => {
    const { store } = watched();
    const before = store.snapshot();
    expect(Object.isFrozen(before)).toBe(true);
    expect(store.getSnapshot()).toBe(before);
    store.set('count', 1);
    expect(store.snapshot()).toBe(before);
    store.set('count', 3);
    expect(store.snapshot()).not.toBe(before);
    expect(before.count).toBe(1);
  });

  it('replaces the whole state with one notification', () => {
    const { store, listener } = watched();
    store.replace({ count: 9, names: [], place: 'barn' });
    expect(store.snapshot()).toEqual({ count: 9, names: [], place: 'barn' });
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('drafts', () => {
  it('reads its own writes while the store keeps the committed state', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', (n) => n + 1);
    draft.set('count', (n) => n + 1);
    expect(draft.get('count')).toBe(3);
    expect(store.get('count')).toBe(1);
    expect(listener).not.toHaveBeenCalled();
  });

  it('commits every write with one notification', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', 4);
    draft.set('names', ['bo']);
    draft.set('place', 'yard');
    draft.commit();
    expect(store.snapshot()).toEqual({ count: 4, names: ['bo'], place: 'yard' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('drops every write with no notification', () => {
    const { store, listener } = watched();
    const before = store.snapshot();
    const draft = store.draft();
    draft.set('count', 4);
    draft.drop();
    expect(store.snapshot()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('records each slice it wrote with the value from before its first write', () => {
    const { store } = watched();
    const names = store.get('names');
    const draft = store.draft();
    draft.set('count', 2);
    draft.set('count', 3);
    draft.set('names', ['bo']);
    draft.set('place', undefined);
    expect(draft.written()).toEqual({ count: 1, names });
    expect(draft.written().names).toBe(names);
    expect('place' in draft.written()).toBe(false);
    expect(draft.commit()).toEqual({ count: 1, names });
  });

  it('records a slice that started undefined', () => {
    const { store } = watched();
    const draft = store.draft();
    draft.set('place', 'barn');
    const written = draft.drop();
    expect('place' in written).toBe(true);
    expect(written.place).toBeUndefined();
  });

  it('allows one draft at a time', () => {
    const { store } = watched();
    const draft = store.draft();
    expect(() => store.draft()).toThrow();
    draft.commit();
    expect(() => store.draft().drop()).not.toThrow();
  });

  it('refuses writes and a commit once closed', () => {
    const { store } = watched();
    const draft = store.draft();
    draft.commit();
    expect(() => draft.set('count', 2)).toThrow();
    expect(() => draft.commit()).toThrow();
    expect(store.get('count')).toBe(1);
  });
});

describe('outside writes during a draft', () => {
  it('to a slice the draft wrote apply after the commit, in call order, over the draft', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', 5);
    draft.set('names', ['bo']);
    store.set('count', 7);
    store.set('count', (n) => n + 1);
    store.set('names', (prev) => [...prev, 'cy']);
    expect(store.get('count')).toBe(1);
    expect(store.get('names')).toEqual(['ada']);
    expect(draft.get('count')).toBe(5);
    draft.commit();
    expect(store.get('count')).toBe(8);
    expect(store.get('names')).toEqual(['bo', 'cy']);
    // The commit, then each queued write.
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('to a slice the draft has not written apply at once, and the commit keeps them', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', 5);
    // Each keystroke builds on the one before, as a text box bound to the slice does.
    store.set('place', (prev) => `${prev ?? ''}a`);
    store.set('place', (prev) => `${prev ?? ''}b`);
    expect(store.get('place')).toBe('ab');
    expect(draft.get('place')).toBe('ab');
    expect(listener).toHaveBeenCalledTimes(2);
    draft.commit();
    expect(store.snapshot()).toEqual({ count: 5, names: ['ada'], place: 'ab' });
  });

  it('to a slice the draft writes later stand under a drop, and the draft reads them', () => {
    const { store } = watched();
    const draft = store.draft();
    store.set('names', (prev) => [...prev, 'cy']);
    draft.set('names', (prev) => [...prev, 'bo']);
    expect(draft.get('names')).toEqual(['ada', 'cy', 'bo']);
    draft.drop();
    expect(store.get('names')).toEqual(['ada', 'cy']);
  });

  it('apply after a drop, over the state from before the draft', () => {
    const { store } = watched();
    const draft = store.draft();
    draft.set('count', 5);
    store.set('count', (n) => n + 10);
    draft.drop();
    expect(store.get('count')).toBe(11);
  });

  it('are dropped with the draft by a replace, which never waits', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', 5);
    draft.set('names', ['drafted']);
    store.set('names', ['queued']);
    store.replace({ count: 9, names: ['loaded'], place: 'barn' });
    expect(store.snapshot()).toEqual({ count: 9, names: ['loaded'], place: 'barn' });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(() => draft.set('count', 6)).toThrow();
    expect(() => draft.commit()).toThrow();
    draft.drop();
    expect(store.snapshot()).toEqual({ count: 9, names: ['loaded'], place: 'barn' });
    // The store takes a new draft after the replace, and its close runs no write queued before the replace.
    store.draft().drop();
    expect(store.snapshot()).toEqual({ count: 9, names: ['loaded'], place: 'barn' });
  });
});

describe('land', () => {
  it('runs on a short draft and commits once', () => {
    const { store, listener } = watched();
    const written = store.land((draft) => {
      draft.set('count', 2);
      draft.set('count', draft.get('count') + 1);
      draft.set('place', 'yard');
    });
    expect(store.snapshot()).toMatchObject({ count: 3, place: 'yard' });
    expect(written).toEqual({ count: 1, place: undefined });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('queues behind an open draft, in call order with plain writes, and returns nothing', () => {
    const { store } = watched();
    const reroll = store.draft();
    reroll.set('count', 5);
    const landed = store.land((draft) => draft.set('count', (n) => n * 2));
    store.set('count', (n) => n + 1);
    expect(landed).toBeUndefined();
    expect(store.get('count')).toBe(1);
    reroll.commit();
    expect(store.get('count')).toBe(11);
  });

  it('runs every queued write after a queued step throws, then reports the throw', () => {
    const { store } = watched();
    const reroll = store.draft();
    reroll.set('names', ['bo']);
    reroll.set('count', 2);
    store.set('names', () => { throw new Error('queued step failed'); });
    store.set('count', 7);
    store.land((draft) => draft.set('place', 'yard'));
    expect(() => reroll.commit()).toThrow('queued step failed');
    expect(store.snapshot()).toEqual({ count: 7, names: ['bo'], place: 'yard' });
    expect(() => store.draft().drop()).not.toThrow();
  });

  it('drops its draft when the step throws', () => {
    const { store, listener } = watched();
    expect(() => store.land((draft) => {
      draft.set('count', 2);
      throw new Error('failed');
    })).toThrow('failed');
    expect(store.get('count')).toBe(1);
    expect(listener).not.toHaveBeenCalled();
    expect(() => store.draft().drop()).not.toThrow();
  });

  it('refuses an async step and lands nothing', () => {
    const { store } = watched();
    const step = async (draft: { set: (key: 'count', value: number) => void }) => { draft.set('count', 2); };
    expect(() => store.land(step)).toThrow(/synchronous/);
    expect(store.get('count')).toBe(1);
  });
});

describe('dispose', () => {
  it('drops an open draft and its queue and forgets the listeners', () => {
    const { store, listener } = watched();
    const draft = store.draft();
    draft.set('count', 5);
    store.set('count', 7);
    store.dispose();
    store.set('names', []);
    expect(store.get('count')).toBe(1);
    expect(listener).not.toHaveBeenCalled();
    expect(() => draft.commit()).toThrow();
  });
});

describe('the Playthrough Store', () => {
  it('starts each store from its own state', () => {
    const one = createPlaythroughStore();
    const two = createPlaythroughStore();
    one.set('gameTime', 5);
    one.setters.personaRef({ source: 'none' });
    expect(two.get('gameTime')).toBe(0);
    expect(two.get('personaRef')).toBeUndefined();
    expect(one.get('personaRef')).toEqual({ source: 'none' });
  });
});
