/**
 * Counts a sandbox run's hook calls. A test mocks `@/lib/scriptSandbox` with `countingSandbox` and reads
 * `hostCalls`, which the test clears before each case.
 */
import type * as Sandbox from '@/lib/scriptSandbox';

/** Every hook call of the counted runs, by hook name. */
export const hostCalls: string[] = [];

/** `sandbox` with every run's hook calls recorded in `hostCalls` once the run ends. */
export const countingSandbox = (sandbox: typeof Sandbox): typeof Sandbox => ({
  ...sandbox,
  runInSandbox: async (run) => {
    const result = await sandbox.runInSandbox(run);
    hostCalls.push(...result.hookCalls);
    return result;
  },
});
