/**
 * Runs `action` on a `Date.now` that moves `stepMs` further at each read. The script sandbox reads it to enforce its
 * time limit, so an endless script stops after a few reads. `skip` moves the clock at once.
 */
export async function onSteppedClock<T>(stepMs: number, action: (skip: (ms: number) => void) => Promise<T>): Promise<T> {
  const real = Date.now;
  let ahead = 0;
  Date.now = () => real() + (ahead += stepMs);
  try {
    return await action((ms) => { ahead += ms; });
  } finally {
    Date.now = real;
  }
}
