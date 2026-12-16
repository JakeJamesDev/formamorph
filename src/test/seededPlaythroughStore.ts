import { createPlaythroughStore, emptyPlaythrough, type PlaythroughState, type PlaythroughStore } from '@/lib/playthroughState';

/**
 * A real Playthrough Store for a test that mocks GameplayContext: hand `usePlaythroughStore` to the mock. The store
 * is seeded from `seed` on first use and kept until `reset`, which the test calls between cases.
 */
export function seededPlaythroughStore(seed: () => Partial<PlaythroughState>) {
  let store: PlaythroughStore | null = null;
  return {
    usePlaythroughStore: (): PlaythroughStore => (store ??= createPlaythroughStore({ ...emptyPlaythrough(), ...seed() })),
    reset: () => { store = null; },
  };
}
