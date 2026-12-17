import { describe, expect, it } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import { landed, openDraftLanding, routedLandTarget, storeLandTarget } from './landTarget';

const storeAt = (gameTime: number) => createPlaythroughStore({ ...emptyPlaythrough(), gameTime });

describe('a land step on the store', () => {
  it('reads its own earlier writes, and hands back what each slice it wrote held before', () => {
    const store = storeAt(1);
    const seen: number[] = [];
    const written = storeLandTarget(store).land((step) => {
      step.set('gameTime', 5);
      seen.push(step.state.gameTime);
      step.set('startHour', step.state.gameTime + 1);
    });
    expect(seen).toEqual([5]);
    expect(written).toEqual({ gameTime: 1, startHour: null });
    expect(store.get('startHour')).toBe(6);
  });

  it('shows no listener a half-written step', () => {
    const store = storeAt(1);
    const heard: [number, number | null][] = [];
    store.subscribe(() => heard.push([store.get('gameTime'), store.get('startHour')]));
    storeLandTarget(store).land((step) => {
      step.set('gameTime', 5);
      step.set('startHour', 6);
    });
    expect(heard.every(([time, hour]) => time === 5 && hour === 6)).toBe(true);
    expect(heard.length).toBeGreaterThan(0);
  });

  it('refuses an async step and lands none of its writes', () => {
    const store = storeAt(1);
    let started = false;
    const target = storeLandTarget(store);
    const step = async (at: Parameters<Parameters<typeof target.land>[0]>[0]) => {
      at.set('gameTime', 5);
      target.afterLand(() => { started = true; });
    };
    expect(() => target.land(step as unknown as (at: Parameters<typeof step>[0]) => void)).toThrow('synchronous');
    expect(store.get('gameTime')).toBe(1);
    expect(started).toBe(false);
  });
});

describe('a start after a land step', () => {
  it('starts once the step committed, reading what it wrote', () => {
    const store = storeAt(1);
    const target = storeLandTarget(store);
    const read: number[] = [];
    target.land((step) => {
      step.set('gameTime', 5);
      target.afterLand(() => read.push(store.get('gameTime')));
      expect(read).toEqual([]);
    });
    expect(read).toEqual([5]);
  });

  it('starts at once outside a land step', () => {
    const target = storeLandTarget(storeAt(1));
    let started = false;
    target.afterLand(() => { started = true; });
    expect(started).toBe(true);
  });

  it('starts after the open draft commits when its step queued behind that draft', async () => {
    const store = storeAt(1);
    const target = storeLandTarget(store);
    const draft = store.draft();
    const read: number[] = [];
    target.land((step) => {
      step.set('gameTime', step.state.gameTime + 1);
      target.afterLand(() => read.push(store.get('gameTime')));
    });
    // The step waits behind the open draft; nothing it starts runs yet.
    expect(read).toEqual([]);
    draft.set('gameTime', 10);
    draft.commit();
    await Promise.resolve();
    expect(read).toEqual([11]);
  });
});

describe('a land step whose result its caller awaits', () => {
  it('resolves with the result once the step landed', async () => {
    const store = storeAt(1);
    const result = landed(storeLandTarget(store), (step) => { step.set('gameTime', 4); return step.state.gameTime * 2; });
    expect(store.get('gameTime')).toBe(4);
    await expect(result).resolves.toBe(8);
  });

  it('resolves only once a step queued behind an open draft landed, with what it computed then', async () => {
    const store = storeAt(1);
    const draft = store.draft();
    let settled = false;
    const result = landed(storeLandTarget(store), (step) => { step.set('gameTime', step.state.gameTime + 1); return step.state.gameTime; });
    void result.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    draft.set('gameTime', 10);
    draft.commit();
    await expect(result).resolves.toBe(11);
  });

  it('rejects with the throw of a step that fails', async () => {
    const store = storeAt(1);
    const failing = landed(storeLandTarget(store), () => { throw new Error('the step failed'); });
    await expect(failing).rejects.toThrow('the step failed');
    expect(store.get('gameTime')).toBe(1);
  });
});

describe("a stat re-roll's draft landing (Q31)", () => {
  it('lands each step in the draft, which its reads see and the store does not until the commit', () => {
    const store = storeAt(1);
    const draft = openDraftLanding(store);
    const written = draft.target.land((step) => step.set('gameTime', 5));
    expect(written).toEqual({ gameTime: 1 });
    expect(draft.target.state().gameTime).toBe(5);
    expect(store.get('gameTime')).toBe(1);
    draft.commit();
    expect(store.get('gameTime')).toBe(5);
  });

  it('hands out a state that keeps its values after the draft closes, and stays one value until a write', () => {
    const store = storeAt(1);
    const draft = openDraftLanding(store);
    draft.target.land((step) => step.set('gameTime', 5));
    const read = draft.target.state();
    expect(draft.target.state()).toBe(read);
    draft.target.land((step) => step.set('gameTime', 6));
    expect(draft.target.state()).not.toBe(read);
    draft.drop();
    expect(read.gameTime).toBe(5);
    expect(draft.target.state().gameTime).toBe(1);
  });

  it('puts back a step that throws, and keeps the steps before it', () => {
    const store = storeAt(1);
    const draft = openDraftLanding(store);
    draft.target.land((step) => step.set('startHour', 8));
    expect(() => draft.target.land((step) => {
      step.set('gameTime', 5);
      step.set('startHour', 9);
      throw new Error('run failed');
    })).toThrow('run failed');
    expect(draft.target.state()).toMatchObject({ gameTime: 1, startHour: 8 });
    expect(draft.isOpen()).toBe(true);
  });

  it('refuses an async step and keeps none of its writes', () => {
    const store = storeAt(1);
    const draft = openDraftLanding(store);
    const step = async (at: { set: (key: 'gameTime', value: number) => void }) => { at.set('gameTime', 5); };
    expect(() => draft.target.land(step as never)).toThrow('synchronous');
    expect(draft.target.state().gameTime).toBe(1);
  });

  it('starts what a step starts after the step, inside the draft', () => {
    const store = storeAt(1);
    const draft = openDraftLanding(store);
    const read: number[] = [];
    draft.target.land((step) => {
      step.set('gameTime', 5);
      draft.target.afterLand(() => read.push(draft.target.state().gameTime));
      expect(read).toEqual([]);
    });
    expect(read).toEqual([5]);
    expect(store.get('gameTime')).toBe(1);
  });

  it('lands a later step on the store once committed, and none once dropped or replaced', () => {
    const committed = storeAt(1);
    const kept = openDraftLanding(committed);
    kept.commit();
    kept.target.land((step) => step.set('gameTime', 7));
    expect(committed.get('gameTime')).toBe(7);

    const dropped = storeAt(1);
    const gone = openDraftLanding(dropped);
    gone.target.land((step) => step.set('gameTime', 5));
    gone.drop();
    expect(gone.target.land((step) => step.set('gameTime', 7))).toBeUndefined();
    expect(dropped.get('gameTime')).toBe(1);

    const replaced = storeAt(1);
    const closed = openDraftLanding(replaced);
    replaced.replace({ ...emptyPlaythrough(), gameTime: 30 });
    expect(closed.isOpen()).toBe(false);
    closed.target.land((step) => step.set('gameTime', 7));
    expect(replaced.get('gameTime')).toBe(30);
  });
});

describe('the routed land target', () => {
  it('lands on the held target while one is held, and on the base otherwise', () => {
    const store = storeAt(1);
    let draft: ReturnType<typeof openDraftLanding> | null = null;
    const routed = routedLandTarget(storeLandTarget(store), () => (draft?.isOpen() ? draft.target : null));
    draft = openDraftLanding(store);
    routed.land((step) => step.set('gameTime', 5));
    expect(routed.state().gameTime).toBe(5);
    expect(store.get('gameTime')).toBe(1);
    draft.drop();
    expect(routed.state().gameTime).toBe(1);
    routed.land((step) => step.set('gameTime', 7));
    expect(store.get('gameTime')).toBe(7);
  });

  it('keeps a pinned target on the draft it held, which lands nothing once dropped', () => {
    const store = storeAt(1);
    let draft: ReturnType<typeof openDraftLanding> | null = null;
    const routed = routedLandTarget(storeLandTarget(store), () => (draft?.isOpen() ? draft.target : null));
    draft = openDraftLanding(store);
    const pinned = routed.pinned();
    draft.drop();
    pinned.land((step) => step.set('gameTime', 9));
    expect(store.get('gameTime')).toBe(1);
  });
});
