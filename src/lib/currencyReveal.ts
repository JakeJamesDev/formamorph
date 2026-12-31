/** A code card's Open on its way to the Currencies list, which may mount after the request. */

import { useSyncExternalStore } from 'react';

let pending: { currencyId: string } | null = null;
const listeners = new Set<() => void>();

const set = (next: { currencyId: string } | null) => {
  pending = next;
  listeners.forEach((listener) => listener());
};

/** Each call is a new object, so a repeat request for the same Currency applies again. */
export const requestCurrencyReveal = (currencyId: string): void => set({ currencyId });

export const clearCurrencyReveal = (): void => set(null);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useCurrencyReveal = (): { currencyId: string } | null => useSyncExternalStore(subscribe, () => pending, () => pending);
