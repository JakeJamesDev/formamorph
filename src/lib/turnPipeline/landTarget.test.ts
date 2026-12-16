import { describe, expect, it } from 'vitest';
import { createPlaythroughStore, emptyPlaythrough } from '@/lib/playthroughState';
import { landed, storeLandTarget } from './landTarget';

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
