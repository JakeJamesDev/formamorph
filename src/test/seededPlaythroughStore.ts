import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';
import type { SliceSetters } from '@/lib/sliceStore';

interface SeededOptions {
  /** Sees the state at creation and after each write, so a test can assert on its own holders. */
  onState?: (state: Readonly<PlaythroughState>) => void;
  /** Setters that replace the store's own, for a test that spies on a write. */
  setters?: Partial<SliceSetters<PlaythroughState>>;
}

/**
 * A real Playthrough Store for a test that mocks GameplayContext: hand `usePlaythroughStore` to the mock. The store
 * is seeded from `seed` on first use and kept until `reset`, which the test calls between cases.
 */
export function seededPlaythroughStore(seed: () => Partial<PlaythroughState>, { onState, setters }: SeededOptions = {}) {
  let store: PlaythroughStore | null = null;
  const create = () => {
    const real = createPlaythroughStore({ ...emptyPlaythrough(), ...seed() });
    if (onState) {
      onState(real.snapshot());
      real.subscribe(() => onState(real.snapshot()));
    }
    return setters ? { ...real, setters: { ...real.setters, ...setters } } : real;
  };
  return {
    usePlaythroughStore: (): PlaythroughStore => (store ??= create()),
    reset: () => { store = null; },
  };
}
