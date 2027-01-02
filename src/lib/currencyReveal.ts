/** A code card's Open, or a find hit, on its way to the Currencies list. `keepFocus` opens the card only. */

import { revealStore } from './revealStore';

const store = revealStore<{ currencyId: string; keepFocus?: boolean }>();

export const requestCurrencyReveal = (currencyId: string, options?: { keepFocus?: boolean }): void => store.request({ currencyId, ...options });
export const clearCurrencyReveal = store.clear;
export const useCurrencyReveal = store.useReveal;
