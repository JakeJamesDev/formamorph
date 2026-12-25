/**
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOutsideActions } from './outsideActions';

afterEach(() => vi.restoreAllMocks());

describe('the outside-action queue (Q6)', () => {
  it('runs an action at once while no landing holds', () => {
    const outside = createOutsideActions();
    const ran: string[] = [];
    outside.run(() => ran.push('a'));
    expect(ran).toEqual(['a']);
  });

  it('holds actions until the last of nested holds ends, then runs them in click order', () => {
    const outside = createOutsideActions();
    const ran: string[] = [];
    const outer = outside.hold();
    const inner = outside.hold();
    outside.run(() => ran.push('stat'));
    outside.run(() => ran.push('equip'));
    inner();
    expect(ran).toEqual([]);
    outer();
    expect(ran).toEqual(['stat', 'equip']);
    expect(outside.held()).toBe(false);
  });

  it('stops at an action that starts a landing, and runs the rest after that one', () => {
    const outside = createOutsideActions();
    const ran: string[] = [];
    let release = () => {};
    const first = outside.hold();
    outside.run(() => { ran.push('equip'); release = outside.hold(); });
    outside.run(() => ran.push('drop'));
    first();
    expect(ran).toEqual(['equip']);
    release();
    expect(ran).toEqual(['equip', 'drop']);
  });

  it('releases a hold once, however often its release is called', () => {
    const outside = createOutsideActions();
    const a = outside.hold();
    const b = outside.hold();
    a();
    a();
    expect(outside.held()).toBe(true);
    b();
    expect(outside.held()).toBe(false);
  });

  it('runs the actions after one that throws, and reports the throw', () => {
    const outside = createOutsideActions();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ran: string[] = [];
    const release = outside.hold();
    outside.run(() => { throw new Error('gone'); });
    outside.run(() => ran.push('next'));
    release();
    expect(ran).toEqual(['next']);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('lets a save wait: idle resolves after the hold and after every action queued before it', async () => {
    const outside = createOutsideActions();
    const order: string[] = [];
    const release = outside.hold();
    outside.run(() => order.push('stat'));
    const saved = outside.idle().then(() => order.push('save'));
    await Promise.resolve();
    expect(order).toEqual([]);
    release();
    await saved;
    expect(order).toEqual(['stat', 'save']);
  });

  it('drops what waits when a loaded save replaces the play', () => {
    const outside = createOutsideActions();
    const ran: string[] = [];
    const release = outside.hold();
    outside.run(() => ran.push('stat'));
    outside.clear();
    release();
    expect(ran).toEqual([]);
  });

  it('ends a hold when one of its stops fires, since a stopped landing lands nothing', () => {
    const outside = createOutsideActions();
    const stop = new AbortController();
    outside.hold([stop.signal, undefined]);
    const ran: string[] = [];
    outside.run(() => ran.push('stat'));
    expect(outside.waiting()).toBe(true);
    stop.abort();
    expect(ran).toEqual(['stat']);
    expect([outside.held(), outside.waiting()]).toEqual([false, false]);
  });

  it('takes no hold for a landing already stopped', () => {
    const outside = createOutsideActions();
    outside.hold([{ aborted: true }]);
    expect(outside.held()).toBe(false);
  });

  it('tells a waiting save that a loaded save replaced the play, so it saves nothing', async () => {
    const outside = createOutsideActions();
    outside.hold();
    const saved = outside.idle();
    expect(outside.generation()).toBe(0);
    outside.clear();
    expect(await saved).toBe(false);
    expect(outside.generation()).toBe(1);
  });
});
