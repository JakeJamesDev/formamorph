/**
 * Waits until `check` stops throwing, and looks again on each turn of the event loop. `vi.waitFor` looks on a
 * timer, which steps by about 16 ms on Windows and outlasts the work these tests wait for. Needs real timers.
 */
export async function waitSoon<T>(check: () => T, limitMs = 1000): Promise<T> {
  const end = performance.now() + limitMs;
  for (;;) {
    try {
      return check();
    } catch (error) {
      if (performance.now() > end) throw error;
    }
    await new Promise((resolve) => { setImmediate(resolve); });
  }
}
