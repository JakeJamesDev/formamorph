// Kept from load, so a test that fakes the timers later still waits on the real ones.
const nextTurn = setImmediate;
const now = performance.now.bind(performance);

/**
 * Waits until `check` stops failing, and looks again on each turn of the event loop. `vi.waitFor` looks on a
 * timer, which steps by about 16 ms on Windows and outlasts the work these tests wait for. It moves no fake clock.
 * The limit leaves room for a loaded machine. To search a drawn page, use `waitFor`: looking this often slows the
 * drawing.
 */
export async function waitSoon<T>(check: () => T | Promise<T>, limitMs = 5000): Promise<T> {
  const end = now() + limitMs;
  for (;;) {
    try {
      return await check();
    } catch (error) {
      if (now() > end) throw error;
    }
    await new Promise((resolve) => { nextTurn(resolve); });
  }
}
