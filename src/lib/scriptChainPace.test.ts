/**
 * @vitest-environment node
 * (Node has a MessageChannel, whose open ports would hold the process.)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserPace, CHAIN_BUDGET_MS, yieldToBrowser } from './scriptChainPace';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the yield to the browser', () => {
  it('posts through a MessageChannel when the browser has no scheduler.yield, and closes the port it opened', async () => {
    const closed = vi.spyOn(MessagePort.prototype, 'close');
    await yieldToBrowser();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('takes scheduler.yield where the browser has it, and opens no channel', async () => {
    const schedulerYield = vi.fn(async () => {});
    vi.stubGlobal('scheduler', { yield: schedulerYield });
    const channel = vi.spyOn(globalThis, 'MessageChannel');
    await yieldToBrowser();
    expect(schedulerYield).toHaveBeenCalledTimes(1);
    expect(channel).not.toHaveBeenCalled();
  });

  it('never waits on a timer, so fake timers cannot hold it', async () => {
    vi.useFakeTimers();
    try {
      await yieldToBrowser();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the browser pace', () => {
  it('yields before the first run, then once a slice has run for the budget', async () => {
    let t = 1000;
    const pace = browserPace(() => t);
    // A chain often starts late in a long task.
    expect(pace.due()).toBe(true);
    await pace.yield();
    t += CHAIN_BUDGET_MS - 1;
    expect(pace.due()).toBe(false);
    t += 1;
    expect(pace.due()).toBe(true);
  });
});
