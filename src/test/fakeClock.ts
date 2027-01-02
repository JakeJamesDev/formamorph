import { act } from '@testing-library/react';
import { vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { waitSoon } from './waitSoon';

// Kept from load, so `passTime` still gets a real turn once every timer is fake.
const nextTurn = setImmediate;

/** Runs user-event on a fake clock. Testing Library releases its zero-delay drain only for a `jest` global, so one stands in. */
export async function onFakeClock(action: (user: ReturnType<typeof userEvent.setup>) => Promise<void>) {
  const scope = globalThis as { jest?: unknown };
  scope.jest = { advanceTimersByTime: vi.advanceTimersByTime };
  try {
    await action(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }));
  } finally {
    delete scope.jest;
  }
}

/** Fakes the clock for the rest of a test, `waitFor` included, which then skips ahead. Undo with `vi.useRealTimers` and `vi.unstubAllGlobals`. */
export function startFakeClock() {
  if (vi.isFakeTimers()) return;
  vi.useFakeTimers();
  vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
}

/** A user whose pauses pass on the fake clock once it runs. */
export const setupClockUser = () => userEvent.setup({ advanceTimers: (ms) => { if (vi.isFakeTimers()) vi.advanceTimersByTime(ms); } });

const TIMERS_AND_DATE = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] as const;

/** Holds the timers and the date until `passTime` skips ahead. `vi.useRealTimers` undoes it. */
export const holdClock = () => vi.useFakeTimers({ toFake: [...TIMERS_AND_DATE] });

/** Fakes the timers and both clocks, which still move with real time so an awaited load can end. `passTime` skips ahead. */
export const useMovingClock = () => vi.useFakeTimers({
  toFake: [...TIMERS_AND_DATE, 'performance'], shouldAdvanceTime: true,
});

/** Lets work outside the faked timers, such as a refused request, take its next steps. */
const drain = async () => {
  for (let i = 0; i < 3; i += 1) await new Promise((resolve) => { nextTurn(resolve); });
};

/** Runs every timer due in the next `ms`, and the work around them, without waiting it out. */
export const passTime = (ms: number) => act(async () => {
  await drain();
  await vi.advanceTimersByTimeAsync(ms);
  await drain();
});

/** Skips the fake clock ahead in short steps until `check` stops failing, with real turns between them for a load. */
export const skipUntil = <T>(check: () => T | Promise<T>) => waitSoon(async () => {
  try {
    return await check();
  } catch (error) {
    await passTime(50);
    throw error;
  }
}, 10_000);
