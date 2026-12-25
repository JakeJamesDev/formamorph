import type { RefObject } from 'react';

/** A port whose members read the ref's current value on each access, so a stable holder calls the latest render's callbacks. */
export function latestPort<P extends object>(ref: RefObject<P | null>): P {
  return new Proxy({} as P, {
    get: (_, key) => {
      const port = ref.current;
      if (!port) throw new Error('The port is read before its first render.');
      return Reflect.get(port, key) as unknown;
    },
    has: (_, key) => ref.current !== null && key in ref.current,
  });
}
