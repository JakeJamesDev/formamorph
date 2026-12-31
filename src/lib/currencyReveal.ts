/** A code card's Open on its way to the Currencies list. */

import { revealStore } from './revealStore';

const store = revealStore<{ currencyId: string }>();

export const requestCurrencyReveal = (currencyId: string): void => store.request({ currencyId });
export const clearCurrencyReveal = store.clear;
export const useCurrencyReveal = store.useReveal;
