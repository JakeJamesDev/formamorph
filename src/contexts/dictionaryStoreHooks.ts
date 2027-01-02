import { createContext, useContext } from 'react';
import type { DictionaryCalls } from '@/contexts/DictionaryStoreContext';
import type { Dictionary } from '@/types';

/** The dictionary store's read side, which `DictionaryStoreProvider` fills. */

// The books and the calls sit in two contexts, so an edit redraws no caller that only writes.
export const CallsContext = createContext<DictionaryCalls | null>(null);
export const BooksContext = createContext<Dictionary[] | null>(null);

const required = <T,>(value: T | null, hook: string): T => {
  if (value === null) throw new Error(`${hook} must be used within a DictionaryStoreProvider`);
  return value;
};

/** The scoped store's writes. Throws outside a `DictionaryStoreProvider`. */
export const useDictionaryCalls = (): DictionaryCalls => required(useContext(CallsContext), 'useDictionaryCalls');

/** The scoped store's books. Throws outside a `DictionaryStoreProvider`. */
export const useDictionaries = (): Dictionary[] => required(useContext(BooksContext), 'useDictionaries');
