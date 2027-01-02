import { useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { SliceStore } from '@/lib/sliceStore';

/**
 * One slice of `store`, through a setState bridge: a write schedules its render and never forces a sync one. It sets
 * state only when the slice differs from the last value it scheduled, so an unrelated write renders nothing.
 */
export function useStoreSlice<S extends object, K extends keyof S>(
  store: SliceStore<S> | null,
  key: K,
  /** Whether a new value draws as the last one does, so that write renders nothing. */
  same?: (held: S[K], next: S[K]) => boolean,
): S[K] | undefined {
  const sameRef = useRef(same);
  sameRef.current = same;
  const [held, setHeld] = useState(() => ({ store, key, value: store?.get(key) }));
  const scheduled = useRef(held);
  // A changed store or key reads its own value in this render, with no second one.
  if (scheduled.current.store !== store || scheduled.current.key !== key) scheduled.current = { store, key, value: store?.get(key) };
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => {
      const next = store.get(key);
      const { value } = scheduled.current;
      if (Object.is(next, value)) return;
      const unchanged = value !== undefined && next !== undefined && sameRef.current?.(value, next);
      // Kept either way, so a render for another reason reads the newest value.
      scheduled.current = { store, key, value: next };
      if (unchanged) return;
      setHeld(scheduled.current);
    };
    // A child's mount effect may have written before this subscribed.
    read();
    return store.subscribe(read);
  }, [store, key]);
  return scheduled.current.value;
}

/**
 * What `select` reads from `store`, or undefined for a null store. The caller redraws only when the answer changes,
 * so `select` returns a primitive or a value the store holds.
 */
export function useStoreSelect<S extends object, T>(store: Pick<SliceStore<S>, 'getSnapshot' | 'subscribe'> | null, select: (slices: Readonly<S>) => T): T | undefined {
  const selectRef = useRef(select);
  selectRef.current = select;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const value = store ? select(store.getSnapshot()) : undefined;
  const shown = useRef(value);
  shown.current = value;
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => {
      const next = selectRef.current(store.getSnapshot());
      if (Object.is(next, shown.current)) return;
      shown.current = next;
      redraw();
    };
    read();
    return store.subscribe(read);
  }, [store]);
  return value;
}

const NO_SLICES: readonly never[] = [];

/** Several slices as one array, with one identity while each slice is equal; empty for a null store. `keys` must be a
 *  constant, and the store the same for the reader's life. */
export function useStoreSlices<S extends object, K extends keyof S>(store: SliceStore<S> | null, keys: readonly K[]): readonly S[K][] {
  const [held, setHeld] = useState<readonly S[K][]>(() => (store ? keys.map((key) => store.get(key)) : NO_SLICES));
  const scheduled = useRef(held);
  useLayoutEffect(() => {
    if (!store) return;
    const read = () => {
      const next = keys.map((key) => store.get(key));
      if (next.every((value, i) => Object.is(value, scheduled.current[i]))) return;
      scheduled.current = next;
      setHeld(next);
    };
    read();
    return store.subscribe(read);
  }, [store, keys]);
  return held;
}
