import { createContext, useContext } from 'react';
import type { GameViewStore } from '@/lib/gameViewState';

export const GameViewStoreContext = createContext<GameViewStore | null>(null);

/** The mounted game's Game View Store. Throws outside a `GameplayProvider`. */
export const useGameViewStore = (): GameViewStore => {
  const store = useContext(GameViewStoreContext);
  if (!store) throw new Error('useGameViewStore must be used within a GameplayProvider');
  return store;
};

/** The mounted game's Game View Store, or null outside a `GameplayProvider`. */
export const useGameViewStoreOptional = () => useContext(GameViewStoreContext);
