import { useStoreSlice } from '@/contexts/storeSlice';
import { useGameViewStore, useGameViewStoreOptional } from '@/contexts/GameViewStoreContext';
import type { GameViewState } from '@/lib/gameViewState';
import type { SliceSetter } from '@/lib/sliceStore';

/** One Game View Store field; re-renders only when that field changes. */
export function useGameView<K extends keyof GameViewState>(key: K): GameViewState[K] {
  return useStoreSlice(useGameViewStore(), key) as GameViewState[K];
}

/** As `useGameView`, but undefined outside a game. */
export function useGameViewOptional<K extends keyof GameViewState>(key: K): GameViewState[K] | undefined {
  return useStoreSlice(useGameViewStoreOptional(), key);
}

/** The write to one Game View Store field; one identity for the game's life, and the reader never re-renders for it. */
export function useGameViewSetter<K extends keyof GameViewState>(key: K): SliceSetter<GameViewState[K]> {
  // TypeScript keeps the indexed mapped type unresolved for a generic key; the setter of `key` is a SliceSetter<GameViewState[K]>.
  return useGameViewStore().setters[key] as unknown as SliceSetter<GameViewState[K]>;
}
