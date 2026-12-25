import { describe, expect, it } from 'vitest';
import { createLoadRenderWait } from './loadRenderWait';

/** What `promise` has settled to so far; 'pending' while it has not. */
const settled = async <T>(promise: Promise<T>): Promise<T | 'pending'> => Promise.race([promise, Promise.resolve().then(() => 'pending' as const)]);

describe('the wait for the render carrying a load', () => {
  it('resolves on the render carrying the load once its library persona is in', async () => {
    const at = createLoadRenderWait(0, true);
    const wait = at.wait(1);
    at.rendered(1, false);
    expect(await settled(wait)).toBe('pending');
    at.rendered(1, true);
    expect(await wait).toBe(true);
  });

  it('does not take the ready render before the load for the load', async () => {
    const at = createLoadRenderWait(0, true);
    const wait = at.wait(1);
    at.rendered(0, true);
    expect(await settled(wait)).toBe('pending');
  });

  it('resolves for a render that committed before the wait started', async () => {
    const at = createLoadRenderWait(0, true);
    at.rendered(1, true);
    expect(await at.wait(1)).toBe(true);
  });

  it('stops when a later load renders first', async () => {
    const at = createLoadRenderWait(0, true);
    const wait = at.wait(1);
    at.rendered(2, false);
    expect(await wait).toBe(false);
  });

  it('stops when the game ends, and answers false after it', async () => {
    const at = createLoadRenderWait(0, true);
    const wait = at.wait(1);
    at.end();
    expect(await wait).toBe(false);
    expect(await at.wait(1)).toBe(false);
  });
});
